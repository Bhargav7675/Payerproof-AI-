export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  reviewDecisionAction,
  runAnalysisAction,
  uploadDocumentAction,
} from "@/app/actions";
import { requireSession } from "@/server/auth";
import { getClaimCase } from "@/server/cases";
import { ReviewStatus } from "@/generated/prisma/client";

export default async function CaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  let claim;
  try {
    claim = await getClaimCase(session, id);
  } catch {
    notFound();
  }

  async function analyze() {
    "use server";
    await runAnalysisAction(id);
  }

  async function upload(formData: FormData) {
    "use server";
    await uploadDocumentAction(id, formData);
  }

  async function approve() {
    "use server";
    await reviewDecisionAction(id, ReviewStatus.approved, "Approved for appeal packet");
  }

  async function needsChanges() {
    "use server";
    await reviewDecisionAction(
      id,
      ReviewStatus.needs_changes,
      "Needs additional documentation"
    );
  }

  const latestAppeal = claim.appealDrafts[0];
  const financial = claim.financialSummary as {
    deniedAmount?: number;
    appealPriority?: string;
    recoveryOpportunity?: number;
    label?: string;
  } | null;

  return (
    <AppShell title={`${claim.payerName} claim review`}>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{claim.claimStatus}</Badge>
        {claim.riskLevel ? <Badge>{claim.riskLevel}</Badge> : null}
        {claim.medicalNecessity ? (
          <Badge variant="outline">Necessity: {claim.medicalNecessity}</Badge>
        ) : null}
        {claim.reliabilityScore != null ? (
          <Badge variant="outline">Reliability {claim.reliabilityScore}/100</Badge>
        ) : null}
        {claim.humanReviewRequired ? (
          <Badge className="bg-[#c49b54] text-[#0f2b24]">Human review required</Badge>
        ) : null}
      </div>

      <Alert className="mb-6 border-emerald-900/20 bg-white/80">
        <AlertTitle>Reliability principle</AlertTitle>
        <AlertDescription>
          No evidence → no claim. Weak evidence → flag for review. High risk →
          human reviewer. Financial figures are estimates unless matched to EOB data.
        </AlertDescription>
      </Alert>

      <div className="mb-6 flex flex-wrap gap-3">
        <form action={analyze}>
          <Button type="submit" className="bg-[#0f2b24]">
            Run multi-agent analysis
          </Button>
        </form>
        <form action={approve}>
          <Button type="submit" variant="secondary">
            Approve appeal packet
          </Button>
        </form>
        <form action={needsChanges}>
          <Button type="submit" variant="outline">
            Request changes
          </Button>
        </form>
      </div>

      <div className="mb-8 grid gap-4 md:grid-cols-3">
        <Card className="bg-white/85">
          <CardHeader>
            <CardDescription>Claim amount</CardDescription>
            <CardTitle className="font-[family-name:var(--font-display)] text-3xl">
              ${claim.claimAmount.toLocaleString()}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {claim.providerName}
            <br />
            ICD: {claim.icdCodes.join(", ") || "—"}
            <br />
            CPT: {claim.cptCodes.join(", ") || "—"}
          </CardContent>
        </Card>
        <Card className="bg-white/85">
          <CardHeader>
            <CardDescription>Primary issue</CardDescription>
            <CardTitle className="text-lg">
              {claim.primaryIssue || "Not analyzed yet"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Denial: {claim.denialReason || "—"}
          </CardContent>
        </Card>
        <Card className="bg-white/85">
          <CardHeader>
            <CardDescription>Financial impact (estimate)</CardDescription>
            <CardTitle className="text-lg">
              Priority: {financial?.appealPriority ?? "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            At risk: ${Number(financial?.deniedAmount ?? claim.claimAmount).toLocaleString()}
            <br />
            Recovery opp: $
            {Number(financial?.recoveryOpportunity ?? 0).toLocaleString()}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="review" className="space-y-4">
        <TabsList className="bg-white/70">
          <TabsTrigger value="review">Review</TabsTrigger>
          <TabsTrigger value="evidence">Evidence</TabsTrigger>
          <TabsTrigger value="appeal">Appeal draft</TabsTrigger>
          <TabsTrigger value="patient">Patient explanation</TabsTrigger>
          <TabsTrigger value="audit">Audit trace</TabsTrigger>
          <TabsTrigger value="docs">Documents</TabsTrigger>
        </TabsList>

        <TabsContent value="review">
          <Card className="bg-white/85">
            <CardHeader>
              <CardTitle>Missing documentation</CardTitle>
            </CardHeader>
            <CardContent>
              {claim.missingDocuments.length ? (
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {claim.missingDocuments.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No missing items flagged (or analysis not run).
                </p>
              )}
              {claim.verification ? (
                <div className="mt-6 space-y-2 text-sm">
                  <p>
                    Unsupported claims:{" "}
                    {Array.isArray(claim.verification.unsupportedClaims)
                      ? claim.verification.unsupportedClaims.length
                      : 0}
                  </p>
                  <p>
                    Weak evidence items:{" "}
                    {Array.isArray(claim.verification.weakEvidenceItems)
                      ? claim.verification.weakEvidenceItems.length
                      : 0}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="evidence">
          <div className="space-y-3">
            {claim.evidenceChunks.length === 0 ? (
              <Card className="bg-white/85">
                <CardContent className="py-8 text-sm text-muted-foreground">
                  No evidence retrieved yet. Run analysis after uploading documents
                  and seeding payer policies.
                </CardContent>
              </Card>
            ) : (
              claim.evidenceChunks.map((e) => (
                <Card key={e.id} className="bg-white/85">
                  <CardHeader>
                    <CardTitle className="text-base">
                      {e.sectionTitle || "Policy excerpt"}
                    </CardTitle>
                    <CardDescription>
                      Relevance {e.relevanceScore?.toFixed(3) ?? "—"}
                      {e.sourcePage ? ` · page ${e.sourcePage}` : ""}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="whitespace-pre-wrap text-sm leading-relaxed">
                    {e.chunkText}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="appeal">
          <Card className="bg-white/85">
            <CardHeader>
              <CardTitle>Appeal draft (human review only)</CardTitle>
              <CardDescription>
                Never auto-submitted. Export and send only after reviewer approval.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {latestAppeal ? (
                <>
                  {latestAppeal.warnings.length ? (
                    <div className="mb-4 space-y-1">
                      {latestAppeal.warnings.map((w) => (
                        <Badge key={w} variant="outline" className="mr-2">
                          {w}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  <div className="mb-4 flex flex-wrap gap-3">
                    <a
                      className="text-sm underline"
                      href={`/api/cases/${claim.id}/appeal.pdf`}
                    >
                      Download appeal PDF
                    </a>
                    {latestAppeal.completenessScore != null ? (
                      <Badge variant="secondary">
                        Completeness {latestAppeal.completenessScore}%
                      </Badge>
                    ) : null}
                    {latestAppeal.llmEnhanced ? (
                      <Badge variant="outline">LLM enhanced</Badge>
                    ) : null}
                  </div>
                  <pre className="whitespace-pre-wrap rounded-lg bg-[#0f2b24]/5 p-4 text-sm leading-relaxed">
                    {latestAppeal.draftText}
                  </pre>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No appeal draft yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="patient">
          <Card className="bg-white/85">
            <CardHeader>
              <CardTitle>Patient-friendly explanation</CardTitle>
              <CardDescription>
                Administrative guidance only — not medical or legal advice.
              </CardDescription>
            </CardHeader>
            <CardContent className="whitespace-pre-wrap text-sm leading-relaxed">
              {claim.patientExplanation || "Run analysis to generate an explanation."}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <div className="space-y-3">
            {claim.agentRuns.map((run) => (
              <Card key={run.id} className="bg-white/85">
                <CardHeader>
                  <CardTitle className="text-base">{run.agentName}</CardTitle>
                  <CardDescription>
                    {run.status} · confidence{" "}
                    {run.confidenceScore != null
                      ? `${Math.round(run.confidenceScore * 100)}%`
                      : "—"}{" "}
                    · {run.createdAt.toISOString()}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <pre className="max-h-48 overflow-auto rounded bg-black/5 p-3 text-xs">
                    {JSON.stringify(run.outputJson, null, 2)}
                  </pre>
                </CardContent>
              </Card>
            ))}
            {claim.auditEvents.map((ev) => (
              <Card key={ev.id} className="bg-white/70">
                <CardHeader>
                  <CardTitle className="text-sm">{ev.action}</CardTitle>
                  <CardDescription>{ev.createdAt.toISOString()}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="docs">
          <Card className="mb-4 bg-white/85">
            <CardHeader>
              <CardTitle>Upload document</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={upload} className="flex flex-wrap items-end gap-3">
                <Input name="document" type="file" required accept=".pdf,.docx,.txt,.md" />
                <Button type="submit">Upload</Button>
              </form>
            </CardContent>
          </Card>
          <div className="space-y-3">
            {claim.documents.map((d) => (
              <Card key={d.id} className="bg-white/85">
                <CardHeader>
                  <CardTitle className="text-base">{d.fileName}</CardTitle>
                  <CardDescription>
                    {d.documentType} · {d.uploadedAt.toISOString()}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">
                    {(d.textContent ?? "").slice(0, 1200)}
                  </pre>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
