# PayerProof AI Architecture

## Overview
PayerProof AI is a multi-tenant healthcare revenue-cycle copilot that connects claim documents, payer policies, coding, medical-necessity verification, financial risk estimates, appeal drafting, and audit logging.

## Trust boundaries
- Organization isolation is enforced on every query via `organizationId`.
- Outputs are drafts for human review; there are no auto-submit endpoints for claims or appeals.
- v1 operates on synthetic/de-identified data only.
- Financial figures are labeled as estimates unless tied to exact EOB values.

## Runtime
- Next.js App Router UI + server actions
- Prisma + PostgreSQL (Neon / Prisma Postgres)
- Deterministic multi-agent pipeline with optional OpenAI enhancement later
- Local hashing embeddings + cosine retrieval (pgvector-compatible payload stored as JSON)

## Agent sequence
1. Intake
2. Coding
3. Policy retrieval (RAG)
4. Medical necessity
5. Financial risk
6. Appeal draft
7. Patient explanation
8. Verifier + audit
