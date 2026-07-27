"use server";

import { revalidatePath } from "next/cache";
import { ClaimStatus, ReviewStatus } from "@/generated/prisma/client";
import { requireSession } from "@/server/auth";
import {
  analyzeClaimCase,
  createClaimCase,
  updateReviewDecision,
  uploadClaimDocument,
} from "@/server/cases";
import { ingestPolicyDocument } from "@/rag/retrieve";
import { canManagePolicies } from "@/server/auth";
import { writeAuditEvent } from "@/server/audit";
import { Prisma } from "@/generated/prisma/client";

export async function createClaimAction(formData: FormData) {
  const session = await requireSession();
  const payerName = String(formData.get("payerName") ?? "").trim();
  const providerName = String(formData.get("providerName") ?? "").trim();
  const claimAmount = Number(formData.get("claimAmount") ?? 0);
  const denialReason = String(formData.get("denialReason") ?? "").trim() || undefined;
  const claimStatus = (String(formData.get("claimStatus") ?? "pre_submit") ||
    "pre_submit") as ClaimStatus;
  const icdCodes = String(formData.get("icdCodes") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const cptCodes = String(formData.get("cptCodes") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!payerName || !providerName || !claimAmount) {
    throw new Error("Missing required claim fields");
  }

  const claim = await createClaimCase(session, {
    payerName,
    providerName,
    claimAmount,
    denialReason,
    claimStatus,
    icdCodes,
    cptCodes,
  });

  const notes = String(formData.get("notes") ?? "").trim();
  if (notes) {
    await uploadClaimDocument(session, claim.id, {
      name: "pasted-clinical-note.txt",
      type: "text/plain",
      buffer: Buffer.from(notes, "utf-8"),
    });
  }

  const file = formData.get("document");
  if (file && file instanceof File && file.size > 0) {
    const buffer = Buffer.from(await file.arrayBuffer());
    await uploadClaimDocument(session, claim.id, {
      name: file.name,
      type: file.type,
      buffer,
    });
  }

  revalidatePath("/dashboard");
  revalidatePath("/cases");
  return { id: claim.id };
}

export async function uploadDocumentAction(claimCaseId: string, formData: FormData) {
  const session = await requireSession();
  const file = formData.get("document");
  if (!file || !(file instanceof File)) {
    throw new Error("No file uploaded");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  await uploadClaimDocument(session, claimCaseId, {
    name: file.name,
    type: file.type,
    buffer,
  });
  revalidatePath(`/cases/${claimCaseId}`);
}

export async function runAnalysisAction(claimCaseId: string) {
  const session = await requireSession();
  await analyzeClaimCase(session, claimCaseId);
  revalidatePath(`/cases/${claimCaseId}`);
  revalidatePath("/dashboard");
  revalidatePath("/review");
}

export async function reviewDecisionAction(
  claimCaseId: string,
  decision: ReviewStatus,
  note?: string
) {
  const session = await requireSession();
  await updateReviewDecision(session, claimCaseId, decision, note);
  revalidatePath(`/cases/${claimCaseId}`);
  revalidatePath("/review");
  revalidatePath("/dashboard");
}

export async function ingestPolicyAction(formData: FormData) {
  const session = await requireSession();
  if (!canManagePolicies(session.role)) {
    throw new Error("FORBIDDEN");
  }
  const title = String(formData.get("title") ?? "").trim();
  const payerName = String(formData.get("payerName") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();
  const effectiveDate =
    String(formData.get("effectiveDate") ?? "").trim() || undefined;
  if (!title || !payerName || !content) {
    throw new Error("Missing policy fields");
  }

  await ingestPolicyDocument({
    organizationId: session.organizationId,
    title,
    payerName,
    content,
    effectiveDate,
    isGlobal: false,
  });

  await writeAuditEvent({
    organizationId: session.organizationId,
    userId: session.userId,
    action: "policy.ingested",
    details: { title, payerName } as Prisma.InputJsonValue,
  });

  revalidatePath("/admin");
}
