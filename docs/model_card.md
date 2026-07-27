# Model Card — PayerProof AI

## Intended use
Administrative healthcare intelligence for claim denial risk review, medical-necessity documentation checks, financial exposure estimates, and appeal packet drafting.

## Out of scope
- Clinical diagnosis or treatment recommendations
- Legal advice
- Automatic claim/appeal submission
- Real PHI processing without BAA-backed deployment controls

## Data
v1 uses synthetic claim scenarios and synthetic/public-style payer policy text.

## Metrics
See `evaluation/run-benchmark.ts` for denial-reason proxy accuracy, retrieval precision proxy, necessity checklist accuracy, verifier flag rate, and human-review routing rate.

## Human oversight
High-risk / low-confidence / weak / unsupported / conflict cases are forced into the human review queue.
