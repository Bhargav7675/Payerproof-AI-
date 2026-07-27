import { jsPDF } from "jspdf";

export function buildAppealPdf(input: {
  payerName: string;
  providerName: string;
  claimAmount: number;
  draftText: string;
  completenessScore?: number | null;
  warnings?: string[];
}): Uint8Array {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 48;
  let y = margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("PayerProof AI — Appeal Packet (Human Review)", margin, y);
  y += 24;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const meta = [
    `Payer: ${input.payerName}`,
    `Provider: ${input.providerName}`,
    `Claim amount: $${input.claimAmount.toFixed(2)}`,
    `Completeness: ${input.completenessScore ?? "n/a"}`,
    "NOTICE: Administrative draft only. Not medical/legal advice. Do not auto-submit.",
  ];
  for (const line of meta) {
    doc.text(line, margin, y);
    y += 14;
  }

  if (input.warnings?.length) {
    y += 8;
    doc.setFont("helvetica", "bold");
    doc.text("Warnings", margin, y);
    y += 14;
    doc.setFont("helvetica", "normal");
    for (const w of input.warnings) {
      const lines = doc.splitTextToSize(`• ${w}`, 516);
      doc.text(lines, margin, y);
      y += lines.length * 12 + 4;
    }
  }

  y += 10;
  doc.setFont("helvetica", "bold");
  doc.text("Appeal Draft", margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  const body = doc.splitTextToSize(input.draftText, 516);
  for (const line of body) {
    if (y > 720) {
      doc.addPage();
      y = margin;
    }
    doc.text(line, margin, y);
    y += 12;
  }

  return new Uint8Array(doc.output("arraybuffer"));
}

export function appealCompletenessScore(draftText: string): number {
  const checks = [
    /payer/i.test(draftText),
    /ICD|diagnosis/i.test(draftText),
    /CPT|procedure/i.test(draftText),
    /evidence|policy|\[E\d+\]/i.test(draftText),
    /missing/i.test(draftText),
    /human review|reviewer/i.test(draftText),
    /amount|\$/i.test(draftText),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
