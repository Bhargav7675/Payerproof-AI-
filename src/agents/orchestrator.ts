import {
  AgentName,
  AgentRunStatus,
  NecessityLevel,
  Prisma,
  ReviewStatus,
  RiskLevel,
} from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { writeAuditEvent } from "@/server/audit";
import { combineDocumentText } from "@/agents/types";
import { runIntakeAgent } from "@/agents/intake";
import { runCodingAgent } from "@/agents/coding";
import { runPolicyRetrievalAgent } from "@/agents/policy";
import { runMedicalNecessityAgent } from "@/agents/medical-necessity";
import { runFinancialRiskAgent } from "@/agents/financial";
import { runAppealAgent } from "@/agents/appeal";
import { runPatientExplanationAgent } from "@/agents/patient";
import { runVerifierAgent } from "@/agents/verifier";
import { runDenialPredictionAgent } from "@/agents/denial-prediction";
import {
  enhanceAppealWithLlm,
  enhancePatientExplanationWithLlm,
} from "@/agents/llm";
import { appealCompletenessScore } from "@/server/pdf";
import { enqueueHumanReview } from "@/server/queue";
import { QueuePriority } from "@/generated/prisma/client";
import { isFeatureEnabled } from "@/server/flags";

async function persistRun(
  claimCaseId: string,
  agentName: AgentName,
  input: Record<string, unknown>,
  result: { confidence: number; output: Record<string, unknown> }
) {
  return prisma.agentRun.create({
    data: {
      claimCaseId,
      agentName,
      inputJson: input as Prisma.InputJsonValue,
      outputJson: result.output as Prisma.InputJsonValue,
      confidenceScore: result.confidence,
      status: AgentRunStatus.completed,
      completedAt: new Date(),
    },
  });
}

