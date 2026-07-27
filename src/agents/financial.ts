import { AgentResult, PipelineContext } from "@/agents/types";
import type { NecessityLevel } from "@/generated/prisma/client";

export async function runFinancialRiskAgent(
  ctx: PipelineContext,
  intake: Record<string, unknown>,
  necessity: Record<string, unknown>
): Promise<AgentResult> {
  const deniedAmount =
    (intake.deniedAmount as number) ?? ctx.claim.claimAmount;
  const patientResponsibility =
    (intake.patientResponsibility as number | null) ?? null;
  const level = necessity.level as NecessityLevel;

  let appealPriority: "low" | "medium" | "high" = "medium";
  if (deniedAmount >= 1000 || level === "unsupported" || level === "weak") {
    appealPriority = "high";
  }
  if (level === "supported" && deniedAmount < 500) {
    appealPriority = "low";
  }

  const recoveryOpportunity =
    level === "supported"
      ? deniedAmount * 0.7
      : level === "weak"
        ? deniedAmount * 0.35
        : deniedAmount * 0.15;

  return {
    confidence: 0.8,
    output: {
      isEstimate: true,
      deniedAmount,
      patientResponsibility,
      providerRevenueAtRisk: deniedAmount,
      recoveryOpportunity: Number(recoveryOpportunity.toFixed(2)),
      appealPriority,
      label:
        "Financial outputs are estimates unless backed by exact EOB/payer data.",
    },
  };
}
