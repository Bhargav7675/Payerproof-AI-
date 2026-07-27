import type { ClaimCase, ClaimDocument } from "@/generated/prisma/client";

export type PipelineContext = {
  claim: ClaimCase;
  documents: ClaimDocument[];
  documentText: string;
};

export type AgentResult = {
  confidence: number;
  output: Record<string, unknown>;
};

export function combineDocumentText(documents: ClaimDocument[]): string {
  return documents
    .map((d) => `--- ${d.fileName} (${d.documentType}) ---\n${d.textContent ?? ""}`)
    .join("\n\n");
}

export function extractCodes(text: string, pattern: RegExp): string[] {
  const matches = text.match(pattern) ?? [];
  return [...new Set(matches.map((m) => m.toUpperCase()))];
}

export function includesAny(text: string, terms: string[]): boolean {
  const lower = text.toLowerCase();
  return terms.some((t) => lower.includes(t.toLowerCase()));
}
