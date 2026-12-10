import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-[1.625rem] leading-tight font-bold">Reset your password</h1>
      <p className="text-fg-muted mt-1.5 mb-6 text-[0.9375rem]">
        Enter your account email and we&rsquo;ll send a reset link.
      </p>
      <ForgotPasswordForm />
    </>
  );
}
