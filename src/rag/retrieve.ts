import { prisma } from "@/server/db";
import { chunkText, cosineSimilarity, embedText } from "@/rag/embeddings";
import { Prisma } from "@/generated/prisma/client";
import { enterpriseConfig } from "@/server/config";

export async function ingestPolicyDocument(input: {
  organizationId?: string | null;
  title: string;
  payerName: string;
  content: string;
  effectiveDate?: string;
  expirationDate?: string;
  sourcePath?: string;
  isGlobal?: boolean;
  changeNote?: string;
}) {
  const existing = await prisma.policyDocument.findFirst({
    where: {
      title: input.title,
      payerName: input.payerName,
      organizationId: input.organizationId ?? null,
      isCurrent: true,
      deletedAt: null,
    },
  });

  let doc;
  if (existing) {
    await prisma.policyDocument.update({
      where: { id: existing.id },
      data: { isCurrent: false },
    });
    const nextVersion = existing.version + 1;
    doc = await prisma.policyDocument.create({
      data: {
        organizationId: input.organizationId ?? null,
        title: input.title,
        payerName: input.payerName,
        content: input.content,
        effectiveDate: input.effectiveDate,
        expirationDate: input.expirationDate,
        sourcePath: input.sourcePath,
        isGlobal: input.isGlobal ?? !input.organizationId,
        version: nextVersion,
        isCurrent: true,
      },
    });
    await prisma.policyVersion.create({
      data: {
        policyDocumentId: doc.id,
        version: nextVersion,
        effectiveDate: input.effectiveDate,
        expirationDate: input.expirationDate,
        content: input.content,
        changeNote: input.changeNote ?? `Version ${nextVersion}`,
      },
    });
  } else {
    doc = await prisma.policyDocument.create({
      data: {
        organizationId: input.organizationId ?? null,
        title: input.title,
        payerName: input.payerName,
        content: input.content,
        effectiveDate: input.effectiveDate,
        expirationDate: input.expirationDate,
        sourcePath: input.sourcePath,
        isGlobal: input.isGlobal ?? !input.organizationId,
        version: 1,
        isCurrent: true,
      },
    });
    await prisma.policyVersion.create({
      data: {
        policyDocumentId: doc.id,
        version: 1,
        effectiveDate: input.effectiveDate,
        expirationDate: input.expirationDate,
        content: input.content,
        changeNote: input.changeNote ?? "Initial version",
      },
    });
  }

  const chunks = chunkText(input.content);
  for (const chunk of chunks) {
    const { vector, model } = await embedText(chunk.text);
    await prisma.policyChunk.create({
      data: {
        policyDocumentId: doc.id,
        chunkText: chunk.text,
        sectionTitle: chunk.sectionTitle,
        sourcePage: chunk.sourcePage,
        embedding: vector as Prisma.InputJsonValue,
        embeddingModel: model,
      },
    });
  }

  return doc;
}

export async function retrievePolicyEvidence(input: {
  organizationId: string;
  query: string;
  payerName?: string;
  topK?: number;
}) {
  const topK = input.topK ?? 5;
  const { vector: queryEmbedding } = await embedText(input.query);

  const chunks = await prisma.policyChunk.findMany({
    where: {
      policyDocument: {
        isCurrent: true,
        deletedAt: null,
        OR: [{ isGlobal: true }, { organizationId: input.organizationId }],
        ...(input.payerName
          ? {
              payerName: {
                contains: input.payerName,
                mode: "insensitive" as const,
              },
            }
          : {}),
      },
    },
    include: { policyDocument: true },
    take: 800,
  });

  const scored = chunks
    .map((chunk) => {
      const embedding = Array.isArray(chunk.embedding)
        ? (chunk.embedding as number[])
        : [];
      // Dimension mismatch (openai vs local) → score 0
      const score =
        embedding.length === queryEmbedding.length
          ? cosineSimilarity(queryEmbedding, embedding)
          : 0;
      return { chunk, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .filter((s) => s.score >= enterpriseConfig.evidenceThreshold * 0.5);

  return scored.map(({ chunk, score }) => ({
    policyChunkId: chunk.id,
    policyDocumentId: chunk.policyDocumentId,
    payerName: chunk.policyDocument.payerName,
    title: chunk.policyDocument.title,
    version: chunk.policyDocument.version,
    effectiveDate: chunk.policyDocument.effectiveDate,
    chunkText: chunk.chunkText,
    sectionTitle: chunk.sectionTitle,
    sourcePage: chunk.sourcePage,
    relevanceScore: Number(score.toFixed(4)),
  }));
}
