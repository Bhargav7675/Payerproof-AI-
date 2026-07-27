import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { inquireClaimStatus, build837Stub } from "@/integrations/clearinghouse";

export async function GET(req: Request) {
  await requireSession();
  const ref = new URL(req.url).searchParams.get("ref") ?? "SYN-REF";
  const status = await inquireClaimStatus(ref);
  return NextResponse.json(status);
}

export async function POST(req: Request) {
  await requireSession();
  const body = await req.json();
  return NextResponse.json(
    build837Stub({
      payerName: body.payerName ?? "Payer",
      providerName: body.providerName ?? "Provider",
      claimAmount: Number(body.claimAmount ?? 0),
      icdCodes: body.icdCodes ?? [],
      cptCodes: body.cptCodes ?? [],
    })
  );
}
