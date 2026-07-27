export const enterpriseConfig = {
  hipaaMode: process.env.HIPAA_MODE === "true",
  authMode: process.env.AUTH_MODE === "clerk" ? "clerk" : "dev",
  requireCitations: process.env.REQUIRE_CITATIONS !== "false",
  embeddingProvider:
    process.env.OPENAI_API_KEY && process.env.USE_OPENAI_EMBEDDINGS === "true"
      ? "openai"
      : "local",
  llmEnabled: Boolean(process.env.OPENAI_API_KEY),
  blobEnabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
  slackWebhookUrl: process.env.SLACK_WEBHOOK_URL ?? "",
  teamsWebhookUrl: process.env.TEAMS_WEBHOOK_URL ?? "",
  siemWebhookUrl: process.env.SIEM_WEBHOOK_URL ?? "",
  defaultRetentionDays: Number(process.env.RETENTION_DAYS ?? 2555),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 25),
  evidenceThreshold: Number(process.env.EVIDENCE_THRESHOLD ?? 0.35),
};

export function assertSyntheticOnlyUpload(phiClass?: string) {
  if (enterpriseConfig.hipaaMode) return;
  if (phiClass && phiClass !== "synthetic" && phiClass !== "deidentified") {
    throw new Error(
      "PHI_UPLOAD_BLOCKED: v1 without HIPAA_MODE only accepts synthetic/de-identified documents"
    );
  }
}
