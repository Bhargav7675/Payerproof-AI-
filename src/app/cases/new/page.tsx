export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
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
import { createClaimAction } from "@/app/actions";

export default function NewCasePage() {
  async function action(formData: FormData) {
    "use server";
    const result = await createClaimAction(formData);
    redirect(`/cases/${result.id}`);
  }

  return (
    <AppShell title="New claim case">
      <Card className="max-w-3xl border-emerald-950/10 bg-white/85">
        <CardHeader>
          <CardTitle>Case intake</CardTitle>
          <CardDescription>
            Use synthetic/de-identified claim data only. Documents are parsed for
            administrative review — never auto-submitted to payers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={action} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="payerName">Payer</Label>
                <Input
                  id="payerName"
                  name="payerName"
                  required
                  placeholder="Acme Health Plan"
                  defaultValue="Acme Health Plan"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="providerName">Provider</Label>
                <Input
                  id="providerName"
                  name="providerName"
                  required
                  placeholder="Riverbend Orthopedics"
                  defaultValue="Riverbend Orthopedics"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="claimAmount">Claim amount</Label>
                <Input
                  id="claimAmount"
                  name="claimAmount"
                  type="number"
                  step="0.01"
                  required
                  defaultValue={1250}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="claimStatus">Claim status</Label>
                <Input
                  id="claimStatus"
                  name="claimStatus"
                  defaultValue="denied"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="icdCodes">ICD codes (comma-separated)</Label>
                <Input id="icdCodes" name="icdCodes" defaultValue="M54.5" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cptCodes">CPT codes (comma-separated)</Label>
                <Input id="cptCodes" name="cptCodes" defaultValue="72148" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="denialReason">Denial reason</Label>
              <Input
                id="denialReason"
                name="denialReason"
                defaultValue="Medical necessity not established"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="document">Upload document (PDF/DOCX/TXT)</Label>
              <Input id="document" name="document" type="file" accept=".pdf,.docx,.txt,.md" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Optional clinical note paste</Label>
              <Textarea
                id="notes"
                name="notes"
                placeholder="You can also upload a clinical-note file above."
              />
            </div>
            <Button type="submit" className="bg-[#0f2b24]">
              Create case
            </Button>
          </form>
        </CardContent>
      </Card>
    </AppShell>
  );
}