export async function runClaimPipeline(claimCaseId: string, userId?: string) {
  const claim = await prisma.claimCase.findUniqueOrThrow({
    where: { id: claimCaseId },
    include: { documents: true },
  });

  const documentText = combineDocumentText(claim.documents);
  const ctx = { claim, documents: claim.documents, documentText };

  await writeAuditEvent({
    organizationId: claim.organizationId,
    claimCaseId: claim.id,
    userId,
    action: "pipeline.started",
  });

  const intake = await runIntakeAgent(ctx);
  await persistRun(claim.id, AgentName.intake, { documentTextLength: documentText.length }, intake);

  await prisma.extractedClaimData.upsert({
    where: { claimCaseId: claim.id },
    create: {
      claimCaseId: claim.id,
      icdCodes: (intake.output.icdCodes as string[]) ?? [],
      cptCodes: (intake.output.cptCodes as string[]) ?? [],
      patientResponsibility:
        (intake.output.patientResponsibility as number | null) ?? null,
      payerReason: (intake.output.payerReason as string | null) ?? null,
      appealDeadline: (intake.output.appealDeadline as string | null) ?? null,
      confidenceScore: intake.confidence,
      rawJson: intake.output as Prisma.InputJsonValue,
    },
    update: {
      icdCodes: (intake.output.icdCodes as string[]) ?? [],
      cptCodes: (intake.output.cptCodes as string[]) ?? [],
      patientResponsibility:
        (intake.output.patientResponsibility as number | null) ?? null,
      payerReason: (intake.output.payerReason as string | null) ?? null,
      appealDeadline: (intake.output.appealDeadline as string | null) ?? null,
      confidenceScore: intake.confidence,
      rawJson: intake.output as Prisma.InputJsonValue,
    },
  });

  const coding = await runCodingAgent(ctx, intake.output);
  await persistRun(claim.id, AgentName.coding, intake.output, coding);

  const policy = await runPolicyRetrievalAgent(ctx, intake.output);
  await persistRun(claim.id, AgentName.policy_retrieval, intake.output, policy);

  // Persist evidence chunks for viewer
  await prisma.evidenceChunk.deleteMany({ where: { claimCaseId: claim.id } });
  const evidence = (policy.output.evidence as Array<{
    policyChunkId: string;
    chunkText: string;
    sectionTitle: string | null;
    sourcePage: number | null;
    relevanceScore: number;
  }>) ?? [];
  for (const e of evidence) {
    await prisma.evidenceChunk.create({
      data: {
        claimCaseId: claim.id,
        policyChunkId: e.policyChunkId,
        chunkText: e.chunkText,
        sectionTitle: e.sectionTitle,
        sourcePage: e.sourcePage,
        relevanceScore: e.relevanceScore,
      },
    });
  }

  const necessity = await runMedicalNecessityAgent(
    ctx,
    intake.output,
    policy.output
  );
  await persistRun(
    claim.id,
    AgentName.medical_necessity,
    { intake: intake.output, policyCount: evidence.length },
    necessity
  );

  const financial = await runFinancialRiskAgent(
    ctx,
    intake.output,
    necessity.output
  );
  await persistRun(claim.id, AgentName.financial_risk, necessity.output, financial);

  const appeal = await runAppealAgent(
    ctx,
    intake.output,
    coding.output,
    policy.output,
    necessity.output,
    financial.output
  );

  const llmOn = await isFeatureEnabled(
    claim.organizationId,
    "llm_enhancement",
    true
  );
  let appealText = String(appeal.output.draftText ?? "");
  let llmEnhanced = false;
  if (llmOn) {
    const enhanced = await enhanceAppealWithLlm({
      draftText: appealText,
      evidence: (appeal.output.evidenceUsed as Array<{
        title: string;
        chunkText: string;
        relevanceScore: number;
      }>) ?? [],
      warnings: (appeal.output.warnings as string[]) ?? [],
    });
    appealText = enhanced.text;
    llmEnhanced = enhanced.usedLlm;
  }
  appeal.output.draftText = appealText;
  appeal.output.llmEnhanced = llmEnhanced;
  appeal.output.completenessScore = appealCompletenessScore(appealText);

  await persistRun(claim.id, AgentName.appeal, necessity.output, appeal);

  const existingAppeals = await prisma.appealDraft.count({
    where: { claimCaseId: claim.id },
  });
  await prisma.appealDraft.create({
    data: {
      claimCaseId: claim.id,
      draftText: appealText,
      evidenceUsed: appeal.output.evidenceUsed as Prisma.InputJsonValue,
      warnings: (appeal.output.warnings as string[]) ?? [],
      completenessScore: Number(appeal.output.completenessScore ?? null),
      llmEnhanced,
      version: existingAppeals + 1,
    },
  });

  let patient = await runPatientExplanationAgent(
    ctx,
    necessity.output,
    financial.output
  );
  if (llmOn) {
    const enhancedPatient = await enhancePatientExplanationWithLlm({
      explanation: String(patient.output.explanation ?? ""),
    });
    patient.output.explanation = enhancedPatient.text;
    patient.output.llmEnhanced = enhancedPatient.usedLlm;
  }
  await persistRun(claim.id, AgentName.patient_explanation, financial.output, patient);

  const prediction = await runDenialPredictionAgent(ctx, {
    coding: coding.output,
    necessity: necessity.output,
    policy: policy.output,
  });
  await persistRun(claim.id, AgentName.denial_prediction, {}, prediction);

  const verifier = await runVerifierAgent(ctx, {
    intake: intake.output,
    coding: coding.output,
    policy: policy.output,
    necessity: necessity.output,
    financial: financial.output,
    appeal: appeal.output,
    patient: patient.output,
  });
  await persistRun(claim.id, AgentName.verifier, {}, verifier);

  await prisma.verificationResult.upsert({
    where: { claimCaseId: claim.id },
    create: {
      claimCaseId: claim.id,
      supportedClaims: verifier.output.supportedClaims as Prisma.InputJsonValue,
      unsupportedClaims: verifier.output.unsupportedClaims as Prisma.InputJsonValue,
      weakEvidenceItems: verifier.output.weakEvidenceItems as Prisma.InputJsonValue,
      contradictions: verifier.output.contradictions as Prisma.InputJsonValue,
      reliabilityScore: Number(verifier.output.reliabilityScore),
      humanReviewRequired: Boolean(verifier.output.humanReviewRequired),
    },
    update: {
      supportedClaims: verifier.output.supportedClaims as Prisma.InputJsonValue,
      unsupportedClaims: verifier.output.unsupportedClaims as Prisma.InputJsonValue,
      weakEvidenceItems: verifier.output.weakEvidenceItems as Prisma.InputJsonValue,
      contradictions: verifier.output.contradictions as Prisma.InputJsonValue,
      reliabilityScore: Number(verifier.output.reliabilityScore),
      humanReviewRequired: Boolean(verifier.output.humanReviewRequired),
    },
  });

  const humanReviewRequired = Boolean(verifier.output.humanReviewRequired);
  const updated = await prisma.claimCase.update({
    where: { id: claim.id },
    data: {
      icdCodes: (coding.output.icdCodes as string[]) ?? claim.icdCodes,
      cptCodes: (coding.output.cptCodes as string[]) ?? claim.cptCodes,
      riskLevel: verifier.output.riskLevel as RiskLevel,
      riskScore: Number(verifier.output.riskScore),
      denialProbability: Number(prediction.output.denialProbability),
      denialCategory:
        (necessity.output.level as string) === "unsupported" ||
        (necessity.output.level as string) === "weak"
          ? "medical_necessity"
          : claim.denialReason
            ? "denial_review"
            : null,
      reliabilityScore: Number(verifier.output.reliabilityScore),
      humanReviewRequired,
      reviewStatus: humanReviewRequired
        ? ReviewStatus.in_review
        : ReviewStatus.pending,
      primaryIssue: String(verifier.output.primaryIssue ?? ""),
      missingDocuments: (verifier.output.missingDocuments as string[]) ?? [],
      medicalNecessity: verifier.output.medicalNecessity as NecessityLevel,
      financialSummary: financial.output as Prisma.InputJsonValue,
      patientExplanation: String(patient.output.explanation ?? ""),
    },
  });

  if (humanReviewRequired) {
    await enqueueHumanReview({
      organizationId: claim.organizationId,
      claimCaseId: claim.id,
      title: `${claim.payerName} · $${claim.claimAmount}`,
      priority:
        claim.claimAmount >= 2000
          ? QueuePriority.critical
          : QueuePriority.high,
      slaHours: claim.claimAmount >= 2000 ? 8 : 24,
    });
  }

  await prisma.agentRun.create({
    data: {
      claimCaseId: claim.id,
      agentName: AgentName.audit,
      inputJson: { humanReviewRequired } as Prisma.InputJsonValue,
      outputJson: {
        reliabilityScore: verifier.output.reliabilityScore,
        riskLevel: verifier.output.riskLevel,
      } as Prisma.InputJsonValue,
      confidenceScore: 1,
      status: AgentRunStatus.completed,
      completedAt: new Date(),
    },
  });

  await writeAuditEvent({
    organizationId: claim.organizationId,
    claimCaseId: claim.id,
    userId,
    action: "pipeline.completed",
    details: {
      reliabilityScore: verifier.output.reliabilityScore,
      humanReviewRequired,
      riskLevel: verifier.output.riskLevel,
    } as Prisma.InputJsonValue,
  });

  return updated;
}
