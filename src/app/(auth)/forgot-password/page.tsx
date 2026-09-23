import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      <p className="mt-1 mb-6 text-sm text-fg-muted">Enter your account email and we&rsquo;ll send a reset link.</p>
      <ForgotPasswordForm />
    </>
  );
}
