import { AgentResult, PipelineContext } from "@/agents/types";
import { retrievePolicyEvidence } from "@/rag/retrieve";

export async function runPolicyRetrievalAgent(
  ctx: PipelineContext,
  intake: Record<string, unknown>
): Promise<AgentResult> {
  const queryParts = [
    ctx.claim.payerName,
    ctx.claim.denialReason ?? "",
    (intake.payerReason as string) ?? "",
    ctx.claim.cptCodes.join(" "),
    ctx.claim.icdCodes.join(" "),
    "medical necessity criteria documentation requirements",
  ];

  const evidence = await retrievePolicyEvidence({
    organizationId: ctx.claim.organizationId,
    query: queryParts.join(" "),
    payerName: ctx.claim.payerName,
    topK: 5,
  });

  const confidence =
    evidence.length === 0
      ? 0.3
      : Math.min(0.95, 0.55 + evidence[0].relevanceScore * 0.5);

  return {
    confidence,
    output: {
      evidence,
      evidenceCount: evidence.length,
    },
  };
}
