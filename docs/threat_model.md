# Threat Model (v1)

## Assets
- Claim case records, uploaded documents, policy corpus, audit logs, appeal drafts

## Threats & mitigations
| Threat | Mitigation |
|--------|------------|
| Cross-tenant data access | Org-scoped queries; hard fail on mismatch |
| PHI exposure in demo | Synthetic-only posture; no real PHI upload guidance |
| Unsupported AI claims | Verifier strips/flags unsupported statements |
| Secret leakage | `.env` gitignored; Vercel env for production |
| Auto-submission abuse | No payer submit APIs in product surface |
| Log leakage | Avoid logging raw document bodies in client |
