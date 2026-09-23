import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/session";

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
      <SignUpForm next={next} />
    </>
  );
}
