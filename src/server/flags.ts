import { prisma } from "@/server/db";

export async function isFeatureEnabled(
  organizationId: string,
  key: string,
  defaultEnabled = false
): Promise<boolean> {
  const flag = await prisma.featureFlag.findUnique({
    where: {
      organizationId_key: { organizationId, key },
    },
  });
  return flag?.enabled ?? defaultEnabled;
}

export async function ensureDefaultFlags(organizationId: string) {
  const defaults: { key: string; enabled: boolean }[] = [
    { key: "llm_enhancement", enabled: true },
    { key: "openai_embeddings", enabled: false },
    { key: "fhir_sync", enabled: false },
    { key: "clearinghouse", enabled: false },
    { key: "prior_auth_module", enabled: true },
    { key: "fairness_dashboard", enabled: true },
    { key: "roi_tracking", enabled: true },
    { key: "async_analysis", enabled: true },
  ];
  for (const d of defaults) {
    await prisma.featureFlag.upsert({
      where: { organizationId_key: { organizationId, key: d.key } },
      create: { organizationId, key: d.key, enabled: d.enabled },
      update: {},
    });
  }
}
