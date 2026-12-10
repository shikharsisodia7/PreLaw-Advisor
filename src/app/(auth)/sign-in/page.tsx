import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthTabs, SignInForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/session";
import { safeRedirectPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ next?: string }>;
}>) {
  const { next } = await searchParams;
  if (await getSessionUser()) redirect(safeRedirectPath(next));
  return (
    <>
      <AuthTabs current="sign-in" next={next} />
      <h1 className="text-[1.625rem] leading-tight font-bold">Sign in</h1>
      <p className="text-fg-muted mt-1.5 mb-6 text-[0.9375rem]">
        Welcome back to your application workspace.
      </p>
      <SignInForm next={next} />
    </>
  );
}
