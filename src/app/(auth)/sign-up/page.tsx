import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/session";
import { pilotMode } from "@/lib/pilot";

export const metadata: Metadata = { title: "Create account" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  if (await getSessionUser()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-2xl font-semibold">Create your free account</h1>
      <p className="text-fg-muted mt-1 mb-6 text-sm">
        Your profile, applications, essays and documents are private to you.
      </p>
      {pilotMode() ? (
        <p className="border-border bg-surface-muted mb-6 rounded-md border px-3 py-2 text-sm">
          PreLaw Advisor is in a small pilot. Accounts can be created only with an invited email
          address. Every school page, search and comparison works without an account.
        </p>
      ) : null}
      <SignUpForm next={next} />
    </>
  );
}
