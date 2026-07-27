# PayerProof AI

Enterprise evidence-backed healthcare claim and financial risk copilot for revenue cycle workflows.

> No evidence, no claim. Weak evidence, flag for review. High risk, route to a human reviewer.

**Compliance posture (v1):** synthetic / de-identified data only. Drafts are for human review. No auto-submit of claims or appeals.

## Live
Production: https://payerproof-ai.vercel.app

## Stack
- Next.js App Router + TypeScript + Tailwind + shadcn/ui
- Clerk Organizations (optional; `AUTH_MODE=dev` for local)
- PostgreSQL via Prisma (Neon / Prisma Postgres)
- Multi-agent claim pipeline + policy RAG
- Vercel-ready deployment

## Quick start

```bash
cp .env.example .env
# set DATABASE_URL
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts
- `npm run dev` — local app
- `npm run build` — production build
- `npm run db:seed` — ingest synthetic policies + sample cases
- `npm run eval` — synthetic benchmark (≥50 scenarios)
- `npm run eval:adversarial` — adversarial safety gate
- `npm run deploy` — deploy to Vercel production

## Product surfaces
Landing, dashboard, claim cases, evidence viewer, appeal draft, patient explanation, audit trace, human review queue, prior-auth track, analytics/ROI, admin policy corpus.

## Enterprise upgrades
See [docs/enterprise_hardening.md](docs/enterprise_hardening.md) for RBAC/ABAC, policy versioning, Inngest jobs, FHIR/clearinghouse stubs, SIEM/Slack alerts, analytics/ROI, appeal PDF, adversarial CI gate, and HIPAA checklist.

## Research materials
| File | Purpose |
| --- | --- |
| [PayerProof_AI_Project_Report.pdf](./PayerProof_AI_Project_Report.pdf) | Main project report |
| [Deep Claim.pdf](./Deep%20Claim.pdf) | Denial-risk / payer-response research foundation |
| [AI-Generated prior Authorization Letters.pdf](./AI-Generated%20prior%20Authorization%20Letters.pdf) | Prior authorization letter research foundation |

## Docs
- [Architecture](docs/architecture.md)
- [Model card](docs/model_card.md)
- [Threat model](docs/threat_model.md)
- [Enterprise hardening](docs/enterprise_hardening.md)

## Author
Bhargav Boyapati · bhargavboyapati2602@gmail.com
