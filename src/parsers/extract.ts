import mammoth from "mammoth";

export async function extractTextFromFile(
  buffer: Buffer,
  fileName: string,
  mimeType?: string
): Promise<string> {
  const lower = fileName.toLowerCase();
  const type = mimeType ?? "";

  if (
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    type.startsWith("text/")
  ) {
    return buffer.toString("utf-8");
  }

  if (
    lower.endsWith(".docx") ||
    type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value.trim();
  }

  if (lower.endsWith(".pdf") || type === "application/pdf") {
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      await parser.destroy();
      return (result.text ?? "").trim();
    } catch {
      // Fallback for environments where pdf-parse fails
      const asText = buffer.toString("utf-8");
      const readable = asText.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, " ");
      return readable.slice(0, 50000).trim();
    }
  }

  return buffer.toString("utf-8");
}

export function detectDocumentType(
  fileName: string,
  text: string
):
  | "claim_form"
  | "eob"
  | "denial_letter"
  | "payer_policy"
  | "prior_authorization"
  | "clinical_note"
  | "other" {
  const hay = `${fileName} ${text}`.toLowerCase();
  if (hay.includes("explanation of benefits") || hay.includes("eob")) {
    return "eob";
  }
  if (hay.includes("denial") || hay.includes("not medically necessary")) {
    return "denial_letter";
  }
  if (hay.includes("prior authorization") || hay.includes("preauthorization")) {
    return "prior_authorization";
  }
  if (
    hay.includes("clinical note") ||
    hay.includes("progress note") ||
    hay.includes("history of present illness")
  ) {
    return "clinical_note";
  }
  if (
    hay.includes("coverage policy") ||
    hay.includes("medical policy") ||
    hay.includes("medical necessity criteria")
  ) {
    return "payer_policy";
  }
  if (hay.includes("cms-1500") || hay.includes("ub-04") || hay.includes("claim")) {
    return "claim_form";
  }
  return "other";
}
