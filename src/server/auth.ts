import { auth, currentUser } from "@clerk/nextjs/server";
import { OrgRole } from "@/generated/prisma/client";
import { prisma } from "@/server/db";

export type AppSession = {
  userId: string;
  organizationId: string;
  role: OrgRole;
  email: string;
  name: string;
  clerkUserId: string | null;
  clerkOrgId: string | null;
  maxClaimAmount?: number | null;
  allowedPayers?: string[];
  hipaaMode?: boolean;
  ssoEnabled?: boolean;
};

const DEV_ORG_SLUG = "payerproof-demo-org";
const DEV_USER_EMAIL = "admin@payerproof.local";

function isDevAuth(): boolean {
  return (
    process.env.AUTH_MODE === "dev" ||
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.includes("pk_test_placeholder")
  );
}

export async function ensureDevTenant(): Promise<AppSession> {
  let org = await prisma.organization.findUnique({
    where: { slug: DEV_ORG_SLUG },
  });
  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: "PayerProof Demo Health System",
        slug: DEV_ORG_SLUG,
      },
    });
  }

  let user = await prisma.user.findUnique({
    where: { email: DEV_USER_EMAIL },
  });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email: DEV_USER_EMAIL,
        name: "Dev Admin",
      },
    });
  }

  let membership = await prisma.membership.findUnique({
    where: {
      organizationId_userId: {
        organizationId: org.id,
        userId: user.id,
      },
    },
  });
  if (!membership) {
    membership = await prisma.membership.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        role: OrgRole.admin,
      },
    });
  }

  return {
    userId: user.id,
    organizationId: org.id,
    role: membership.role,
    email: user.email,
    name: user.name,
    clerkUserId: null,
    clerkOrgId: null,
    maxClaimAmount: membership.maxClaimAmount,
    allowedPayers: membership.allowedPayers,
    hipaaMode: org.hipaaMode,
    ssoEnabled: org.ssoEnabled,
  };
}

function mapClerkRole(role: string | null | undefined): OrgRole {
  switch (role) {
    case "org:admin":
    case "admin":
      return OrgRole.admin;
    case "org:rcm_manager":
    case "rcm_manager":
      return OrgRole.rcm_manager;
    case "org:patient_advocate":
    case "patient_advocate":
      return OrgRole.patient_advocate;
    case "org:ai_ops":
    case "ai_ops":
      return OrgRole.ai_ops;
    default:
      return OrgRole.billing_specialist;
  }
}

export async function requireSession(): Promise<AppSession> {
  if (isDevAuth()) {
    return ensureDevTenant();
  }

  const session = await auth();
  if (!session.userId) {
    throw new Error("UNAUTHORIZED");
  }

  const clerkUser = await currentUser();
  const email =
    clerkUser?.emailAddresses?.[0]?.emailAddress ??
    `${session.userId}@users.clerk`;
  const name =
    [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ") ||
    email;

  let user = await prisma.user.findUnique({
    where: { clerkUserId: session.userId },
  });
  if (!user) {
    user = await prisma.user.upsert({
      where: { email },
      create: {
        clerkUserId: session.userId,
        email,
        name,
      },
      update: {
        clerkUserId: session.userId,
        name,
      },
    });
  }

  const clerkOrgId = session.orgId;
  if (!clerkOrgId) {
    throw new Error("ORG_REQUIRED");
  }

  let org = await prisma.organization.findUnique({
    where: { clerkOrgId },
  });
  if (!org) {
    org = await prisma.organization.create({
      data: {
        clerkOrgId,
        name: session.orgSlug ?? "Organization",
        slug: session.orgSlug ?? clerkOrgId,
      },
    });
  }

  const role = mapClerkRole(session.orgRole);
  const membership = await prisma.membership.upsert({
    where: {
      organizationId_userId: {
        organizationId: org.id,
        userId: user.id,
      },
    },
    create: {
      organizationId: org.id,
      userId: user.id,
      role,
    },
    update: { role },
  });

  return {
    userId: user.id,
    organizationId: org.id,
    role: membership.role,
    email: user.email,
    name: user.name,
    clerkUserId: session.userId,
    clerkOrgId,
    maxClaimAmount: membership.maxClaimAmount,
    allowedPayers: membership.allowedPayers,
    hipaaMode: org.hipaaMode,
    ssoEnabled: org.ssoEnabled,
  };
}

export function assertOrgAccess(
  session: AppSession,
  organizationId: string
): void {
  if (session.organizationId !== organizationId) {
    throw new Error("FORBIDDEN_CROSS_ORG");
  }
}

export { canManagePolicies, canReviewCases } from "@/server/rbac";
