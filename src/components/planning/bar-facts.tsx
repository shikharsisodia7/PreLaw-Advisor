import { formatDateOnly } from "@/lib/deadlines";
import { BAR_RETRIEVED_ON, NCBE_URLS } from "@/lib/bar/catalog";

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

function Src({ href, children = "NCBE" }: Readonly<{ href: string; children?: React.ReactNode }>) {
  return (
    <a href={href} className="link whitespace-nowrap" {...ext}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** MPRE facts, each read on an NCBE page (see src/lib/bar/catalog.ts for retrieval date). */
export function MpreFacts() {
  return (
    <div className="space-y-4 text-[0.9375rem]">
      <ul className="list-disc space-y-2 pl-5">
        <li>
          The Multistate Professional Responsibility Examination (MPRE) is a two-hour, 60-question
          multiple-choice exam developed by NCBE and given three times a year.{" "}
          <Src href={NCBE_URLS.mpreAbout} />
        </li>
        <li>
          Of the 60 questions, 50 are scored and 10 are unscored pretest questions. Points are not
          subtracted for incorrect answers. It is taken on computers at Pearson testing centers.{" "}
          <Src href={NCBE_URLS.mprePreparing} />
        </li>
        <li>
          Scores are reported on a scale from 50 (low) to 150 (high).{" "}
          <Src href={NCBE_URLS.mpreScores} />
        </li>
        <li>
          Passing scores are set by each jurisdiction. NCBE says the MPRE is required for admission
          in all but two U.S. jurisdictions (Wisconsin and Puerto Rico), and that Connecticut and
          New Jersey accept a law school professional responsibility course in place of a passing
          MPRE score. <Src href={NCBE_URLS.mpreAbout} />
        </li>
        <li>
          NCBE lists the test fee for all 2026 and 2027 administrations as $185. Registration has
          several steps (NCBE registration, scheduling with Pearson and payment) that must all be
          done by 11:59 p.m. central time on the registration deadline.{" "}
          <Src href={NCBE_URLS.mpreRegistering} />
        </li>
      </ul>
      <div>
        <h3 className="font-semibold">Upcoming test dates listed by NCBE</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>March 23–24, 2027 (registration deadline January 21, 2027)</li>
          <li>August 18–19, 2027 (registration deadline June 17, 2027)</li>
          <li>November 4–5, 2027 (registration deadline September 21, 2027)</li>
        </ul>
        <p className="t-meta mt-1">
          NCBE noted that registration for the August and November 2027 tests was not yet open.
          Dates read on {formatDateOnly(BAR_RETRIEVED_ON)}; confirm on{" "}
          <Src href={NCBE_URLS.mpreRegistering}>NCBE&rsquo;s registration page</Src>.
        </p>
      </div>
    </div>
  );
}

export function NextgenFacts() {
  return (
    <div className="space-y-4 text-[0.9375rem]">
      <ul className="list-disc space-y-2 pl-5">
        <li>
          NCBE&rsquo;s NextGen bar exam (NextGen UBE) was first given in July 2026. NCBE says that
          between July 2026 and July 2028 most jurisdictions will move to it, and each jurisdiction
          decides when. <Src href={NCBE_URLS.nextgen} />
        </li>
        <li>
          First administrations listed by NCBE: July 2026 (Connecticut, Guam, Idaho, Maryland,
          Missouri, Northern Mariana Islands, Oregon, Palau, Virgin Islands, Washington); July 2027
          (Arizona, Iowa, Kentucky, Minnesota, Nebraska, New Mexico, North Dakota, Oklahoma, South
          Dakota, Tennessee, Vermont, Wyoming); February 2028 (Delaware, District of Columbia,
          Illinois, Montana); and July 2028 for most others. NCBE lists Mississippi as TBA and shows
          Arkansas, Louisiana, Nevada and Puerto Rico as not adopting it.{" "}
          <Src href={NCBE_URLS.nextgenDecisions} />
        </li>
        <li>
          NCBE describes the exam as one and a half days (two three-hour sessions on day one and one
          on day two), taken on examinees&rsquo; own laptops at in-person, proctored locations.
          Scores are reported on a 500–750 scale, and each jurisdiction sets its own passing score.{" "}
          <Src href={NCBE_URLS.nextgenAbout} />
        </li>
        <li>
          Upcoming NextGen test dates listed by NCBE: February 23–24, 2027; July 27–28, 2027;
          February 22–23, 2028. <Src href={NCBE_URLS.nextgen} />
        </li>
      </ul>
      <p className="t-meta">
        Which exam you sit depends on the jurisdiction and the date. Check with the admitting
        authority before you plan.
      </p>
    </div>
  );
}
