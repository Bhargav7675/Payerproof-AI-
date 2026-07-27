import { AgentResult, PipelineContext } from "@/agents/types";

const COMMON_MRI_CODES = new Set(["72148", "72149", "72158"]);
const BACK_PAIN_ICD = ["M54.5", "M54.50", "M54.51", "M54.59"];

export async function runCodingAgent(
  ctx: PipelineContext,
  intake: Record<string, unknown>
): Promise<AgentResult> {
  const icdCodes = (intake.icdCodes as string[]) ?? ctx.claim.icdCodes;
  const cptCodes = (intake.cptCodes as string[]) ?? ctx.claim.cptCodes;
  const warnings: string[] = [];
  const missingCodes: string[] = [];

  if (icdCodes.length === 0) missingCodes.push("ICD diagnosis code");
  if (cptCodes.length === 0) missingCodes.push("CPT procedure code");

  for (const cpt of cptCodes) {
    if (COMMON_MRI_CODES.has(cpt)) {
      const hasBackPain = icdCodes.some((c) =>
        BACK_PAIN_ICD.some((b) => c.startsWith(b.slice(0, 4)))
      );
      if (!hasBackPain && icdCodes.length > 0) {
        warnings.push(
          `CPT ${cpt} (MRI lumbar) may not pair cleanly with ICD codes: ${icdCodes.join(", ")}`
        );
      }
    }
  }

  const duplicates = cptCodes.filter(
    (c, i) => cptCodes.indexOf(c) !== i
  );
  if (duplicates.length) {
    warnings.push(`Duplicate CPT codes detected: ${[...new Set(duplicates)].join(", ")}`);
  }

  return {
    confidence: missingCodes.length ? 0.55 : 0.88,
    output: {
      icdCodes,
      cptCodes,
      warnings,
      missingCodes,
      suspiciousFields: warnings,
    },
  };
}
