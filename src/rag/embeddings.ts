import { enterpriseConfig } from "@/server/config";

/** Local deterministic embedding (always available). */
export function localEmbedText(text: string, dims = 256): number[] {
  const vec = new Array(dims).fill(0);
  const tokens = tokenize(text);
  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % dims;
    vec[idx] += 1;
    const idx2 = Math.abs(h >>> 8) % dims;
    vec[idx2] += 0.5;
  }
  return l2Normalize(vec);
}

export async function embedText(text: string): Promise<{
  vector: number[];
  model: string;
}> {
  if (
    enterpriseConfig.embeddingProvider === "openai" &&
    process.env.OPENAI_API_KEY
  ) {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small",
          input: text.slice(0, 8000),
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data: { embedding: number[] }[];
          model: string;
        };
        return {
          vector: l2Normalize(json.data[0].embedding),
          model: json.model,
        };
      }
    } catch {
      // fall through
    }
  }
  return { vector: localEmbedText(text), model: "local-hash-v1" };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function chunkText(
  text: string,
  opts: { maxChars?: number; overlap?: number } = {}
): { text: string; sectionTitle: string | null; sourcePage: number | null }[] {
  const maxChars = opts.maxChars ?? 900;
  const overlap = opts.overlap ?? 120;
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return [];

  const sections = cleaned.split(/\n(?=#{1,3}\s|[A-Z][A-Z0-9 /-]{8,}\n)/);
  const chunks: {
    text: string;
    sectionTitle: string | null;
    sourcePage: number | null;
  }[] = [];

  for (const section of sections) {
    const lines = section.trim().split("\n");
    const maybeTitle = lines[0]?.trim() ?? null;
    const sectionTitle =
      maybeTitle && maybeTitle.length < 120 ? maybeTitle : null;
    let body = section.trim();
    let pageGuess = 1;

    while (body.length > 0) {
      const slice = body.slice(0, maxChars);
      chunks.push({
        text: slice.trim(),
        sectionTitle,
        sourcePage: pageGuess,
      });
      if (body.length <= maxChars) break;
      body = body.slice(maxChars - overlap);
      pageGuess += 1;
    }
  }

  return chunks.filter((c) => c.text.length > 40);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);
}

function l2Normalize(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

/** Back-compat sync helper used by older call sites */
export function embedTextSync(text: string, dims = 256): number[] {
  return localEmbedText(text, dims);
}
