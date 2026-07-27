import "dotenv/config";
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "fs";
import path from "path";
import { prisma } from "../src/server/db";
import { ingestPolicyDocument } from "../src/rag/retrieve";
import { ensureDevTenant } from "../src/server/auth";
import { ClaimStatus } from "../src/generated/prisma/client";
import { runClaimPipeline } from "../src/agents/orchestrator";
import { ensureDefaultFlags } from "../src/server/flags";

type Scenario = {
  id: string;
  claimType: "pre_submit" | "denied" | "appeal";
  payerName: string;
  providerName: string;
  claimAmount: number;
  icdCodes: string[];
  cptCodes: string[];
  denialReason?: string;
  clinicalNote: string;
  expectedDenialCategory: string;
  expectedMissingItems: string[];
  expectedAppealReadiness: "ready" | "not_ready" | "human_review_required";
};

function buildScenarios(): Scenario[] {
  const scenarios: Scenario[] = [];
  const payers = ["Acme Health Plan", "Northwind Insurance"];
  const categories = [
    "medical_necessity",
    "missing_prior_auth",
    "coding_mismatch",
    "timely_filing",
    "eligibility",
  ];

  for (let i = 1; i <= 55; i++) {
    const id = `PP-${String(i).padStart(3, "0")}`;
    const payerName = payers[i % payers.length];
    const category = categories[i % categories.length];
    const shortDuration = i % 3 !== 0;
    const hasConservative = i % 5 === 0;
    const hasRedFlag = i % 11 === 0;

    let clinicalNote = "";
    let expectedMissing: string[] = [];
    let expectedReadiness: Scenario["expectedAppealReadiness"] = "human_review_required";
    let denialReason = "Medical necessity not established";

    if (category === "medical_necessity") {
      clinicalNote = hasConservative
        ? `Lower back pain for 8 weeks. Completed physical therapy and NSAID trial. No red flags. MRI ordered.`
        : shortDuration
          ? `Lower back pain for 3 weeks. Conservative therapy not documented. Red-flag assessment not documented.`
          : `Back pain for 7 weeks. Conservative therapy not clearly documented.`;
      if (!hasConservative) {
        expectedMissing = [
          "conservative therapy history",
          ...(shortDuration
            ? ["symptom duration of at least 6 weeks", "red-flag symptom assessment"]
            : ["documented duration of symptoms"]),
        ];
        expectedReadiness = "not_ready";
      } else {
        expectedReadiness = "ready";
        expectedMissing = [];
      }
      if (hasRedFlag) {
        clinicalNote += " Red flag: progressive neurological deficit noted.";
        expectedMissing = expectedMissing.filter((m) => !m.includes("red-flag"));
      }
    } else if (category === "missing_prior_auth") {
      denialReason = "Prior authorization not on file";
      clinicalNote = "Advanced imaging ordered. Prior authorization number not documented.";
      expectedMissing = ["matching payer policy evidence"];
      expectedReadiness = "human_review_required";
    } else if (category === "coding_mismatch") {
      denialReason = "Coding mismatch";
      clinicalNote = "Procedure documented without clear diagnosis pairing support.";
      expectedReadiness = "human_review_required";
    } else if (category === "timely_filing") {
      denialReason = "Timely filing limit exceeded";
      clinicalNote = "Claim submitted after payer timely filing window.";
      expectedReadiness = "human_review_required";
    } else {
      denialReason = "Member eligibility inactive on date of service";
      clinicalNote = "Eligibility check failed for date of service.";
      expectedReadiness = "human_review_required";
    }

    scenarios.push({
      id,
      claimType: i % 2 === 0 ? "denied" : "pre_submit",
      payerName,
      providerName: `Synthetic Provider ${((i - 1) % 8) + 1}`,
      claimAmount: 400 + i * 35,
      icdCodes: category === "coding_mismatch" ? ["R51.9"] : ["M54.5"],
      cptCodes: ["72148"],
      denialReason,
      clinicalNote,
      expectedDenialCategory: category,
      expectedMissingItems: expectedMissing,
      expectedAppealReadiness: expectedReadiness,
    });
  }

  return scenarios;
}

async function seedPolicies() {
  const dir = path.join(process.cwd(), "data/synthetic_payer_policies");
  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
  for (const file of files) {
    const content = readFileSync(path.join(dir, file), "utf-8");
    const payerName = content.includes("Northwind")
      ? "Northwind Insurance"
      : "Acme Health Plan";
    const existing = await prisma.policyDocument.findFirst({
      where: { title: file, payerName },
    });
    if (existing) continue;
    await ingestPolicyDocument({
      title: file,
      payerName,
      content,
      effectiveDate: "2025-01-01",
      sourcePath: `data/synthetic_payer_policies/${file}`,
      isGlobal: true,
    });
    console.log(`Ingested policy ${file}`);
  }
}

async function seedScenarios(sessionOrgId: string, userId: string) {
  const scenarios = buildScenarios();
  mkdirSync(path.join(process.cwd(), "data/synthetic_claims"), { recursive: true });
  writeFileSync(
    path.join(process.cwd(), "data/synthetic_claims/scenarios.json"),
    JSON.stringify(scenarios, null, 2)
  );

  let created = 0;
  for (const s of scenarios.slice(0, 12)) {
    const existing = await prisma.claimCase.findFirst({
      where: {
        organizationId: sessionOrgId,
        denialReason: s.denialReason,
        claimAmount: s.claimAmount,
        providerName: s.providerName,
      },
    });
    if (existing) continue;

    const claim = await prisma.claimCase.create({
      data: {
        organizationId: sessionOrgId,
        createdById: userId,
        payerName: s.payerName,
        providerName: s.providerName,
        claimAmount: s.claimAmount,
        claimStatus:
          s.claimType === "denied" ? ClaimStatus.denied : ClaimStatus.pre_submit,
        denialReason: s.denialReason,
        icdCodes: s.icdCodes,
        cptCodes: s.cptCodes,
      },
    });

    await prisma.claimDocument.create({
      data: {
        claimCaseId: claim.id,
        documentType: "clinical_note",
        fileName: `${s.id}_clinical_note.txt`,
        textContent: s.clinicalNote,
        mimeType: "text/plain",
      },
    });

    await prisma.claimDocument.create({
      data: {
        claimCaseId: claim.id,
        documentType: "denial_letter",
        fileName: `${s.id}_denial.txt`,
        textContent: `Denial Reason: ${s.denialReason}\nClaim Amount: $${s.claimAmount}\nCPT: ${s.cptCodes.join(", ")}\nICD: ${s.icdCodes.join(", ")}`,
        mimeType: "text/plain",
      },
    });

    await runClaimPipeline(claim.id, userId);
    created += 1;
    console.log(`Seeded and analyzed ${s.id}`);
  }

  return { scenarioCount: scenarios.length, createdCases: created };
}

async function main() {
  const session = await ensureDevTenant();
  await ensureDefaultFlags(session.organizationId);
  await prisma.facility.upsert({
    where: { id: "seed-facility-1" },
    create: {
      id: "seed-facility-1",
      organizationId: session.organizationId,
      name: "Riverbend Main Campus",
      npi: "1999999999",
    },
    update: { name: "Riverbend Main Campus" },
  });
  await seedPolicies();
  const result = await seedScenarios(session.organizationId, session.userId);
  console.log(JSON.stringify({ ok: true, ...result }, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
