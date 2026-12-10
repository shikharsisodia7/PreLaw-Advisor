import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ token?: string; error?: string }>;
}>) {
  const { token, error } = await searchParams;
  const valid = token && !error && /^[A-Za-z0-9_-]{8,200}$/.test(token) ? token : null;
  return (
    <>
      <h1 className="text-[1.625rem] leading-tight font-bold">Choose a new password</h1>
      <p className="text-fg-muted mt-1.5 mb-6 text-[0.9375rem]">
        Signing in again will be required on your other devices.
      </p>
      <ResetPasswordForm token={valid} />
    </>
  );
}
