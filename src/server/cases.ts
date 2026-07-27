import {
  ClaimStatus,
  DocumentType,
  OutcomeStatus,
  Prisma,
  ReviewStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { writeAuditEvent } from "@/server/audit";
import { AppSession, assertOrgAccess } from "@/server/auth";
import {
  detectDocumentType,
  extractTextFromFile,
} from "@/parsers/extract";
import { runClaimPipeline } from "@/agents/orchestrator";
import { storePrivateDocument } from "@/server/storage";
import { assertSyntheticOnlyUpload } from "@/server/config";
import { assertAccess } from "@/server/rbac";
import { inngest } from "@/inngest/client";
import { isFeatureEnabled } from "@/server/flags";
export async function createClaimCase(
  session: AppSession,
  input: {
    payerName: string;
    providerName: string;
    claimAmount: number;
    claimStatus?: ClaimStatus;
    denialReason?: string;
    icdCodes?: string[];
    cptCodes?: string[];
  }
) {
  await assertAccess(session, {
    action: "case.write",
    claimAmount: input.claimAmount,
    payerName: input.payerName,
  });
  const claim = await prisma.claimCase.create({
    data: {
      organizationId: session.organizationId,
      createdById: session.userId,
      payerName: input.payerName,
      providerName: input.providerName,
      claimAmount: input.claimAmount,
      claimStatus: input.claimStatus ?? ClaimStatus.pre_submit,
      denialReason: input.denialReason,
      icdCodes: input.icdCodes ?? [],
      cptCodes: input.cptCodes ?? [],
      reviewStatus: ReviewStatus.pending,
    },
  });

  await writeAuditEvent({
    organizationId: session.organizationId,
    claimCaseId: claim.id,
    userId: session.userId,
    action: "claim.created",
    details: { payerName: input.payerName, claimAmount: input.claimAmount },
  });

  return claim;
}

export async function listClaimCases(session: AppSession) {
  return prisma.claimCase.findMany({
    where: {
      organizationId: session.organizationId,
      deletedAt: null,
    },
    orderBy: { createdAt: "desc" },
    include: {
      verification: true,
      _count: { select: { documents: true, agentRuns: true } },
    },
  });
}

export async function getClaimCase(session: AppSession, id: string) {
  const claim = await prisma.claimCase.findFirst({
    where: { id, organizationId: session.organizationId, deletedAt: null },
    include: {
      documents: true,
      extractedData: true,
      evidenceChunks: {
        orderBy: { relevanceScore: "desc" },
      },
      agentRuns: { orderBy: { createdAt: "asc" } },
      verification: true,
      appealDrafts: { orderBy: { version: "desc" } },
      auditEvents: { orderBy: { createdAt: "asc" } },
      createdBy: true,
      reviewedBy: true,
    },
  });
  if (!claim) throw new Error("NOT_FOUND");
  return claim;
}

export async function getDashboardStats(session: AppSession) {
  const orgId = session.organizationId;
  const [total, highRisk, humanReview, cases] = await Promise.all([
    prisma.claimCase.count({
      where: { organizationId: orgId, deletedAt: null },
    }),
    prisma.claimCase.count({
      where: {
        organizationId: orgId,
        deletedAt: null,
        riskLevel: { in: ["high", "human_review_needed"] },
      },
    }),
    prisma.claimCase.count({
      where: {
        organizationId: orgId,
        deletedAt: null,
        humanReviewRequired: true,
      },
    }),
    prisma.claimCase.findMany({
      where: { organizationId: orgId, deletedAt: null },
      select: { claimAmount: true, financialSummary: true, claimStatus: true },
    }),
  ]);

  const deniedAmountAtRisk = cases.reduce((sum, c) => {
    const fin = c.financialSummary as { deniedAmount?: number } | null;
    return sum + (fin?.deniedAmount ?? c.claimAmount);
  }, 0);

  const appealReady = cases.filter((c) => c.claimStatus === "appeal_ready").length;

  return {
    total,
    highRisk,
    humanReview,
    deniedAmountAtRisk,
    appealReady,
  };
}

export async function uploadClaimDocument(
  session: AppSession,
  claimCaseId: string,
  file: { name: string; type: string; buffer: Buffer }
) {
  await assertAccess(session, { action: "case.write" });
  const claim = await prisma.claimCase.findFirst({
    where: { id: claimCaseId, organizationId: session.organizationId },
  });
  if (!claim) throw new Error("NOT_FOUND");
  assertOrgAccess(session, claim.organizationId);
  assertSyntheticOnlyUpload("synthetic");

  const text = await extractTextFromFile(file.buffer, file.name, file.type);
  const detected = detectDocumentType(file.name, text);
  const stored = await storePrivateDocument(file.buffer, file.name, {
    access: "private",
  });

  const doc = await prisma.claimDocument.create({
    data: {
      claimCaseId,
      documentType: detected as DocumentType,
      fileName: file.name,
      mimeType: file.type || null,
      fileUrl: stored.url,
      storageKey: stored.storageKey,
      textContent: text,
      phiClass: "synthetic",
      metadata: {
        bytes: file.buffer.length,
        sha256: stored.sha256,
      } as Prisma.InputJsonValue,
    },
  });

  await writeAuditEvent({
    organizationId: session.organizationId,
    claimCaseId,
    userId: session.userId,
    action: "document.uploaded",
    details: { fileName: file.name, documentType: detected, sha256: stored.sha256 },
  });

  return doc;
}

export async function analyzeClaimCase(
  session: AppSession,
  claimCaseId: string,
  opts?: { async?: boolean }
) {
  await assertAccess(session, { action: "case.analyze" });
  const claim = await prisma.claimCase.findFirst({
    where: { id: claimCaseId, organizationId: session.organizationId },
  });
  if (!claim) throw new Error("NOT_FOUND");

  const asyncOn =
    opts?.async ??
    (await isFeatureEnabled(session.organizationId, "async_analysis", true));

  if (asyncOn && process.env.INNGEST_EVENT_KEY) {
    await inngest.send({
      name: "claim/analyze",
      data: { claimCaseId, userId: session.userId },
    });
    await writeAuditEvent({
      organizationId: session.organizationId,
      claimCaseId,
      userId: session.userId,
      action: "pipeline.queued",
    });
    return claim;
  }

  return runClaimPipeline(claimCaseId, session.userId);
}

export async function recordAppealOutcome(
  session: AppSession,
  claimCaseId: string,
  input: {
    status: OutcomeStatus;
    recoveredAmount?: number;
    humanApproved?: boolean;
    notes?: string;
  }
) {
  await assertAccess(session, { action: "case.review" });
  return prisma.appealOutcome.create({
    data: {
      organizationId: session.organizationId,
      claimCaseId,
      status: input.status,
      recoveredAmount: input.recoveredAmount,
      humanApproved: input.humanApproved ?? true,
      aiRecommended: true,
      notes: input.notes,
      closedAt: input.status === "pending" ? null : new Date(),
    },
  });
}

export async function updateReviewDecision(
  session: AppSession,
  claimCaseId: string,
  decision: ReviewStatus,
  note?: string
) {
  await assertAccess(session, { action: "case.review" });
  const claim = await prisma.claimCase.findFirst({
    where: { id: claimCaseId, organizationId: session.organizationId },
  });
  if (!claim) throw new Error("NOT_FOUND");

  const updated = await prisma.claimCase.update({
    where: { id: claimCaseId },
    data: {
      reviewStatus: decision,
      reviewedById: session.userId,
      humanReviewRequired:
        decision === ReviewStatus.needs_changes ||
        decision === ReviewStatus.in_review,
      claimStatus:
        decision === ReviewStatus.approved
          ? ClaimStatus.appeal_ready
          : claim.claimStatus,
    },
  });

  if (decision === ReviewStatus.approved) {
    await recordAppealOutcome(session, claimCaseId, {
      status: OutcomeStatus.pending,
      humanApproved: true,
      notes: note,
    });
  }

  await writeAuditEvent({
    organizationId: session.organizationId,
    claimCaseId,
    userId: session.userId,
    action: "review.decision",
    details: { decision, note: note ?? null } as Prisma.InputJsonValue,
  });

  return updated;
}

export async function listReviewQueue(session: AppSession) {
  return prisma.claimCase.findMany({
    where: {
      organizationId: session.organizationId,
      deletedAt: null,
      humanReviewRequired: true,
    },
    orderBy: { updatedAt: "desc" },
    include: { verification: true },
  });
}

export async function listPolicies(session: AppSession) {
  return prisma.policyDocument.findMany({
    where: {
      deletedAt: null,
      isCurrent: true,
      OR: [{ isGlobal: true }, { organizationId: session.organizationId }],
    },
    include: { _count: { select: { chunks: true } }, versions: true },
    orderBy: { createdAt: "desc" },
  });
}
