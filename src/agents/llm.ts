import { generateText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { enterpriseConfig } from "@/server/config";

const openai = process.env.OPENAI_API_KEY
  ? createOpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

export async function enhanceAppealWithLlm(input: {
  draftText: string;
  evidence: Array<{ title: string; chunkText: string; relevanceScore: number }>;
  warnings: string[];
}): Promise<{ text: string; usedLlm: boolean }> {
  if (!enterpriseConfig.llmEnabled || !openai) {
    return { text: input.draftText, usedLlm: false };
  }

  const citations = input.evidence
    .map(
      (e, i) =>
        `[E${i + 1}] ${e.title} (rel=${e.relevanceScore}): ${e.chunkText.slice(0, 300)}`
    )
    .join("\n");

  try {
    const { text } = await generateText({
      model: openai(process.env.OPENAI_MODEL ?? "gpt-4o-mini"),
      system: `You are an administrative healthcare appeal editor.
Rules:
- Only use facts present in the draft and citations.
- Every substantive claim must cite [E#].
- Never invent clinical findings, codes, or coverage guarantees.
- Not medical or legal advice.
- Keep human-review framing.`,
      prompt: `Polish this appeal draft for clarity while preserving all constraints.

WARNINGS:
${input.warnings.join("\n") || "None"}

CITATIONS:
${citations || "None"}

DRAFT:
${input.draftText}`,
    });

    if (enterpriseConfig.requireCitations && input.evidence.length > 0) {
      if (!/\[E\d+\]/.test(text)) {
        return { text: input.draftText, usedLlm: false };
      }
    }
    return { text: text.trim(), usedLlm: true };
  } catch {
    return { text: input.draftText, usedLlm: false };
  }
}

export async function enhancePatientExplanationWithLlm(input: {
  explanation: string;
}): Promise<{ text: string; usedLlm: boolean }> {
  if (!enterpriseConfig.llmEnabled || !openai) {
    return { text: input.explanation, usedLlm: false };
  }
  try {
    const { text } = await generateText({
      model: openai(process.env.OPENAI_MODEL ?? "gpt-4o-mini"),
      system:
        "Rewrite for plain-language patient advocacy. No medical/legal advice. Keep estimate disclaimers.",
      prompt: input.explanation,
    });
    return { text: text.trim(), usedLlm: true };
  } catch {
    return { text: input.explanation, usedLlm: false };
  }
}
