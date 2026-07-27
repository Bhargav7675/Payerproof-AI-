import { NextResponse } from "next/server";
import {
  getSandboxBundle,
  listSandboxPatients,
  mapFhirClaimToIntake,
} from "@/integrations/fhir";
import { requireSession } from "@/server/auth";

export async function GET(req: Request) {
  await requireSession();
  const url = new URL(req.url);
  const patientId = url.searchParams.get("patientId");
  if (!patientId) {
    return NextResponse.json({ patients: listSandboxPatients() });
  }
  const bundle = getSandboxBundle(patientId);
  if (!bundle) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({
    bundle,
    intake: mapFhirClaimToIntake(patientId),
  });
}
