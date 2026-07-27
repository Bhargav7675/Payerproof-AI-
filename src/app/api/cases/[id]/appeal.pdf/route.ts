import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { assertAccess } from "@/server/rbac";
import { getClaimCase } from "@/server/cases";
import { buildAppealPdf } from "@/server/pdf";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const session = await requireSession();
  await assertAccess(session, { action: "case.read" });
  const claim = await getClaimCase(session, id);
  const draft = claim.appealDrafts[0];
  if (!draft) {
    return NextResponse.json({ error: "No appeal draft" }, { status: 404 });
  }

  const pdf = buildAppealPdf({
    payerName: claim.payerName,
    providerName: claim.providerName,
    claimAmount: claim.claimAmount,
    draftText: draft.draftText,
    completenessScore: draft.completenessScore,
    warnings: draft.warnings,
  });

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="appeal-${claim.id}.pdf"`,
    },
  });
}
