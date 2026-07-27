import { AgentResult, PipelineContext, includesAny } from "@/agents/types";
import type { NecessityLevel } from "@/generated/prisma/client";

export async function runMedicalNecessityAgent(
  ctx: PipelineContext,
  intake: Record<string, unknown>,
  policy: Record<string, unknown>
): Promise<AgentResult> {
  const evidence = (policy.evidence as Array<{ chunkText: string }>) ?? [];
  const policyText = evidence.map((e) => e.chunkText).join("\n").toLowerCase();
  const clinical = ctx.documentText.toLowerCase();

  const requiresConservative = includesAny(policyText, [
    "conservative treatment",
    "conservative therapy",
    "6 weeks",
    "six weeks",
    "failed conservative",
  ]);
  const allowsRedFlags = includesAny(policyText, [
    "red flag",
    "unless red-flag",
    "urgent",
  ]);

  const conservativeDocumented = Boolean(intake.conservativeTherapyDocumented);
  const redFlagsDocumented = Boolean(intake.redFlagsDocumented);
  const weeks = (intake.symptomDurationWeeks as number | null) ?? null;

  const missing: string[] = [];
  let level: NecessityLevel = "supported";
  let rationale = "Documentation appears aligned with retrieved payer criteria.";

  if (requiresConservative) {
    if (!conservativeDocumented && !(allowsRedFlags && redFlagsDocumented)) {
      missing.push("conservative therapy history");
      if (weeks !== null && weeks < 6) {
        missing.push("symptom duration of at least 6 weeks");
      } else if (weeks === null) {
        missing.push("documented duration of symptoms");
      }
      if (allowsRedFlags && !redFlagsDocumented) {
        missing.push("red-flag symptom assessment");
      }
      level = missing.length >= 2 ? "unsupported" : "weak";
      rationale =
        "Payer policy requires conservative therapy (or red-flag exception) before advanced imaging; documentation is incomplete.";
    }
  }

  if (
    includesAny(clinical, ["contradict", "no pain", "asymptomatic"]) &&
    includesAny(policyText, ["medical necessity"])
  ) {
    level = "conflict";
    rationale =
      "Clinical note language may conflict with stated medical necessity for the requested service.";
  }

  if (evidence.length === 0) {
    level = "weak";
    missing.push("matching payer policy evidence");
    rationale = "No strong payer-policy evidence retrieved; flagging for human review.";
  }

  return {
    confidence: evidence.length ? 0.82 : 0.45,
    output: {
      level,
      rationale,
      missingDocumentation: missing,
      policyRequiresConservative: requiresConservative,
      conservativeDocumented,
      redFlagsDocumented,
    },
  };
}
