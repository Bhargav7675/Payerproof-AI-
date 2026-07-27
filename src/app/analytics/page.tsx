export const dynamic = "force-dynamic";

import { AppShell } from "@/components/app-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireSession } from "@/server/auth";
import { getAnalytics } from "@/server/analytics";
import { listWorkQueue } from "@/server/queue";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export default async function AnalyticsPage() {
  const session = await requireSession();
  const [analytics, queue] = await Promise.all([
    getAnalytics(session.organizationId),
    listWorkQueue(session.organizationId),
  ]);

  return (
    <AppShell title="Enterprise analytics & ROI">
      <div className="mb-8 grid gap-4 md:grid-cols-4">
        {[
          { label: "Cases", value: analytics.cases },
          {
            label: "Amount at risk",
            value: `$${Math.round(analytics.amountAtRisk).toLocaleString()}`,
          },
          {
            label: "Recovered",
            value: `$${Math.round(analytics.recoveredAmount).toLocaleString()}`,
          },
          {
            label: "Win rate (approved→won)",
            value: `${Math.round(analytics.closedLoop.winRate * 100)}%`,
          },
        ].map((s) => (
          <Card key={s.label} className="bg-white/85">
            <CardHeader className="pb-2">
              <CardDescription>{s.label}</CardDescription>
              <CardTitle className="font-[family-name:var(--font-display)] text-2xl">
                {s.value}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="bg-white/85">
          <CardHeader>
            <CardTitle>Closed-loop ROI</CardTitle>
            <CardDescription>
              AI recommended → human approved → appeal outcome
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>AI recommended: {analytics.closedLoop.aiRecommended}</p>
            <p>Human approved: {analytics.closedLoop.humanApproved}</p>
            <p>Won: {analytics.closedLoop.won}</p>
            <p>
              Approval conversion:{" "}
              {Math.round(analytics.closedLoop.conversion * 100)}%
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white/85">
          <CardHeader>
            <CardTitle>Fairness by payer</CardTitle>
            <CardDescription>
              High-risk and low-reliability rates (error-rate style monitoring)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.fairness.map((f) => (
              <div key={f.payer} className="flex items-center justify-between text-sm">
                <span>{f.payer}</span>
                <span className="text-muted-foreground">
                  n={f.volume} · HR {(f.highRiskRate * 100).toFixed(0)}% · LR{" "}
                  {(f.lowReliabilityRate * 100).toFixed(0)}%
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 font-[family-name:var(--font-display)] text-xl">
        SLA work queue
      </h2>
      <div className="space-y-3">
        {queue.map((q) => (
          <Card key={q.id} className="bg-white/85">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">{q.title}</CardTitle>
                <CardDescription>
                  SLA {q.slaDueAt ? q.slaDueAt.toISOString() : "—"}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Badge>{q.priority}</Badge>
                <Badge variant="secondary">{q.status}</Badge>
                {q.claimCaseId ? (
                  <Link className="text-sm underline" href={`/cases/${q.claimCaseId}`}>
                    Open
                  </Link>
                ) : null}
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
