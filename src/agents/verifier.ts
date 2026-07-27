import { AgentResult, PipelineContext } from "@/agents/types";
import type { NecessityLevel, RiskLevel } from "@/generated/prisma/client";

type AtomicClaim = {
  text: string;
  status: "supported" | "weak" | "unsupported" | "financial_estimate";
};

export async function runVerifierAgent(
  ctx: PipelineContext,
  parts: {
    intake: Record<string, unknown>;
    coding: Record<string, unknown>;
    policy: Record<string, unknown>;
    necessity: Record<string, unknown>;
    financial: Record<string, unknown>;
    appeal: Record<string, unknown>;
    patient: Record<string, unknown>;
  }
): Promise<AgentResult> {
  const evidence =
    (parts.policy.evidence as Array<{ chunkText: string }>) ?? [];
  const evidenceBlob = evidence.map((e) => e.chunkText).join(" ").toLowerCase();
  const docBlob = ctx.documentText.toLowerCase();
  const level = parts.necessity.level as NecessityLevel;
  const missing = (parts.necessity.missingDocumentation as string[]) ?? [];

  const atomic: AtomicClaim[] = [
    {
      text: `Payer is ${ctx.claim.payerName}`,
      status: "supported",
    },
    {
      text: `Claim amount is $${ctx.claim.claimAmount}`,
      status: "supported",
    },
    {
      text: `Medical necessity classified as ${level}`,
      status:
        evidence.length === 0
          ? "weak"
          : level === "unsupported"
            ? "supported"
            : "supported",
    },
    {
      text: `Denied amount estimate $${parts.financial.deniedAmount}`,
      status: "financial_estimate",
    },
  ];

  if ((parts.appeal.draftText as string)?.toLowerCase().includes("guaranteed approval")) {
    atomic.push({
      text: "Appeal implies guaranteed approval",
      status: "unsupported",
    });
  }

  // Flag statements in appeal that are not grounded
  const appealText = String(parts.appeal.draftText ?? "");
  if (
    /definitely covered|will be paid|guaranteed/i.test(appealText) &&
    !evidenceBlob.includes("covered")
  ) {
    atomic.push({
      text: "Coverage certainty language without evidence",
      status: "unsupported",
    });
  }

  if (missing.length && !docBlob.includes("conservative")) {
    atomic.push({
      text: "Conservative therapy history present",
      status: "unsupported",
    });
  }

  const unsupported = atomic.filter((a) => a.status === "unsupported");
  const weak = atomic.filter((a) => a.status === "weak");
  const supported = atomic.filter((a) => a.status === "supported");
  const estimates = atomic.filter((a) => a.status === "financial_estimate");

  let reliability = 92;
  reliability -= unsupported.length * 18;
  reliability -= weak.length * 8;
  if (evidence.length === 0) reliability -= 15;
  if (level === "conflict") reliability -= 10;
  reliability = Math.max(20, Math.min(99, reliability));

  const humanReviewRequired =
    reliability < 75 ||
    level === "conflict" ||
    level === "unsupported" ||
    level === "weak" ||
    unsupported.length > 0 ||
    ctx.claim.claimAmount >= 1000;

  let riskLevel: RiskLevel = "low";
  if (humanReviewRequired) {
    riskLevel = "human_review_needed";
  } else if (ctx.claim.claimAmount >= 2000) {
    riskLevel = "high";
  } else if (ctx.claim.claimAmount >= 1000) {
    riskLevel = "medium";
  }

  const primaryIssue =
    missing[0] != null
      ? `Missing documentation: ${missing[0]}`
      : level !== "supported"
        ? `Medical necessity is ${level}`
        : "No critical issues detected";

  return {
    confidence: reliability / 100,
    output: {
      supportedClaims: supported,
      unsupportedClaims: unsupported,
      weakEvidenceItems: weak,
      financialEstimates: estimates,
      contradictions:
        level === "conflict"
          ? ["Clinical note and payer criteria may conflict"]
          : [],
      reliabilityScore: reliability,
      humanReviewRequired,
      riskLevel,
      riskScore: Number(((100 - reliability) / 10 + (ctx.claim.claimAmount / 500)).toFixed(2)),
      primaryIssue,
      missingDocuments: missing,
      medicalNecessity: level,
    },
  };
}
