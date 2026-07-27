export const dynamic = "force-dynamic";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireSession } from "@/server/auth";
import { listClaimCases } from "@/server/cases";

export default async function CasesPage() {
  const session = await requireSession();
  const cases = await listClaimCases(session);

  return (
    <AppShell title="Claim cases">
      <div className="mb-6 flex justify-end">
        <Link href="/cases/new" className={cn(buttonVariants())}>
          New claim case
        </Link>
      </div>
      <div className="space-y-3">
        {cases.map((c) => (
          <Link key={c.id} href={`/cases/${c.id}`}>
            <Card className="mb-3 border-emerald-950/10 bg-white/80 hover:border-emerald-800/30">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>
                    {c.payerName} — ${c.claimAmount.toLocaleString()}
                  </CardTitle>
                  <CardDescription>
                    {c.providerName} · ICD {c.icdCodes.join(", ") || "—"} · CPT{" "}
                    {c.cptCodes.join(", ") || "—"}
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Badge variant="secondary">{c.claimStatus}</Badge>
                  {c.riskLevel ? <Badge>{c.riskLevel}</Badge> : null}
                </div>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
