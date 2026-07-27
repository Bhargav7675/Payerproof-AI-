import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0f2b24] text-[#e8f1ee]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(61,140,110,0.35),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(196,155,84,0.2),transparent_35%),linear-gradient(180deg,#0f2b24_0%,#163a31_55%,#0c1f1a_100%)]" />
      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center justify-between">
          <div className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight">
            PayerProof AI
          </div>
          <Link
            href="/dashboard"
            className={cn(buttonVariants({ variant: "secondary" }))}
          >
            Open workspace
          </Link>
        </header>

        <section className="flex flex-1 flex-col justify-center gap-8 py-16 md:max-w-3xl">
          <p className="text-sm uppercase tracking-[0.2em] text-[#9fc0b4]">
            Healthcare revenue cycle intelligence
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-5xl leading-[1.05] font-semibold md:text-6xl">
            Evidence-backed claim risk, necessity checks, and appeal readiness.
          </h1>
          <p className="max-w-xl text-lg text-[#c5d9d1]">
            Connect clinical documentation, billing codes, and payer policy into
            one auditable workflow. No evidence, no claim. Weak evidence, flag
            for review.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/cases/new"
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-[#c49b54] text-[#0f2b24] hover:bg-[#d4b06e]"
              )}
            >
              Create claim case
            </Link>
            <Link
              href="/dashboard"
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "border-[#e8f1ee]/30 bg-transparent text-[#e8f1ee] hover:bg-white/10"
              )}
            >
              View dashboard
            </Link>
          </div>
        </section>

        <section className="grid gap-4 border-t border-white/10 py-10 md:grid-cols-3">
          {[
            {
              title: "Denial risk early",
              body: "Score claim readiness before submission or after denial with missing-doc checklists.",
            },
            {
              title: "Policy-grounded RAG",
              body: "Retrieve payer criteria with citations, page/section metadata, and relevance scores.",
            },
            {
              title: "Human-in-the-loop",
              body: "Verifier reliability scores route high-risk outputs into an auditable review queue.",
            },
          ].map((item) => (
            <div key={item.title} className="rounded-xl border border-white/10 bg-white/5 p-5">
              <h2 className="mb-2 font-[family-name:var(--font-display)] text-xl">
                {item.title}
              </h2>
              <p className="text-sm text-[#c5d9d1]">{item.body}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
