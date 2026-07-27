import { createHash } from "crypto";
import { prisma } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { emitSiemEvent } from "@/integrations/siem";

export async function writeAuditEvent(input: {
  organizationId: string;
  claimCaseId?: string;
  userId?: string;
  action: string;
  details?: Prisma.InputJsonValue;
}) {
  const payload = JSON.stringify({
    organizationId: input.organizationId,
    claimCaseId: input.claimCaseId ?? null,
    userId: input.userId ?? null,
    action: input.action,
    details: input.details ?? null,
    ts: new Date().toISOString(),
  });
  const immutableHash = createHash("sha256").update(payload).digest("hex");

  const event = await prisma.auditEvent.create({
    data: {
      organizationId: input.organizationId,
      claimCaseId: input.claimCaseId,
      userId: input.userId,
      action: input.action,
      details: input.details,
      immutableHash,
    },
  });

  if (
    input.action.includes("forbidden") ||
    input.action.includes("break_glass") ||
    input.action.includes("phi")
  ) {
    await emitSiemEvent({
      organizationId: input.organizationId,
      severity: "high",
      eventType: input.action,
      message: `Security-relevant audit: ${input.action}`,
      payload: { auditEventId: event.id, hash: immutableHash },
    });
  }

  return event;
}

export async function exportAuditTrail(organizationId: string) {
  const events = await prisma.auditEvent.findMany({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
  });

  let prev = "";
  const chain = events.map((e) => {
    const link = createHash("sha256")
      .update(`${prev}|${e.immutableHash ?? e.id}|${e.createdAt.toISOString()}`)
      .digest("hex");
    prev = link;
    return {
      id: e.id,
      action: e.action,
      createdAt: e.createdAt.toISOString(),
      claimCaseId: e.claimCaseId,
      userId: e.userId,
      immutableHash: e.immutableHash,
      chainHash: link,
      details: e.details,
    };
  });

  return {
    organizationId,
    exportedAt: new Date().toISOString(),
    count: chain.length,
    chainTip: prev,
    events: chain,
  };
}
