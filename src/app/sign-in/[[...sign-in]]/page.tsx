import Link from "next/link";

function isDevAuth() {
  return (
    process.env.AUTH_MODE === "dev" ||
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.includes("pk_test_placeholder")
  );
}

export default async function SignInPage() {
  if (isDevAuth()) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0f2b24] text-[#e8f1ee]">
        <h1 className="text-2xl font-semibold">Dev auth mode</h1>
        <p className="text-sm text-[#c5d9d1]">
          Clerk is disabled. Continue to the workspace.
        </p>
        <Link className="underline" href="/dashboard">
          Open dashboard
        </Link>
      </div>
    );
  }

  const { SignIn } = await import("@clerk/nextjs");
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0f2b24]">
      <SignIn />
    </div>
  );
}
