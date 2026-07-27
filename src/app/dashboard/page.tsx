export const dynamic = "force-dynamic";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireSession } from "@/server/auth";
import { getDashboardStats, listClaimCases } from "@/server/cases";

export default async function DashboardPage() {
  const session = await requireSession();
  const [stats, cases] = await Promise.all([
    getDashboardStats(session),
    listClaimCases(session),
  ]);

  return (
    <AppShell title="Claim operations dashboard">
      <div className="mb-8 grid gap-4 md:grid-cols-4">
        {[
          { label: "Reviewed cases", value: stats.total },
          { label: "High-risk / review", value: stats.highRisk },
          {
            label: "Amount at risk",
            value: `$${stats.deniedAmountAtRisk.toLocaleString()}`,
          },
          { label: "Human review queue", value: stats.humanReview },
        ].map((s) => (
          <Card key={s.label} className="border-emerald-950/10 bg-white/80">
            <CardHeader className="pb-2">
              <CardDescription>{s.label}</CardDescription>
              <CardTitle className="font-[family-name:var(--font-display)] text-3xl text-[#0f2b24]">
                {s.value}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-[family-name:var(--font-display)] text-xl text-[#0f2b24]">
          Recent cases
        </h2>
        <Link href="/cases/new" className={cn(buttonVariants())}>
          New claim case
        </Link>
      </div>

      <div className="space-y-3">
        {cases.length === 0 ? (
          <Card className="border-dashed bg-white/70">
            <CardContent className="py-10 text-center text-muted-foreground">
              No claim cases yet. Create one to run the multi-agent pipeline.
            </CardContent>
          </Card>
        ) : (
          cases.slice(0, 12).map((c) => (
            <Link key={c.id} href={`/cases/${c.id}`}>
              <Card className="mb-3 border-emerald-950/10 bg-white/80 transition hover:border-emerald-800/30">
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                  <div>
                    <CardTitle className="text-lg">
                      {c.payerName} · {c.providerName}
                    </CardTitle>
                    <CardDescription>
                      ${c.claimAmount.toLocaleString()} · {c.claimStatus}
                      {c.primaryIssue ? ` · ${c.primaryIssue}` : ""}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {c.riskLevel ? (
                      <Badge variant="secondary">{c.riskLevel}</Badge>
                    ) : null}
                    {c.humanReviewRequired ? (
                      <Badge className="bg-[#c49b54] text-[#0f2b24]">
                        Human review
                      </Badge>
                    ) : null}
                    {c.reliabilityScore != null ? (
                      <Badge variant="outline">
                        Reliability {c.reliabilityScore}
                      </Badge>
                    ) : null}
                  </div>
                </CardHeader>
              </Card>
            </Link>
          ))
        )}
      </div>
    </AppShell>
  );
}
