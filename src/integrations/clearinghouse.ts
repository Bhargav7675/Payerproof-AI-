/**
 * Clearinghouse / 837-835 partner stub.
 * Never auto-submits; only status inquiry + remittance simulation.
 */

export type ClearinghouseStatus =
  | "accepted"
  | "rejected"
  | "pending"
  | "paid"
  | "denied";

export async function inquireClaimStatus(ref: string): Promise<{
  reference: string;
  status: ClearinghouseStatus;
  remittance?: {
    paidAmount: number;
    patientResponsibility: number;
    denialCode?: string;
  };
}> {
  // Deterministic synthetic response from reference hash
  const n = [...ref].reduce((a, c) => a + c.charCodeAt(0), 0);
  const statuses: ClearinghouseStatus[] = [
    "accepted",
    "pending",
    "denied",
    "paid",
    "rejected",
  ];
  const status = statuses[n % statuses.length];
  return {
    reference: ref,
    status,
    remittance:
      status === "paid" || status === "denied"
        ? {
            paidAmount: status === "paid" ? 800 : 0,
            patientResponsibility: status === "paid" ? 50 : 0,
            denialCode: status === "denied" ? "CO-50" : undefined,
          }
        : undefined,
  };
}

export function build837Stub(input: {
  payerName: string;
  providerName: string;
  claimAmount: number;
  icdCodes: string[];
  cptCodes: string[];
}) {
  return {
    format: "X12-837P-stub",
    warning: "DRAFT ONLY — not for transmission",
    segments: [
      `BHT*0019*00*${Date.now()}*${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`,
      `NM1*85*2*${input.providerName}*****XX*1999999999`,
      `NM1*PR*2*${input.payerName}`,
      `CLM*SYNCLAIM*${input.claimAmount.toFixed(2)}***11:B:1*Y*A*Y*Y`,
      ...input.icdCodes.map((c, i) => `HI*ABK:${c}${i === 0 ? "" : ""}`),
      ...input.cptCodes.map((c) => `SV1*HC:${c}*${input.claimAmount.toFixed(2)}`),
    ],
  };
}
