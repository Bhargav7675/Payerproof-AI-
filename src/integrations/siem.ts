import { enterpriseConfig } from "@/server/config";
import { prisma } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";

export async function emitSiemEvent(input: {
  organizationId: string;
  severity: string;
  eventType: string;
  message: string;
  payload?: Record<string, unknown>;
}) {
  const event = await prisma.siemEvent.create({
    data: {
      organizationId: input.organizationId,
      severity: input.severity,
      eventType: input.eventType,
      message: input.message,
      payload: (input.payload ?? {}) as Prisma.InputJsonValue,
    },
  });

  let delivered = false;
  if (enterpriseConfig.siemWebhookUrl) {
    try {
      const res = await fetch(enterpriseConfig.siemWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "payerproof-ai",
          ...input,
          id: event.id,
          timestamp: new Date().toISOString(),
        }),
      });
      delivered = res.ok;
    } catch {
      delivered = false;
    }
  } else {
    delivered = true; // stored locally
  }

  if (delivered) {
    await prisma.siemEvent.update({
      where: { id: event.id },
      data: { delivered: true },
    });
  }

  return event;
}

export async function notifyReviewQueue(input: {
  organizationId: string;
  claimCaseId: string;
  title: string;
  priority: string;
}) {
  const text = `PayerProof review required: ${input.title} (${input.priority}) case=${input.claimCaseId}`;
  const payloads = [
    enterpriseConfig.slackWebhookUrl
      ? { url: enterpriseConfig.slackWebhookUrl, body: { text } }
      : null,
    enterpriseConfig.teamsWebhookUrl
      ? {
          url: enterpriseConfig.teamsWebhookUrl,
          body: { text },
        }
      : null,
  ].filter(Boolean) as { url: string; body: object }[];

  for (const p of payloads) {
    try {
      await fetch(p.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p.body),
      });
    } catch {
      // non-blocking
    }
  }

  await emitSiemEvent({
    organizationId: input.organizationId,
    severity: "info",
    eventType: "review.queued",
    message: text,
    payload: input,
  });
}
