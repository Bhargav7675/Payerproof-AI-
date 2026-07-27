import { QueuePriority, WorkItemStatus } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { notifyReviewQueue } from "@/integrations/siem";

export async function enqueueHumanReview(input: {
  organizationId: string;
  claimCaseId: string;
  title: string;
  priority?: QueuePriority;
  slaHours?: number;
}) {
  const slaDueAt = new Date(
    Date.now() + (input.slaHours ?? 24) * 60 * 60 * 1000
  );
  const item = await prisma.workQueueItem.create({
    data: {
      organizationId: input.organizationId,
      claimCaseId: input.claimCaseId,
      title: input.title,
      priority: input.priority ?? QueuePriority.high,
      status: WorkItemStatus.open,
      slaDueAt,
    },
  });

  await prisma.claimCase.update({
    where: { id: input.claimCaseId },
    data: { slaDueAt },
  });

  await notifyReviewQueue({
    organizationId: input.organizationId,
    claimCaseId: input.claimCaseId,
    title: input.title,
    priority: item.priority,
  });

  return item;
}

export async function listWorkQueue(organizationId: string) {
  return prisma.workQueueItem.findMany({
    where: {
      organizationId,
      status: { in: [WorkItemStatus.open, WorkItemStatus.assigned, WorkItemStatus.in_progress] },
    },
    include: { claimCase: true, assignee: true },
    orderBy: [{ priority: "desc" }, { slaDueAt: "asc" }],
  });
}

export async function assignWorkItem(
  id: string,
  organizationId: string,
  assigneeId: string
) {
  return prisma.workQueueItem.updateMany({
    where: { id, organizationId },
    data: { assigneeId, status: WorkItemStatus.assigned },
  });
}
