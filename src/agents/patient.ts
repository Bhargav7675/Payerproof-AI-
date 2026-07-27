import { AgentResult, PipelineContext } from "@/agents/types";
import type { NecessityLevel } from "@/generated/prisma/client";

export async function runPatientExplanationAgent(
  ctx: PipelineContext,
  necessity: Record<string, unknown>,
  financial: Record<string, unknown>
): Promise<AgentResult> {
  const level = necessity.level as NecessityLevel;
  const missing = (necessity.missingDocumentation as string[]) ?? [];
  const amount = Number(financial.deniedAmount ?? ctx.claim.claimAmount);

  const statusLine =
    level === "supported"
      ? "Based on the documents on file, the service may meet the payer’s written criteria — a reviewer still needs to confirm."
      : level === "weak"
        ? "The payer may say there is not enough documentation yet to show the service meets their written rules."
        : level === "conflict"
          ? "There may be conflicting information between the clinical note and the payer’s criteria. A human reviewer should decide next steps."
          : "The current documentation does not appear to meet the payer’s written medical-necessity criteria.";

  const nextSteps =
    missing.length > 0
      ? `Possible next steps for your care team: gather ${missing.join(", ")}, then decide whether to appeal.`
      : "Possible next steps: ask your billing team to confirm coverage details on the Explanation of Benefits (EOB).";

  const text = [
    "This is an administrative explanation, not medical or legal advice.",
    "",
    `Your claim with ${ctx.claim.payerName} for about $${amount.toFixed(2)} was reviewed by PayerProof AI.`,
    statusLine,
    ctx.claim.denialReason
      ? `The denial reason on file is: ${ctx.claim.denialReason}.`
      : null,
    nextSteps,
    "Any dollar amounts shown as estimates are not a final bill unless they match your EOB.",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    confidence: 0.85,
    output: {
      explanation: text,
      disclaimer:
        "Administrative guidance only. Not medical advice, legal advice, or a guarantee of coverage.",
    },
  };
}
