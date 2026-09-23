import type { Metadata } from "next";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">About PreLaw Advisor</h1>
      <p>
        PreLaw Advisor helps prospective law students research schools with official data and manage
        every part of their applications in one private workspace, from the first search to the
        final deposit.
      </p>
      <h2 className="text-2xl font-semibold">Independence</h2>
      <p>
        PreLaw Advisor is an independent educational planning tool and is not affiliated with,
        endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC, or
        any law school. School and organization names are used only to identify the source of
        factual information.
      </p>
      <h2 className="text-2xl font-semibold">Not legal advice</h2>
      <p>
        Everything here is educational and for planning. It is not legal advice, it does not predict
        admission, and it does not guarantee any outcome. Always confirm requirements and deadlines
        on each school&rsquo;s official website and in your LSAC account. PreLaw Advisor never
        submits anything to a law school on your behalf.
      </p>
    </article>
  );
}
