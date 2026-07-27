-- Optional pgvector + RLS hardening for Neon/Postgres
-- Apply manually: psql "$DATABASE_URL" -f prisma/sql/enterprise_hardening.sql

CREATE EXTENSION IF NOT EXISTS vector;

-- Example vector column (app currently stores JSON embeddings for portability).
-- ALTER TABLE "PolicyChunk" ADD COLUMN IF NOT EXISTS embedding_vector vector(1536);

ALTER TABLE "ClaimCase" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClaimDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppealDraft" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PolicyDocument" ENABLE ROW LEVEL SECURITY;

-- App sets: SELECT set_config('app.organization_id', '<orgId>', true);
CREATE POLICY claim_case_org_isolation ON "ClaimCase"
  USING ("organizationId" = current_setting('app.organization_id', true));

CREATE POLICY claim_document_org_isolation ON "ClaimDocument"
  USING (
    EXISTS (
      SELECT 1 FROM "ClaimCase" c
      WHERE c.id = "ClaimDocument"."claimCaseId"
        AND c."organizationId" = current_setting('app.organization_id', true)
    )
  );

CREATE POLICY audit_org_isolation ON "AuditEvent"
  USING ("organizationId" = current_setting('app.organization_id', true));

CREATE POLICY appeal_org_isolation ON "AppealDraft"
  USING (
    EXISTS (
      SELECT 1 FROM "ClaimCase" c
      WHERE c.id = "AppealDraft"."claimCaseId"
        AND c."organizationId" = current_setting('app.organization_id', true)
    )
  );

CREATE POLICY policy_org_isolation ON "PolicyDocument"
  USING (
    "isGlobal" = true
    OR "organizationId" = current_setting('app.organization_id', true)
  );
