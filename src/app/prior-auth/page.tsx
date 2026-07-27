export const dynamic = "force-dynamic";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { requireSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { revalidatePath } from "next/cache";
import { PriorAuthStatus } from "@/generated/prisma/client";

export default async function PriorAuthPage() {
  const session = await requireSession();
  const items = await prisma.priorAuthCase.findMany({
    where: { organizationId: session.organizationId },
    orderBy: { createdAt: "desc" },
  });

  async function createPa(formData: FormData) {
    "use server";
    const s = await requireSession();
    const clinical = String(formData.get("notes") ?? "");
    const missing: string[] = [];
    if (!/physical therapy|conservative|nsaid/i.test(clinical)) {
      missing.push("conservative therapy history");
    }
    if (!/red flag|neurological|trauma/i.test(clinical)) {
      missing.push("red-flag assessment");
    }
    await prisma.priorAuthCase.create({
      data: {
        organizationId: s.organizationId,
        payerName: String(formData.get("payerName") ?? ""),
        procedureCode: String(formData.get("procedureCode") ?? ""),
        diagnosisCodes: String(formData.get("diagnosisCodes") ?? "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
        notes: clinical,
        missingItems: missing,
        status:
          missing.length === 0
            ? PriorAuthStatus.draft
            : PriorAuthStatus.pending_info,
        criteriaMet: {
          conservativeDocumented: missing.length === 0,
          checklistComplete: missing.length === 0,
        },
      },
    });
    revalidatePath("/prior-auth");
  }

  return (
    <AppShell title="Prior authorization track">
      <Card className="mb-8 max-w-3xl bg-white/85">
        <CardHeader>
          <CardTitle>New prior auth case</CardTitle>
          <CardDescription>
            Guideline checklist for advanced imaging — draft only, no auto-submit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={createPa} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="payerName">Payer</Label>
                <Input id="payerName" name="payerName" defaultValue="Acme Health Plan" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="procedureCode">Procedure CPT</Label>
                <Input id="procedureCode" name="procedureCode" defaultValue="72148" required />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="diagnosisCodes">Diagnosis ICD (comma-separated)</Label>
                <Input id="diagnosisCodes" name="diagnosisCodes" defaultValue="M54.5" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Clinical summary</Label>
              <Textarea id="notes" name="notes" rows={5} required />
            </div>
            <Button type="submit" className="bg-[#0f2b24]">
              Create PA case
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {items.map((p) => (
          <Card key={p.id} className="bg-white/85">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  {p.payerName} · CPT {p.procedureCode}
                </CardTitle>
                <CardDescription>
                  ICD {p.diagnosisCodes.join(", ") || "—"}
                </CardDescription>
              </div>
              <Badge>{p.status}</Badge>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Missing: {p.missingItems.join(", ") || "None"}
            </CardContent>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
