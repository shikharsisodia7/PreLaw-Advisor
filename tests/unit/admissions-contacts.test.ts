import { describe, expect, it } from "vitest";
import {
  aidEvidence,
  assessAdmissionsEmail,
  assessFinancialAidPage,
  emailEvidence,
  findEmails,
  normalizeEmail,
  pickAdmissionsEmail,
  scoreContactLinks,
  scoreFinancialAidLinks,
  validFinancialAidUrl,
  contactStillOnPage,
} from "@/ingest/admissions/contacts";

const SITE = "https://law.example-u.edu/";

describe("normalizeEmail", () => {
  it("accepts a bare address or a mailto value and lower-cases it", () => {
    expect(normalizeEmail("Admissions@Law.Example-U.edu")).toBe("admissions@law.example-u.edu");
    expect(normalizeEmail("mailto:lawadmit@example-u.edu?subject=Question")).toBe(
      "lawadmit@example-u.edu",
    );
    expect(normalizeEmail("mailto:jd%2Dadmissions@example-u.edu")).toBe(
      "jd-admissions@example-u.edu",
    );
    expect(normalizeEmail("admissions&#64;example-u.edu")).toBe("admissions@example-u.edu");
    expect(normalizeEmail("admissions@example-u.edu.")).toBe("admissions@example-u.edu");
  });

  it("rejects things that are not one address", () => {
    expect(normalizeEmail("")).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
    expect(normalizeEmail("admissions at example-u dot edu")).toBeNull();
    expect(normalizeEmail("a@b")).toBeNull();
    expect(normalizeEmail("two@example-u.edu, three@example-u.edu")).toBeNull();
    expect(normalizeEmail("logo@2x.png")).toBeNull();
    expect(normalizeEmail("you@example.com")).toBeNull();
    expect(normalizeEmail("javascript:alert(1)")).toBeNull();
  });
});

describe("findEmails", () => {
  it("reads mailto links with the words around them and addresses printed in text", () => {
    const html = `<html><head><script>var x = "tracking@vendor.com";</script></head><body>
      <p>Questions? Contact the Office of Admissions at
      <a href="mailto:Admissions@law.example-u.edu">email us</a>.</p>
      <footer>Registrar: registrar@example-u.edu</footer></body></html>`;
    const found = findEmails(html);
    const emails = found.map((f) => f.email).sort();
    expect(emails).toEqual(["admissions@law.example-u.edu", "registrar@example-u.edu"]);
    const adm = found.find((f) => f.email.startsWith("admissions"))!;
    expect(adm.via).toBe("mailto");
    expect(adm.linkText).toBe("email us");
    expect(adm.context).toMatch(/Office of Admissions/);
  });

  it("does not decode addresses the site hides from automated readers", () => {
    const html = `<a href="/cdn-cgi/l/email-protection#3b5a5f">[email&#160;protected]</a>
      <span class="__cf_email__" data-cfemail="3b5a5f56">[email protected]</span>`;
    expect(findEmails(html)).toEqual([]);
  });
});

