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
import { ingestPolicyAction } from "@/app/actions";
import { canManagePolicies, requireSession } from "@/server/auth";
import { listPolicies } from "@/server/cases";

export default async function AdminPage() {
  const session = await requireSession();
  const policies = await listPolicies(session);
  const canManage = canManagePolicies(session.role);

  async function ingest(formData: FormData) {
    "use server";
    await ingestPolicyAction(formData);
  }

  return (
    <AppShell title="Admin · policy corpus & org">
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card className="bg-white/85">
          <CardHeader>
            <CardDescription>Organization</CardDescription>
            <CardTitle className="text-lg">{session.name}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Role: <Badge variant="secondary">{session.role}</Badge>
            <div className="mt-2">{session.email}</div>
          </CardContent>
        </Card>
        <Card className="bg-white/85 md:col-span-2">
          <CardHeader>
            <CardTitle>Launch controls</CardTitle>
            <CardDescription>
              Synthetic/de-identified data only in v1. Clerk Organizations enable
              multi-tenant RBAC when AUTH_MODE=clerk. HIPAA mode, SSO, and
              retention are organization settings.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3 text-sm">
            <a className="underline" href="/api/audit/export">
              Export immutable audit trail (JSON)
            </a>
            <a className="underline" href="/api/fhir/sandbox">
              FHIR sandbox patients
            </a>
            <a className="underline" href="/analytics">
              Analytics / fairness / ROI
            </a>
          </CardContent>
        </Card>
      </div>

      {canManage ? (
        <Card className="mb-8 bg-white/85">
          <CardHeader>
            <CardTitle>Ingest payer policy</CardTitle>
            <CardDescription>
              Policies are chunked and embedded for RAG retrieval.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={ingest} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="title">Title</Label>
                  <Input id="title" name="title" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="payerName">Payer</Label>
                  <Input id="payerName" name="payerName" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="effectiveDate">Effective date</Label>
                  <Input id="effectiveDate" name="effectiveDate" placeholder="2025-01-01" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="content">Policy content</Label>
                <Textarea id="content" name="content" rows={8} required />
              </div>
              <Button type="submit" className="bg-[#0f2b24]">
                Ingest policy
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <h2 className="mb-3 font-[family-name:var(--font-display)] text-xl">
        Policy corpus
      </h2>
      <div className="space-y-3">
        {policies.map((p) => (
          <Card key={p.id} className="bg-white/85">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">{p.title}</CardTitle>
                <CardDescription>
                  {p.payerName}
                  {p.effectiveDate ? ` · effective ${p.effectiveDate}` : ""}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                {p.isGlobal ? <Badge>Global</Badge> : <Badge variant="secondary">Org</Badge>}
                <Badge variant="outline">{p._count.chunks} chunks</Badge>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
