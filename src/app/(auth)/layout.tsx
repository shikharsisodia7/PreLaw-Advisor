import { LogoMark } from "@/components/brand/logo";

/** Sign-in and sign-up: a welcome panel beside a lavender form pane. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-[36rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
      <section
        aria-labelledby="auth-welcome"
        className="field-hero hidden flex-col justify-end px-10 py-14 lg:flex xl:px-16"
      >
        <h2 id="auth-welcome" className="t-h1 max-w-xl">
          Law school, one clear step at a time.
        </h2>
        <p className="t-lead mt-5 max-w-xl text-white/95">
          Research every ABA-approved J.D. program from official records, then keep your schools,
          essays, recommenders and deadlines in one private workspace.
        </p>
        <ul className="mt-6 max-w-xl space-y-2 text-lg text-white/95">
          <li>Every figure names its source and year.</li>
          <li>Your workspace is visible only to you.</li>
          <li>No rankings and no admission odds.</li>
        </ul>
      </section>
      <div className="bg-band">
        <div className="mx-auto flex max-w-md flex-col px-5 py-12 sm:py-16">
          <div className="mb-8">
            <LogoMark size={72} title="PreLaw Advisor" />
          </div>
          <div className="bg-surface rounded-2xl p-6 shadow-[0_2px_8px_rgb(22_30_60/0.08)] sm:p-8">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