describe("assessAdmissionsEmail: own domain, or stated as the admissions contact", () => {
  const ctx = (email: string, context: string) =>
    ({ email, context, linkText: null, via: "text" }) as const;

  it("accepts an admissions address on the school's own domain", () => {
    const v = assessAdmissionsEmail(
      ctx("admissions@law.example-u.edu", "Email admissions@law.example-u.edu"),
      SITE,
    );
    expect(v).toMatchObject({ ok: true, basis: "school_domain" });
  });

  it("accepts a sibling host on the same registrable domain when the page ties it to admissions", () => {
    const v = assessAdmissionsEmail(
      ctx("lawinfo@example-u.edu", "Office of Admissions · lawinfo@example-u.edu"),
      SITE,
    );
    expect(v).toMatchObject({ ok: true, basis: "school_domain" });
  });

  it("refuses an on-domain address the page does not tie to admissions", () => {
    const v = assessAdmissionsEmail(ctx("info@example-u.edu", "General inquiries"), SITE);
    expect(v).toMatchObject({ ok: false });
  });

  it("refuses an off-domain address unless the page states it as the admissions contact", () => {
    const vague = assessAdmissionsEmail(
      ctx("admissions@lawcollege.org", "Follow us admissions@lawcollege.org"),
      SITE,
    );
    expect(vague).toMatchObject({
      ok: false,
      reason: "not on the school's domain and not stated as the admissions contact",
    });
    const stated = assessAdmissionsEmail(
      ctx("jdadmit@lawcollege.org", "Contact the Office of Admissions at jdadmit@lawcollege.org"),
      SITE,
    );
    expect(stated).toMatchObject({ ok: true, basis: "stated_admissions_contact" });
  });

  it("refuses other offices and other programs' admissions", () => {
    expect(
      assessAdmissionsEmail(ctx("finaid@law.example-u.edu", "Office of Admissions"), SITE).ok,
    ).toBe(false);
    expect(
      assessAdmissionsEmail(ctx("llmadmissions@law.example-u.edu", "LL.M. admissions"), SITE).ok,
    ).toBe(false);
    expect(
      assessAdmissionsEmail(
        ctx("lawinfo@example-u.edu", "Questions about LL.M. programs: lawinfo@example-u.edu"),
        SITE,
      ).ok,
    ).toBe(false);
  });

  it("refuses a named person's address unless the page says it is the admissions contact", () => {
    expect(
      assessAdmissionsEmail(ctx("jane.doe@example-u.edu", "Jane Doe, Admissions Counselor"), SITE)
        .ok,
    ).toBe(false);
  });
});

