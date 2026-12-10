import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ email?: string }>;
}>) {
  const { email } = await searchParams;
  return (
    <>
      <h1 className="text-[1.625rem] leading-tight font-bold">Check your email</h1>
      <p className="text-fg-muted mt-2 text-[0.9375rem]">
        We sent a confirmation link
        {email ? (
          <>
            {" "}
            to <strong className="text-fg">{email.slice(0, 200)}</strong>
          </>
        ) : null}
        . Open it to finish creating your account. The link expires in 24 hours.
      </p>
      <p className="mt-6 text-sm">
        <Link href="/sign-in" className="link">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
