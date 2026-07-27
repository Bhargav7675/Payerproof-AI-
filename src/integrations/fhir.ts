/**
 * FHIR R4 sandbox adapter (read-only).
 * Maps synthetic Patient/Encounter/Claim resources for demo integrations.
 */

export type FhirPatient = {
  resourceType: "Patient";
  id: string;
  name: { text: string }[];
  birthDate?: string;
};

export type FhirEncounter = {
  resourceType: "Encounter";
  id: string;
  status: string;
  subject: { reference: string };
  period?: { start?: string; end?: string };
};

export type FhirClaim = {
  resourceType: "Claim";
  id: string;
  status: string;
  use: string;
  patient: { reference: string };
  provider: { display: string };
  diagnosis?: { diagnosisCodeableConcept: { coding: { code: string }[] } }[];
  item?: { productOrService: { coding: { code: string }[] } }[];
  total?: { value: number; currency: string };
};

const sandbox: Record<
  string,
  { patient: FhirPatient; encounter: FhirEncounter; claim: FhirClaim }
> = {
  "syn-001": {
    patient: {
      resourceType: "Patient",
      id: "syn-001",
      name: [{ text: "Synthetic Patient A" }],
      birthDate: "1980-01-01",
    },
    encounter: {
      resourceType: "Encounter",
      id: "enc-001",
      status: "finished",
      subject: { reference: "Patient/syn-001" },
      period: { start: "2025-11-01", end: "2025-11-02" },
    },
    claim: {
      resourceType: "Claim",
      id: "claim-001",
      status: "active",
      use: "claim",
      patient: { reference: "Patient/syn-001" },
      provider: { display: "Riverbend Orthopedics" },
      diagnosis: [
        {
          diagnosisCodeableConcept: {
            coding: [{ code: "M54.5" }],
          },
        },
      ],
      item: [
        {
          productOrService: {
            coding: [{ code: "72148" }],
          },
        },
      ],
      total: { value: 1250, currency: "USD" },
    },
  },
};

export function getSandboxBundle(patientId: string) {
  return sandbox[patientId] ?? null;
}

export function listSandboxPatients() {
  return Object.values(sandbox).map((b) => b.patient);
}

export function mapFhirClaimToIntake(patientId: string) {
  const bundle = getSandboxBundle(patientId);
  if (!bundle) return null;
  return {
    fhirPatientId: bundle.patient.id,
    fhirEncounterId: bundle.encounter.id,
    providerName: bundle.claim.provider.display,
    claimAmount: bundle.claim.total?.value ?? 0,
    icdCodes:
      bundle.claim.diagnosis?.flatMap((d) =>
        d.diagnosisCodeableConcept.coding.map((c) => c.code)
      ) ?? [],
    cptCodes:
      bundle.claim.item?.flatMap((i) =>
        i.productOrService.coding.map((c) => c.code)
      ) ?? [],
  };
}