describe("pickAdmissionsEmail", () => {
  it("prefers the office's own admissions address and ignores pages off the school's site", () => {
    const pages = [
      {
        url: "https://law.example-u.edu/admissions/",
        snapshotId: "snap-1",
        html: `<p>Admissions office: <a href="mailto:lawadmissions@example-u.edu">lawadmissions@example-u.edu</a></p>
               <p>Library: library@example-u.edu</p>`,
      },
      {
        url: "https://elsewhere.com/admissions",
        snapshotId: "snap-2",
        html: `<p>Admissions office: <a href="mailto:admissions@elsewhere.com">x</a></p>`,
      },
    ];
    const pick = pickAdmissionsEmail(pages, SITE)!;
    expect(pick.email).toBe("lawadmissions@example-u.edu");
    expect(pick.snapshotId).toBe("snap-1");
    expect(emailEvidence(pick)).toMatch(/school's own domain/);
    expect(pickAdmissionsEmail([pages[1]!], SITE)).toBeNull();
  });
});

describe("financial-aid page", () => {
  it("scores same-site financial-aid links and drops other programs and files", () => {
    const html = `
      <a href="/admissions/financial-aid/">Tuition &amp; Financial Aid</a>
      <a href="https://finaid.example-u.edu/undergraduate">Undergraduate financial aid</a>
      <a href="/llm/financial-aid">LL.M. financial aid</a>
      <a href="/files/aid.pdf">Financial aid guide</a>
      <a href="https://othersite.org/financial-aid">Financial aid</a>`;
    const links = scoreFinancialAidLinks(html, SITE);
    expect(links.map((l) => l.url)).toEqual([
      "https://law.example-u.edu/admissions/financial-aid/",
    ]);
  });

  it("validates the URL: http(s), on the school's site, not a document", () => {
    expect(validFinancialAidUrl("https://law.example-u.edu/aid#top", SITE)).toBe(
      "https://law.example-u.edu/aid",
    );
    expect(validFinancialAidUrl("https://finaid.example-u.edu/law", SITE)).toBe(
      "https://finaid.example-u.edu/law",
    );
    expect(validFinancialAidUrl("https://othersite.org/aid", SITE)).toBeNull();
    expect(validFinancialAidUrl("https://law.example-u.edu/aid.pdf", SITE)).toBeNull();
    expect(validFinancialAidUrl("ftp://law.example-u.edu/aid", SITE)).toBeNull();
    expect(validFinancialAidUrl("not a url", SITE)).toBeNull();
  });

  it("accepts a page whose title or heading names financial aid", () => {
    const v = assessFinancialAidPage(
      `<title>Financial Aid | Example Law</title><h1>Financing Your Legal Education</h1>`,
      "https://law.example-u.edu/financial-aid",
      SITE,
    );
    expect(v).toMatchObject({ ok: true, title: "Financial Aid | Example Law" });
    if (v.ok) expect(aidEvidence(v)).toMatch(/Page title “Financial Aid \| Example Law”/);
  });

  it("refuses pages that do not name financial aid, or are for another program", () => {
    expect(
      assessFinancialAidPage(
        `<title>Admissions | Example Law</title>`,
        "https://law.example-u.edu/financial-aid",
        SITE,
      ).ok,
    ).toBe(false);
    expect(
      assessFinancialAidPage(
        `<title>LL.M. Financial Aid</title>`,
        "https://law.example-u.edu/llm-aid",
        SITE,
      ).ok,
    ).toBe(false);
    expect(
      assessFinancialAidPage(
        `<title>Financial Aid</title>`,
        "https://othersite.org/financial-aid",
        SITE,
      ).ok,
    ).toBe(false);
  });
});

describe("scoreContactLinks", () => {
  it("follows only admissions contact pages on the school's site", () => {
    const html = `<a href="/admissions/contact-us">Contact Admissions</a>
      <a href="/career/contact">Contact career services</a>
      <a href="https://othersite.org/contact-admissions">Contact admissions</a>`;
    expect(scoreContactLinks(html, SITE).map((l) => l.url)).toEqual([
      "https://law.example-u.edu/admissions/contact-us",
    ]);
  });
});

describe("contactStillOnPage (replaying a decision on another database)", () => {
  it("needs the reviewed email on the re-read page, and the aid page to still be one", () => {
    const html = `<a href="mailto:LawAdmissions@example-u.edu">Email us</a>`;
    expect(contactStillOnPage("admissionsEmail", "lawadmissions@example-u.edu", html, SITE)).toBe(
      true,
    );
    expect(contactStillOnPage("admissionsEmail", "other@example-u.edu", html, SITE)).toBe(false);
    const aid = "https://law.example-u.edu/financial-aid";
    expect(contactStillOnPage("financialAidUrl", aid, "<title>Financial Aid</title>", aid)).toBe(
      true,
    );
    expect(contactStillOnPage("financialAidUrl", aid, "<title>Page not found</title>", aid)).toBe(
      false,
    );
    expect(contactStillOnPage("websiteUrl", SITE, "", SITE)).toBe(true);
  });
});

describe("rules found while reviewing the first crawl", () => {
  const c = (email: string, context: string) =>
    ({ email, context, linkText: null, via: "mailto" }) as const;
  const UNI = "https://www.state-u.edu/law/";

  it("refuses a university-wide admissions address on a page outside the law school's site", () => {
    const v = assessAdmissionsEmail(
      c("admissions@state-u.edu", "Contact us Office of Admissions Email: admissions@state-u.edu"),
      UNI,
      "https://www.state-u.edu/admissions-apply/ready-to-apply",
    );
    expect(v).toMatchObject({ ok: false });
    // The same address on the law school's own pages is the law school's to give.
    expect(
      assessAdmissionsEmail(
        c("admissions@state-u.edu", "Contact the Office of Admissions at admissions@state-u.edu"),
        UNI,
        "https://www.state-u.edu/law/admissions/",
      ).ok,
    ).toBe(true);
    // An address that names law is the law school's wherever it is printed.
    expect(
      assessAdmissionsEmail(
        c("lawadmissions@state-u.edu", "Email lawadmissions@state-u.edu"),
        UNI,
        "https://www.state-u.edu/visit/",
      ).ok,
    ).toBe(true);
  });

  it("refuses an admissions address the page ties to another program", () => {
    for (const ctx of [
      "LLM Instructions SJD Instructions ... please e-mail us at admissions@state-u.edu",
      "Office of Undergraduate Admissions P.O. Box 1 readmissions@state-u.edu",
      "The MBA admission team can help! Email us at admission@state-u.edu",
    ]) {
      const email = /[a-z]+@state-u\.edu/.exec(ctx)![0];
      expect(assessAdmissionsEmail(c(email, ctx), UNI).ok, ctx).toBe(false);
    }
    expect(assessAdmissionsEmail(c("ugrdadmissions@state-u.edu", "Admissions"), UNI).ok).toBe(
      false,
    );
    expect(assessAdmissionsEmail(c("admissions-ug@state-u.edu", "Admissions"), UNI).ok).toBe(false);
  });

  it("refuses an off-domain address with an implausible domain (an obfuscated address)", () => {
    const v = assessAdmissionsEmail(
      c(
        "vasb@puneyrfgbaynj.rqh",
        "please contact the Office of Admission by email, vasb@puneyrfgbaynj.rqh",
      ),
      SITE,
    );
    expect(v.ok).toBe(false);
  });

  it("keeps only the law school's own financial aid page", () => {
    const page = (title: string, h1 = "") => `<title>${title}</title><h1>${h1}</h1>`;
    // The university's aid office, outside the law school's section and not naming law.
    expect(
      assessFinancialAidPage(
        page("Financial Aid Office | State U", "Financial aid"),
        "https://www.state-u.edu/financial-aid",
        UNI,
      ).ok,
    ).toBe(false);
    // A university page that is about law students is kept.
    expect(
      assessFinancialAidPage(
        page("Law Student Cost of Attendance | Financial Aid & Scholarships"),
        "https://financialaid.state-u.edu/cost_of_attendance_law",
        UNI,
      ).ok,
    ).toBe(true);
    expect(
      assessFinancialAidPage(
        page("J.S.D. Financial Aid - State Law", "J.S.D. Financial Aid"),
        "https://www.state-u.edu/law/jsd-aid",
        UNI,
      ).ok,
    ).toBe(false);
    expect(
      assessFinancialAidPage(
        page("Scholarships | Financial Aid | State Law", "Scholarships"),
        "https://www.state-u.edu/law/aid/scholarships",
        UNI,
      ).ok,
    ).toBe(false);
  });
});

describe("the label before an address decides whose it is", () => {
  it("takes the J.D. address and refuses the Juris Master one on the same page", () => {
    const html = `<p>J.D. Admissions Email: <a href="mailto:admissions@law.state-u.edu">admissions@law.state-u.edu</a></p>
      <p>Juris Master Contact Info: Office of Graduate Admissions
      <a href="mailto:jmadmissions@law.state-u.edu">jmadmissions@law.state-u.edu</a></p>`;
    const pick = pickAdmissionsEmail(
      [{ url: "https://law.state-u.edu/admissions", html, snapshotId: null }],
      "https://law.state-u.edu/",
    );
    expect(pick?.email).toBe("admissions@law.state-u.edu");
  });
});

describe("directory pages", () => {
  it("ties an address to the label before it, not to the next entry's label", () => {
    const html = `<p>Academic Services <a href="mailto:exams@law.state-u.edu">exams@law.state-u.edu</a>
      Admissions: Graduate &amp; International Programs <a href="mailto:gipadmissions@law.state-u.edu">gipadmissions@law.state-u.edu</a>
      Assistant Dean of Graduate and International Programs
      Admissions and Financial Aid: JD Program <a href="mailto:admissions@law.state-u.edu">admissions@law.state-u.edu</a>
      Career Services <a href="mailto:careers@law.state-u.edu">careers@law.state-u.edu</a></p>`;
    const pick = pickAdmissionsEmail(
      [{ url: "https://law.state-u.edu/about/contact", html, snapshotId: null }],
      "https://law.state-u.edu/",
    );
    expect(pick?.email).toBe("admissions@law.state-u.edu");
  });
});

describe("addresses that are not the office's", () => {
  const c = (email: string, context: string) =>
    ({ email, context, linkText: null, via: "text", lead: context }) as const;
  it("refuses an address built from a person's name printed beside it", () => {
    for (const [email, ctx] of [
      ["lpartridge@state-u.edu", "Admissions Information Leigh Partridge"],
      [
        "bogerb@state-u.edu",
        "Meet the Admissions Team Breana Boger Director of Law Admissions Email:",
      ],
      ["armstron@state-u.edu", "Office of Admissions: Kim Armstrong"],
    ] as const)
      expect(assessAdmissionsEmail(c(email, ctx), "https://state-u.edu/").ok, email).toBe(false);
  });

  it("reads the address a link shows, not a different one it sends to", () => {
    const html = `Contact the Office of Admissions at
      <a href="mailto:admissions@state-u.edu">law-admissions@state-u.edu</a>.`;
    expect(findEmails(html).map((e) => e.email)).toEqual(["law-admissions@state-u.edu"]);
  });
});
