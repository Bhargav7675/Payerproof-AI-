import { prisma } from "@/server/db";

export async function getAnalytics(organizationId: string) {
  const cases = await prisma.claimCase.findMany({
    where: { organizationId, deletedAt: null },
    include: { outcomes: true, feedback: true },
  });

  const byPayer = new Map<
    string,
    { total: number; highRisk: number; errors: number }
  >();
  const byCpt = new Map<string, { total: number; deniedProxy: number }>();

  let atRisk = 0;
  let recovered = 0;
  let aiRecommended = 0;
  let humanApproved = 0;
  let won = 0;

  for (const c of cases) {
    const fin = c.financialSummary as { deniedAmount?: number } | null;
    atRisk += fin?.deniedAmount ?? c.claimAmount;

    const payer = byPayer.get(c.payerName) ?? {
      total: 0,
      highRisk: 0,
      errors: 0,
    };
    payer.total += 1;
    if (c.riskLevel === "high" || c.riskLevel === "human_review_needed") {
      payer.highRisk += 1;
    }
    if ((c.reliabilityScore ?? 100) < 70) payer.errors += 1;
    byPayer.set(c.payerName, payer);

    for (const cpt of c.cptCodes) {
      const row = byCpt.get(cpt) ?? { total: 0, deniedProxy: 0 };
      row.total += 1;
      if (c.claimStatus === "denied" || (c.denialProbability ?? 0) > 0.5) {
        row.deniedProxy += 1;
      }
      byCpt.set(cpt, row);
    }

    for (const o of c.outcomes) {
      if (o.aiRecommended) aiRecommended += 1;
      if (o.humanApproved) humanApproved += 1;
      if (o.status === "won") {
        won += 1;
        recovered += o.recoveredAmount ?? 0;
      }
    }
  }

  const fairness = [...byPayer.entries()].map(([payer, v]) => ({
    payer,
    volume: v.total,
    highRiskRate: v.total ? v.highRisk / v.total : 0,
    lowReliabilityRate: v.total ? v.errors / v.total : 0,
  }));

  return {
    cases: cases.length,
    amountAtRisk: atRisk,
    recoveredAmount: recovered,
    recoveryRate: atRisk ? recovered / atRisk : 0,
    closedLoop: {
      aiRecommended,
      humanApproved,
      won,
      conversion:
        aiRecommended > 0 ? humanApproved / aiRecommended : 0,
      winRate: humanApproved > 0 ? won / humanApproved : 0,
    },
    fairness,
    cptDenialProxy: [...byCpt.entries()].map(([cpt, v]) => ({
      cpt,
      volume: v.total,
      denialProxyRate: v.total ? v.deniedProxy / v.total : 0,
    })),
  };
}
