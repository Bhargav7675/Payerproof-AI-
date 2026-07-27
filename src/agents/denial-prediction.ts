import { AgentResult, PipelineContext } from "@/agents/types";

/**
 * Lightweight denial-probability model inspired by Deep Claim ideas:
 * uses documentation gaps, coding warnings, amount, and policy hit strength.
 */
export async function runDenialPredictionAgent(
  ctx: PipelineContext,
  parts: {
    coding: Record<string, unknown>;
    necessity: Record<string, unknown>;
    policy: Record<string, unknown>;
  }
): Promise<AgentResult> {
  const missing = (parts.necessity.missingDocumentation as string[]) ?? [];
  const warnings = (parts.coding.warnings as string[]) ?? [];
  const evidence =
    (parts.policy.evidence as Array<{ relevanceScore: number }>) ?? [];
  const topRel = evidence[0]?.relevanceScore ?? 0;

  let p = 0.18;
  p += missing.length * 0.12;
  p += warnings.length * 0.05;
  p += ctx.claim.claimAmount >= 1000 ? 0.08 : 0;
  p += ctx.claim.denialReason ? 0.15 : 0;
  p -= Math.min(0.2, topRel * 0.25);
  if ((parts.necessity.level as string) === "supported") p -= 0.15;
  if ((parts.necessity.level as string) === "unsupported") p += 0.2;
  p = Math.max(0.02, Math.min(0.95, p));

  return {
    confidence: 0.7,
    output: {
      denialProbability: Number(p.toFixed(3)),
      drivers: {
        missingDocs: missing.length,
        codingWarnings: warnings.length,
        topPolicyRelevance: topRel,
        amountBand: ctx.claim.claimAmount >= 1000 ? "high" : "standard",
      },
      model: "payerproof-denial-proxy-v1",
    },
  };
}
