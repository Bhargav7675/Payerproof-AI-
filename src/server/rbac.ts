import { OrgRole } from "@/generated/prisma/client";
import type { AppSession } from "@/server/auth";
import { writeAuditEvent } from "@/server/audit";

export type AccessRequest = {
  action:
    | "case.read"
    | "case.write"
    | "case.analyze"
    | "case.review"
    | "policy.manage"
    | "admin.manage"
    | "audit.export"
    | "integration.manage"
    | "break_glass";
  claimAmount?: number;
  payerName?: string;
};

const ROLE_ACTIONS: Record<OrgRole, AccessRequest["action"][]> = {
  billing_specialist: [
    "case.read",
    "case.write",
    "case.analyze",
    "case.review",
  ],
  rcm_manager: [
    "case.read",
    "case.write",
    "case.analyze",
    "case.review",
    "audit.export",
  ],
  patient_advocate: ["case.read"],
  admin: [
    "case.read",
    "case.write",
    "case.analyze",
    "case.review",
    "policy.manage",
    "admin.manage",
    "audit.export",
    "integration.manage",
  ],
  ai_ops: [
    "case.read",
    "case.analyze",
    "policy.manage",
    "audit.export",
    "integration.manage",
  ],
  break_glass: [
    "case.read",
    "case.write",
    "case.analyze",
    "case.review",
    "policy.manage",
    "admin.manage",
    "audit.export",
    "integration.manage",
    "break_glass",
  ],
};

export async function assertAccess(
  session: AppSession,
  req: AccessRequest
): Promise<void> {
  const allowed = ROLE_ACTIONS[session.role] ?? [];
  if (!allowed.includes(req.action)) {
    await writeAuditEvent({
      organizationId: session.organizationId,
      userId: session.userId,
      action: "access.forbidden",
      details: { req, role: session.role },
    });
    throw new Error("FORBIDDEN");
  }

  // ABAC: claim amount ceiling if membership carries one (passed via session extensions later)
  if (
    req.claimAmount != null &&
    session.maxClaimAmount != null &&
    req.claimAmount > session.maxClaimAmount &&
    session.role !== OrgRole.admin &&
    session.role !== OrgRole.break_glass
  ) {
    await writeAuditEvent({
      organizationId: session.organizationId,
      userId: session.userId,
      action: "access.forbidden_amount",
      details: { claimAmount: req.claimAmount, max: session.maxClaimAmount },
    });
    throw new Error("FORBIDDEN_AMOUNT");
  }

  if (
    req.payerName &&
    session.allowedPayers &&
    session.allowedPayers.length > 0 &&
    !session.allowedPayers.includes(req.payerName) &&
    session.role !== OrgRole.admin
  ) {
    throw new Error("FORBIDDEN_PAYER");
  }
}

export function canManagePolicies(role: OrgRole): boolean {
  return ROLE_ACTIONS[role].includes("policy.manage");
}

export function canReviewCases(role: OrgRole): boolean {
  return ROLE_ACTIONS[role].includes("case.review");
}
