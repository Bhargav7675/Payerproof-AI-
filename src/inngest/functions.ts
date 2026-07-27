import { inngest } from "@/inngest/client";

export { inngest };

export const analyzeClaimJob = inngest.createFunction(
  {
    id: "analyze-claim-case",
    triggers: [{ event: "claim/analyze" }],
  },
  async ({ event, step }) => {
    const { claimCaseId, userId } = event.data as {
      claimCaseId: string;
      userId?: string;
    };

    await step.run("run-pipeline", async () => {
      const { runClaimPipeline } = await import("@/agents/orchestrator");
      await runClaimPipeline(claimCaseId, userId);
      return { ok: true, claimCaseId };
    });

    return { completed: true, claimCaseId };
  }
);

export const retentionSweepJob = inngest.createFunction(
  {
    id: "retention-sweep",
    triggers: [{ cron: "0 3 * * *" }],
  },
  async ({ step }) => {
    return step.run("soft-delete-expired", async () => {
      const { runRetentionSweep } = await import("@/server/retention");
      return runRetentionSweep();
    });
  }
);

export const functions = [analyzeClaimJob, retentionSweepJob];
