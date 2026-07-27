# Enterprise Hardening Guide

## Enabled in this release
- Fine-grained RBAC/ABAC (`src/server/rbac.ts`)
- Feature flags per org
- Facilities hierarchy
- Policy versioning
- Immutable hashed audit export (`/api/audit/export`)
- Private document storage helper + SHA-256
- Inngest async analysis + retention sweep
- OpenAI embeddings path + LLM appeal/patient enhancement with citation gate
- Denial probability proxy agent
- SLA work queue + Slack/Teams/SIEM webhooks
- FHIR R4 sandbox + clearinghouse stub (no auto-submit)
- Prior-auth track
- Analytics / fairness / closed-loop ROI
- Appeal PDF export + completeness score
- Adversarial evaluation gate
- Optional Postgres RLS + pgvector SQL (`prisma/sql/enterprise_hardening.sql`)

## Production checklist
1. Claim/replace DATABASE_URL with Neon permanent DB; `prisma db push`
2. Apply `prisma/sql/enterprise_hardening.sql` on Neon
3. Set Clerk keys + `AUTH_MODE=clerk` + enable Organizations/SSO
4. Set `BLOB_READ_WRITE_TOKEN`, `OPENAI_API_KEY`, Inngest keys
5. Set Slack/Teams/SIEM webhooks
6. Enable `HIPAA_MODE=true` only after BAAs are in place
7. Run `npm run db:seed && npm run eval && npm run eval:adversarial`
8. Deploy `npx vercel --prod`

## Explicit non-goals still remaining for true PHI production
- Signed BAA stack across all vendors
- Customer-managed keys / private VPC
- Live Epic/Cerner write-back
- Real X12 clearinghouse transmission
