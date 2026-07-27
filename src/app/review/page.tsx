export const dynamic = "force-dynamic";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireSession } from "@/server/auth";
import { listReviewQueue } from "@/server/cases";

export default async function ReviewQueuePage() {
  const session = await requireSession();
  const cases = await listReviewQueue(session);

  return (
    <AppShell title="Human review queue">
      <p className="mb-6 max-w-2xl text-sm text-muted-foreground">
        High-risk, low-confidence, weak/unsupported necessity, and conflict cases
        are routed here. Reviewers approve appeal packets or request changes —
        nothing is auto-submitted.
      </p>
      <div className="space-y-3">
        {cases.length === 0 ? (
          <Card className="bg-white/80">
            <CardHeader>
              <CardTitle>Queue clear</CardTitle>
              <CardDescription>
                No cases currently require human review.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          cases.map((c) => (
            <Link key={c.id} href={`/cases/${c.id}`}>
              <Card className="mb-3 border-[#c49b54]/40 bg-white/85 hover:border-[#c49b54]">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>
                      {c.payerName} · ${c.claimAmount.toLocaleString()}
                    </CardTitle>
                    <CardDescription>
                      {c.primaryIssue || "Needs review"} · reliability{" "}
                      {c.reliabilityScore ?? "—"}
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Badge className="bg-[#c49b54] text-[#0f2b24]">
                      {c.reviewStatus}
                    </Badge>
                    {c.riskLevel ? <Badge variant="outline">{c.riskLevel}</Badge> : null}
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
