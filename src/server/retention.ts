import { prisma } from "@/server/db";

export async function runRetentionSweep() {
  const orgs = await prisma.organization.findMany({
    where: { deletedAt: null },
    select: { id: true, retentionDays: true },
  });

  let softDeleted = 0;
  for (const org of orgs) {
    const cutoff = new Date(
      Date.now() - org.retentionDays * 24 * 60 * 60 * 1000
    );
    const res = await prisma.claimCase.updateMany({
      where: {
        organizationId: org.id,
        deletedAt: null,
        updatedAt: { lt: cutoff },
        claimStatus: "closed",
      },
      data: { deletedAt: new Date() },
    });
    softDeleted += res.count;
  }

  return { softDeleted, orgs: orgs.length };
}
