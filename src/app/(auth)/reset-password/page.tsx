import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  const valid = token && !error && /^[A-Za-z0-9_-]{8,200}$/.test(token) ? token : null;
  return (
    <>
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <p className="text-fg-muted mt-1 mb-6 text-sm">
        Signing in again will be required on your other devices.
      </p>
      <ResetPasswordForm token={valid} />
    </>
  );
}
