import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/cases", label: "Cases" },
  { href: "/cases/new", label: "New Case" },
  { href: "/review", label: "Review Queue" },
  { href: "/prior-auth", label: "Prior Auth" },
  { href: "/analytics", label: "Analytics" },
  { href: "/admin", label: "Admin" },
];

export function AppShell({
  children,
  title,
}: {
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#e8f1ee_0%,_#f7f5f0_45%,_#eef2f6_100%)]">
      <header className="border-b border-emerald-950/10 bg-[#0f2b24]/95 text-[#e8f1ee] backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-8">
            <Link href="/dashboard" className="tracking-tight">
              <span className="font-[family-name:var(--font-display)] text-xl font-semibold">
                PayerProof AI
              </span>
            </Link>
            <nav className="hidden items-center gap-1 md:flex">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="rounded-md px-3 py-1.5 text-sm text-[#e8f1ee]/80 transition hover:bg-white/10 hover:text-white"
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-[#e8f1ee]/60 sm:inline">
              Synthetic data mode · Human review required
            </span>
            <Link
              href="/"
              className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
            >
              Home
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">
        {title ? (
          <h1 className="mb-6 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-[#0f2b24]">
            {title}
          </h1>
        ) : null}
        {children}
      </main>
    </div>
  );
}
