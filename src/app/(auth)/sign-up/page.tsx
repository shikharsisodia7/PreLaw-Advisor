import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthTabs, SignUpForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/session";
import { pilotMode } from "@/lib/pilot";

export const metadata: Metadata = { title: "Create account" };

export default async function SignUpPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ next?: string }>;
}>) {
  const { next } = await searchParams;
  if (await getSessionUser()) redirect("/dashboard");
  return (
    <>
      <AuthTabs current="sign-up" next={next} />
      <h1 className="text-[1.625rem] leading-tight font-bold">Create your free account</h1>
      <p className="text-fg-muted mt-1.5 mb-6 text-[0.9375rem]">
        Your profile, applications, essays and documents are private to you.
      </p>
      {pilotMode() ? (
        <p className="border-info/40 bg-info-soft mb-6 rounded-md border px-4 py-3 text-sm">
          PreLaw Advisor is in a small pilot. Accounts can be created only with an invited email
          address. Every school page, search and comparison works without an account.
        </p>
      ) : null}
      <SignUpForm next={next} />
    </>
  );
}
