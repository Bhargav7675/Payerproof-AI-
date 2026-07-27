import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { assertAccess } from "@/server/rbac";
import { exportAuditTrail } from "@/server/audit";

export async function GET() {
  const session = await requireSession();
  await assertAccess(session, { action: "audit.export" });
  const trail = await exportAuditTrail(session.organizationId);
  return NextResponse.json(trail);
}
