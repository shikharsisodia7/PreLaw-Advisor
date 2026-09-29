import type { Metadata } from "next";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <article className="info-article">
      <h1>About PreLaw Advisor</h1>
      <p>
        PreLaw Advisor helps prospective law students research schools with official data and manage
        every part of their applications in one private workspace, from the first search to the
        final deposit.
      </p>
      <h2>Independence</h2>
      <p>
        PreLaw Advisor is an independent educational planning tool and is not affiliated with,
        endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC, or
        any law school. School and organization names are used only to identify the source of
        factual information.
      </p>
      <h2>Not legal advice</h2>
      <p>
        Everything here is educational and for planning. It is not legal advice, it does not predict
        admission, and it does not guarantee any outcome. Always confirm requirements and deadlines
        on each school&rsquo;s official website and in your LSAC account. PreLaw Advisor never
        submits anything to a law school on your behalf.
      </p>
    </article>
  );
}
