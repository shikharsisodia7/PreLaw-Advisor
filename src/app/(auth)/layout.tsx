import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";

/**
 * Sign-in, account creation and password pages: one white card centered over the red field,
 * which gives way to the light gray band, in the manner of an application portal's login.
 */
export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="bg-band relative isolate">
      <div aria-hidden className="field-hero absolute inset-x-0 top-0 -z-10 h-64 sm:h-72" />
      <div className="page-x pt-8 pb-16 sm:pt-12 sm:pb-20">
        <div className="mx-auto w-full max-w-[30rem]">
          <Link
            href="/"
            className="text-on-field mx-auto flex w-fit items-center gap-3 rounded-md"
            aria-label="PreLaw Advisor home"
          >
            <LogoMark size={44} title="" />
            <span className="text-lg font-bold">PreLaw Advisor</span>
          </Link>
          <p className="text-on-field mt-2 text-center text-[0.9375rem] opacity-95">
            Your law school research and application workspace
          </p>
          <div className="bg-surface border-border shadow-card mt-6 rounded-lg border p-6 sm:p-8">
            {children}
          </div>
          <ul className="text-fg-muted mt-8 grid gap-2 text-center text-sm">
            <li>Every figure names its source and year.</li>
            <li>Your workspace is visible only to you.</li>
            <li>No rankings and no admission odds.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
