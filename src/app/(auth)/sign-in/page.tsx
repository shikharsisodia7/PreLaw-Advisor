import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/session";
import { safeRedirectPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  if (await getSessionUser()) redirect(safeRedirectPath(next));
  return (
    <>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="text-fg-muted mt-1 mb-6 text-sm">Welcome back to your application workspace.</p>
      <SignInForm next={next} />
    </>
  );
}
