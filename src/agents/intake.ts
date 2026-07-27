import {
  AgentResult,
  PipelineContext,
  extractCodes,
  includesAny,
} from "@/agents/types";

export async function runIntakeAgent(
  ctx: PipelineContext
): Promise<AgentResult> {
  const text = ctx.documentText;
  const icd = extractCodes(text, /\b[A-TV-Z][0-9][0-9A-Z](?:\.[0-9A-Z]{1,4})?\b/g);
  const cpt = extractCodes(text, /\b\d{5}\b/g);

  const amountMatch = text.match(/\$\s?([0-9,]+\.?[0-9]*)/);
  const deniedAmount = amountMatch
    ? Number(amountMatch[1].replace(/,/g, ""))
    : ctx.claim.claimAmount;

  const payerReason =
    text.match(/denial reason[:\s]+([^\n.]+)/i)?.[1]?.trim() ||
    text.match(/reason for denial[:\s]+([^\n.]+)/i)?.[1]?.trim() ||
    ctx.claim.denialReason ||
    null;

  const appealDeadline =
    text.match(/appeal(?:\s+deadline)?[:\s]+([^\n]+)/i)?.[1]?.trim() || null;

  const patientRespMatch = text.match(
    /patient responsibility[:\s]+\$?\s?([0-9,]+\.?[0-9]*)/i
  );

  const missingFields: string[] = [];
  if (!ctx.claim.payerName) missingFields.push("payer_name");
  if ((icd.length === 0 && ctx.claim.icdCodes.length === 0)) {
    missingFields.push("icd_codes");
  }
  if ((cpt.length === 0 && ctx.claim.cptCodes.length === 0)) {
    missingFields.push("cpt_codes");
  }
  if (!text || text.length < 40) missingFields.push("document_text");

  const confidence = Math.max(
    0.35,
    0.95 - missingFields.length * 0.12
  );

  return {
    confidence,
    output: {
      icdCodes: icd.length ? icd : ctx.claim.icdCodes,
      cptCodes: cpt.length ? cpt : ctx.claim.cptCodes,
      deniedAmount,
      payerReason,
      appealDeadline,
      patientResponsibility: patientRespMatch
        ? Number(patientRespMatch[1].replace(/,/g, ""))
        : null,
      missingFields,
      conservativeTherapyDocumented: includesAny(text, [
        "physical therapy",
        "conservative therapy",
        "nsaid",
        "conservative treatment",
        "6 weeks",
        "six weeks",
      ]),
      redFlagsDocumented: includesAny(text, [
        "red flag",
        "cauda equina",
        "progressive neurological",
        "cancer history",
        "infection",
        "trauma",
      ]),
      symptomDurationWeeks: estimateSymptomWeeks(text),
    },
  };
}

function estimateSymptomWeeks(text: string): number | null {
  const m = text.match(/(\d+)\s*(week|weeks|wk)/i);
  if (m) return Number(m[1]);
  const months = text.match(/(\d+)\s*(month|months)/i);
  if (months) return Number(months[1]) * 4;
  return null;
}
