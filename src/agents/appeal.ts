import { AgentResult, PipelineContext } from "@/agents/types";
import type { NecessityLevel } from "@/generated/prisma/client";

export async function runAppealAgent(
  ctx: PipelineContext,
  intake: Record<string, unknown>,
  coding: Record<string, unknown>,
  policy: Record<string, unknown>,
  necessity: Record<string, unknown>,
  financial: Record<string, unknown>
): Promise<AgentResult> {
  const evidence =
    (policy.evidence as Array<{
      chunkText: string;
      sectionTitle: string | null;
      sourcePage: number | null;
      title: string;
      relevanceScore: number;
    }>) ?? [];
  const level = necessity.level as NecessityLevel;
  const missing = (necessity.missingDocumentation as string[]) ?? [];
  const icd = (coding.icdCodes as string[]) ?? [];
  const cpt = (coding.cptCodes as string[]) ?? [];
  const warnings: string[] = [];

  if (level === "unsupported" || level === "weak") {
    warnings.push(
      "Appeal not fully ready — supporting documentation is incomplete."
    );
  }
  if (evidence.length === 0) {
    warnings.push("No payer-policy citations available; do not overclaim coverage.");
  }

  const evidenceLines = evidence
    .slice(0, 3)
    .map(
      (e, i) =>
        `[E${i + 1}] ${e.title}${e.sectionTitle ? ` / ${e.sectionTitle}` : ""}${
          e.sourcePage ? ` (p.${e.sourcePage})` : ""
        }: "${e.chunkText.slice(0, 220).replace(/\s+/g, " ")}..."`
    )
    .join("\n");

  const supportedFacts = [
    `Payer: ${ctx.claim.payerName}`,
    `Provider: ${ctx.claim.providerName}`,
    `Claim amount: $${ctx.claim.claimAmount.toFixed(2)}`,
    icd.length ? `ICD codes: ${icd.join(", ")}` : null,
    cpt.length ? `CPT codes: ${cpt.join(", ")}` : null,
    ctx.claim.denialReason
      ? `Stated denial reason: ${ctx.claim.denialReason}`
      : null,
  ].filter(Boolean);

  const draftText = `RE: Appeal of Claim Denial — ${ctx.claim.payerName}

To Whom It May Concern:

We are submitting this administrative appeal for human review regarding the claim below. This draft contains only evidence-backed statements derived from uploaded documents and retrieved payer-policy excerpts. It is not medical or legal advice and must not be auto-submitted.

SUPPORTED CASE FACTS
${supportedFacts.map((f) => `- ${f}`).join("\n")}

MEDICAL NECESSITY ASSESSMENT
- Classification: ${level}
- Rationale: ${necessity.rationale ?? "See case review."}
${
  missing.length
    ? `- Missing documentation checklist:\n${missing.map((m) => `  - ${m}`).join("\n")}`
    : "- No critical documentation gaps identified from available evidence."
}

PAYER POLICY EVIDENCE CITED
${evidenceLines || "- No policy chunks retrieved."}

FINANCIAL IMPACT (ESTIMATE)
- Amount at risk: $${Number(financial.deniedAmount ?? ctx.claim.claimAmount).toFixed(2)}
- Appeal priority: ${financial.appealPriority}
- Note: ${financial.label}

REQUESTED ACTION
Please review the attached evidence and missing-item checklist. If supporting documentation can be completed, we request reconsideration of medical necessity coverage for the billed service.

Respectfully submitted for human reviewer approval,
Revenue Cycle Team
`.trim();

  return {
    confidence: evidence.length ? 0.78 : 0.5,
    output: {
      draftText,
      evidenceUsed: evidence.slice(0, 5),
      warnings,
      appealReadiness:
        level === "supported" && missing.length === 0
          ? "ready"
          : level === "weak"
            ? "not_ready"
            : "human_review_required",
    },
  };
}
