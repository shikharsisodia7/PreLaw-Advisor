import { and, eq, isNotNull } from "drizzle-orm";
import {
  aba509Basics,
  admissionsRequirements,
  applicationDeadlines,
  crawlTargets,
  essayPrompts,
  lawSchools,
  recommendationRequirements,
  testPolicies,
} from "@/db/schema";
import { currentCycle, cycleForAba509Report } from "@/lib/cycles";
import { ensureCycle } from "@/lib/db/cycles";
import { politeFetch, type FetchFailure, type FetchSuccess } from "../http";
import { refreshAdmissionsStates, type CrawlOutcome } from "../admissions/states";
import { scoreLinks, type LinkCandidate } from "../admissions/discover";
import {
  aidEvidence,
  assessFinancialAidPage,
  emailEvidence,
  pickAdmissionsEmail,
  PARSER_VERSION_CONTACTS,
  scoreContactLinks,
  scoreFinancialAidLinks,
} from "../admissions/contacts";
import {
  extractAdmissions,
  htmlToText,
  isoDate,
  parseAba509DeadlineText,
  PARSER_VERSION_ADMISSIONS,
  type AdmissionsFindings,
  type DeadlineFinding,
  type Finding,
} from "../admissions/extract";
import { SOURCES } from "../sources";
import {
  applyRecord,
  ensureDataSource,
  recordError,
  saveSnapshot,
  type RunContext,
} from "../store";
import { nonNegative, validIsoDate, type CheckResult } from "../validate";

export type AdmissionsOptions = {
  school?: string;
  state?: string;
  limit?: number;
  skipCrawl?: boolean;
  /** Re-request pages even when a fresh cached copy exists. */
  forceRefresh?: boolean;
  /**
   * Read only the admissions email and financial-aid page: no ABA stage, no requirement or
   * deadline proposals, no coverage-state refresh and no change to the recorded admissions page.
   */
  contactsOnly?: boolean;
};

/** Crawled values always require human review before publication. */
const REVIEW: CheckResult = {
  rule: "crawled_value_requires_admin_review",
  passed: false,
  message: "Extracted from a school web page",
};

export async function runAdmissionsJob(ctx: RunContext, opts: AdmissionsOptions = {}) {
  const summary: Record<string, unknown> = {};
  const outcomes = new Map<string, CrawlOutcome>();
  if (opts.contactsOnly) {
    summary.crawl = await crawlCurrentCycle(ctx, opts, outcomes);
    return summary;
  }
  summary.aba509 = await importAbaReportedRequirements(ctx, opts);
  if (!opts.skipCrawl) summary.crawl = await crawlCurrentCycle(ctx, opts, outcomes);
  const cycle = await ensureCycle(currentCycle().label);
  if (cycle && !ctx.dryRun) summary.states = await refreshAdmissionsStates(ctx, cycle, outcomes);
  return summary;
}

// ── Stage 1: requirements the school reported to the ABA (prior cycles) ──────

/** ISO dates of the fully specified deadlines that fall inside the cycle window. */
function datesInCycle(
  complete: { year: number; month: number; day: number }[],
  info: { startsOn: string; endsOn: string },
): string[] {
  return complete
    .map((d) => isoDate(d.year, d.month, d.day))
    .filter((d): d is string => !!d && d >= info.startsOn && d <= info.endsOn);
}

function abaDeadlineLabel(count: number, i: number): string {
  return count > 1
    ? `Application deadline (option ${i + 1}, as reported to the ABA)`
    : "Application deadline (as reported to the ABA)";
}

async function importAbaReportedRequirements(ctx: RunContext, opts: AdmissionsOptions) {
  const rows = await ctx.db
    .select({ b: aba509Basics, slug: lawSchools.slug })
    .from(aba509Basics)
    .innerJoin(lawSchools, eq(lawSchools.id, aba509Basics.lawSchoolId))
    .where(eq(aba509Basics.verificationStatus, "verified"));
  let requirements = 0;
  let deadlines = 0;
  let partial = 0;
  for (const { b, slug } of rows) {
    if (opts.school && !slug.includes(opts.school)) continue;
    const info = cycleForAba509Report(b.reportYear);
    const cycle = await ensureCycle(info.label);
    if (!cycle) continue;
    const fee = b.applicationFeeAmount;
    await applyRecord(ctx, {
      table: admissionsRequirements,
      tableName: "admissions_requirements",
      key: { lawSchoolId: b.lawSchoolId, cycleId: cycle.id, track: "full_time" },
      values: {
        applicationFee: fee,
        rollingAdmissions: /rolling/i.test(b.applicationDeadlineText ?? "") ? true : null,
        sourceUrl: null,
      },
      lawSchoolId: b.lawSchoolId,
      snapshotId: b.snapshotId,
      parserVersion: PARSER_VERSION_ADMISSIONS,
      checks: [
        nonNegative("application_fee", fee),
        { rule: "fee_under_250", passed: fee === null || fee <= 250 },
      ],
    });
    requirements++;
    const parsed = parseAba509DeadlineText(b.applicationDeadlineText);
    const inWindow = datesInCycle(parsed.complete, info);
    for (const [i, date] of inWindow.entries()) {
      await applyRecord(ctx, {
        table: applicationDeadlines,
        tableName: "application_deadlines",
        key: {
          lawSchoolId: b.lawSchoolId,
          cycleId: cycle.id,
          track: "full_time",
          kind: "regular",
          label: abaDeadlineLabel(inWindow.length, i),
        },
        values: {
          deadlineDate: date,
          deadlineTime: null,
          timeZone: null,
          binding: null,
          notes: `ABA 509 text: “${b.applicationDeadlineText}”`,
          sourceUrl: null,
        },
        lawSchoolId: b.lawSchoolId,
        snapshotId: b.snapshotId,
        parserVersion: PARSER_VERSION_ADMISSIONS,
        checks: [validIsoDate("deadline_date", date)],
      });
      deadlines++;
    }
    // Month/day without a year: never assign a year automatically. The ABA text itself is
    // published verbatim (with its source) on the school's Requirements tab, so no dated
    // deadline row or review item is created.
    if (parsed.partial.length && inWindow.length === 0) partial++;
  }
  return { requirements, deadlines, undatedDeadlinesShownAsReportedText: partial };
}

// ── Stage 2: current-cycle crawl of official admissions pages ────────────────

type Page = {
  url: string;
  html: string;
  snapshotId: string | null;
  findings: AdmissionsFindings;
  mentionsCycle: boolean;
};

function best<T>(
  pages: Page[],
  pick: (f: AdmissionsFindings) => Finding<T>[],
): { finding: Finding<T>; page: Page } | null {
  let out: { finding: Finding<T>; page: Page } | null = null;
  for (const page of pages) {
    for (const f of pick(page.findings)) {
      const conf =
        f.confidence + (page.mentionsCycle ? 0.1 : 0) + (/admission/i.test(page.url) ? 0.05 : 0);
      if (!out || conf > out.finding.confidence)
        out = { finding: { ...f, confidence: Math.min(0.95, conf) }, page };
    }
  }
  return out;
}

async function crawlCurrentCycle(
  ctx: RunContext,
  opts: AdmissionsOptions,
  outcomes: Map<string, CrawlOutcome>,
) {
  const src = await ensureDataSource(ctx.db, SOURCES.schoolWebsite);
  const info = currentCycle();
  const cycle = await ensureCycle(info.label);
  if (!cycle) return {};
  const schools = await ctx.db
    .select({
      id: lawSchools.id,
      slug: lawSchools.slug,
      name: lawSchools.name,
      website: lawSchools.websiteUrl,
      state: lawSchools.state,
    })
    .from(lawSchools)
    .where(and(eq(lawSchools.directoryStatus, "active"), isNotNull(lawSchools.websiteUrl)));
  const targets = schools
    .filter((s) => !opts.school || s.slug.includes(opts.school))
    .filter((s) => !opts.state || s.state === opts.state.toUpperCase())
    .slice(0, opts.limit ?? Infinity);
  const cycleRe = new RegExp(
    String.raw`(fall\s+${info.entryYear}|${info.entryYear - 1}\s*[-–/]\s*(?:20)?${String(info.entryYear).slice(2)})`,
    "i",
  );
  const stats = {
    schools: targets.length,
    reachable: 0,
    pagesFetched: 0,
    candidates: 0,
    blockedByRobots: 0,
    failures: 0,
    emailsProposed: 0,
    financialAidProposed: 0,
  };

  await Promise.all(
    chunk(targets, Math.ceil(targets.length / 4) || 1).map(async (batch) => {
      for (const s of batch) {
        try {
          const { pages, home } = await crawlSchool(ctx, s, src, cycleRe, stats, opts, outcomes);
          if (!home) continue;
          const contacts = await readContacts(ctx, s, { src, pages, home, stats, opts });
          stats.emailsProposed += contacts.email;
          stats.financialAidProposed += contacts.financialAid;
          if (!pages.length) continue;
          stats.reachable++;
          if (opts.contactsOnly) continue;
          const n = await proposeFromPages(ctx, s.id, cycle.id, pages, info);
          stats.candidates += n;
          outcomes.set(s.id, n > 0 ? "findings" : "no_findings");
        } catch (err) {
          stats.failures++;
          await recordError(ctx, {
            stage: "fetch",
            code: "crawl_failed",
            message: err instanceof Error ? err.message : String(err),
            lawSchoolId: s.id,
          });
        }
      }
    }),
  );
  return stats;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function recordTarget(
  ctx: RunContext,
  lawSchoolId: string,
  url: string,
  kind: string,
  patch: Partial<typeof crawlTargets.$inferInsert>,
) {
  if (ctx.dryRun) return;
  await ctx.db
    .insert(crawlTargets)
    .values({ lawSchoolId, url, kind, discoveredVia: "homepage_links", ...patch })
    .onConflictDoUpdate({
      target: [crawlTargets.lawSchoolId, crawlTargets.url],
      set: { ...patch },
    });
}

type CrawlSchool = { id: string; name: string; website: string | null };

/** Blocked (robots or a refusing status) or unreachable, for a homepage that failed. */
function homepageOutcome(home: FetchFailure): CrawlOutcome {
  return home.code === "robots_disallowed" || [401, 403, 406, 429, 503].includes(home.status ?? 0)
    ? "blocked"
    : "unreachable";
}

async function recordHomepageFailure(
  ctx: RunContext,
  s: CrawlSchool,
  home: FetchFailure,
  track: {
    stats: { blockedByRobots: number };
    outcomes: Map<string, CrawlOutcome>;
    now: Date;
  },
) {
  if (home.code === "robots_disallowed") track.stats.blockedByRobots++;
  track.outcomes.set(s.id, homepageOutcome(home));
  await recordTarget(ctx, s.id, s.website!, "homepage", {
    lastFetchedAt: track.now,
    lastHttpStatus: home.status,
    lastError: `${home.code}: ${home.message}`.slice(0, 500),
  });
  await recordError(ctx, {
    stage: "fetch",
    code: `homepage_${home.code}`,
    message: home.message,
    lawSchoolId: s.id,
    sourceUrl: s.website,
    httpStatus: home.status,
  });
}

async function recordPageFailure(
  ctx: RunContext,
  lawSchoolId: string,
  url: string,
  res: FetchFailure,
  track: { stats: { blockedByRobots: number }; t: Date },
) {
  if (res.code === "robots_disallowed") track.stats.blockedByRobots++;
  await recordTarget(ctx, lawSchoolId, url, "admissions", {
    lastFetchedAt: track.t,
    lastHttpStatus: res.status,
    lastError: `${res.code}: ${res.message}`.slice(0, 500),
    consecutiveFailures: 1,
  });
}

/** Snapshot one fetched admissions page, read its findings and record the crawl target. */
async function readAdmissionsPage(
  ctx: RunContext,
  s: CrawlSchool,
  read: { src: string; cycleRe: RegExp; linkText: string },
  res: FetchSuccess,
  t: Date,
): Promise<Page> {
  const html = res.body.toString("utf8");
  const text = htmlToText(html);
  const snapshotId = await saveSnapshot(ctx, {
    dataSourceId: read.src,
    fetched: res,
    title: `${s.name} — ${read.linkText || "admissions page"}`,
    lawSchoolId: s.id,
    effectiveCycle: currentCycle().label,
    parserVersion: PARSER_VERSION_ADMISSIONS,
  });
  const findings = extractAdmissions(text);
  const page: Page = {
    url: res.finalUrl,
    html,
    snapshotId,
    findings,
    mentionsCycle: read.cycleRe.test(text),
  };
  await recordTarget(ctx, s.id, res.finalUrl, "admissions", {
    lastFetchedAt: t,
    lastHttpStatus: res.status,
    lastSuccessAt: t,
    lastParseAt: t,
    lastError: null,
    consecutiveFailures: 0,
    robotsAllowed: true,
  });
  return page;
}

/** Queue strongly-scored links (deadlines / requirements pages) not already seen or queued. */
function enqueueStrongLinks(queue: LinkCandidate[], seen: Set<string>, links: LinkCandidate[]) {
  for (const next of links.filter((l) => l.score >= 6).slice(0, 4)) {
    if (!seen.has(next.url) && !queue.some((q) => q.url === next.url)) queue.push(next);
  }
}

async function crawlSchool(
  ctx: RunContext,
  s: CrawlSchool,
  src: string,
  cycleRe: RegExp,
  stats: { pagesFetched: number; blockedByRobots: number },
  opts: AdmissionsOptions,
  outcomes: Map<string, CrawlOutcome>,
): Promise<{ pages: Page[]; home: FetchSuccess | null }> {
  const fetchOpts = pageFetchOptions(opts);
  const home = await politeFetch(s.website!, fetchOpts);
  const now = new Date();
  if (!home.ok) {
    await recordHomepageFailure(ctx, s, home, { stats, outcomes, now });
    return { pages: [], home: null };
  }
  stats.pagesFetched++;
  const homeHtml = home.body.toString("utf8");
  const queue = scoreLinks(homeHtml, home.finalUrl).slice(0, 5);
  const seen = new Set<string>([home.finalUrl]);
  const pages: Page[] = [];
  for (let i = 0; i < queue.length && pages.length < 8; i++) {
    const cand = queue[i]!;
    if (seen.has(cand.url)) continue;
    seen.add(cand.url);
    const res = await politeFetch(cand.url, fetchOpts);
    const t = new Date();
    if (!res.ok) {
      await recordPageFailure(ctx, s.id, cand.url, res, { stats, t });
      continue;
    }
    stats.pagesFetched++;
    const page = await readAdmissionsPage(ctx, s, { src, cycleRe, linkText: cand.text }, res, t);
    pages.push(page);
    // Follow one level of strongly-scored links (deadlines / requirements pages).
    if (i < 5) enqueueStrongLinks(queue, seen, scoreLinks(page.html, res.finalUrl));
  }
  if (!pages.length) outcomes.set(s.id, "no_findings");
  if (pages[0] && !ctx.dryRun && !opts.contactsOnly) {
    await ctx.db
      .update(lawSchools)
      .set({ admissionsUrl: pages[0].url })
      .where(eq(lawSchools.id, s.id));
  }
  return { pages, home };
}

/** Polite fetch settings shared by every page the admissions crawl reads. */
function pageFetchOptions(opts: AdmissionsOptions) {
  return {
    accept: /html/i,
    respectRobots: true,
    minHostIntervalMs: 1500,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 4_000_000,
    cache: opts.forceRefresh ? ("refresh" as const) : true,
  };
}

// ── Admissions email and financial-aid page ────────────────────────────────

type ContactSchool = { id: string; name: string; website: string | null };

/**
 * Propose the school's admissions email for review. Never publishes: the review check always
 * fails, so `applyRecord` writes a pending candidate change (or nothing, when the value is the
 * one already published).
 */
export async function proposeAdmissionsEmail(
  ctx: RunContext,
  s: ContactSchool,
  pages: { url: string; html: string; snapshotId: string | null }[],
): Promise<number> {
  if (!s.website) return 0;
  const pick = pickAdmissionsEmail(pages, s.website);
  if (!pick) return 0;
  const res = await applyRecord(ctx, {
    table: lawSchools,
    tableName: "law_schools",
    key: { id: s.id },
    values: { admissionsEmail: pick.email },
    lawSchoolId: s.id,
    snapshotId: pick.snapshotId,
    provenance: false,
    parserVersion: PARSER_VERSION_CONTACTS,
    checks: [REVIEW],
    confidence: Math.min(0.9, 0.5 + pick.score * 0.05),
    evidence: emailEvidence(pick),
  });
  return res.action === "unchanged" ? 0 : 1;
}

/** Propose a fetched page as the school's financial-aid page, when it is one. */
export async function proposeFinancialAidPage(
  ctx: RunContext,
  s: ContactSchool,
  page: { url: string; html: string; snapshotId: string | null },
): Promise<number> {
  if (!s.website) return 0;
  const v = assessFinancialAidPage(page.html, page.url, s.website);
  if (!v.ok) return 0;
  const res = await applyRecord(ctx, {
    table: lawSchools,
    tableName: "law_schools",
    key: { id: s.id },
    values: { financialAidUrl: v.url },
    lawSchoolId: s.id,
    snapshotId: page.snapshotId,
    provenance: false,
    parserVersion: PARSER_VERSION_CONTACTS,
    checks: [REVIEW],
    confidence: 0.8,
    evidence: aidEvidence(v),
  });
  return res.action === "unchanged" ? 0 : 1;
}

/** Fetch and snapshot one extra page (a contact or financial-aid page) on the school's site. */
async function readExtraPage(
  ctx: RunContext,
  s: ContactSchool,
  link: LinkCandidate,
  read: { src: string; kind: string; title: string; opts: AdmissionsOptions },
  stats: { pagesFetched: number; blockedByRobots: number },
): Promise<{ url: string; html: string; snapshotId: string | null } | null> {
  const res = await politeFetch(link.url, pageFetchOptions(read.opts));
  const t = new Date();
  if (!res.ok) {
    if (res.code === "robots_disallowed") stats.blockedByRobots++;
    await recordTarget(ctx, s.id, link.url, read.kind, {
      lastFetchedAt: t,
      lastHttpStatus: res.status,
      lastError: `${res.code}: ${res.message}`.slice(0, 500),
      consecutiveFailures: 1,
    });
    return null;
  }
  stats.pagesFetched++;
  const snapshotId = await saveSnapshot(ctx, {
    dataSourceId: read.src,
    fetched: res,
    title: `${s.name} — ${read.title}`,
    lawSchoolId: s.id,
    parserVersion: PARSER_VERSION_CONTACTS,
  });
  await recordTarget(ctx, s.id, res.finalUrl, read.kind, {
    lastFetchedAt: t,
    lastHttpStatus: res.status,
    lastSuccessAt: t,
    lastParseAt: t,
    lastError: null,
    consecutiveFailures: 0,
    robotsAllowed: true,
  });
  return { url: res.finalUrl, html: res.body.toString("utf8"), snapshotId };
}

/** Best distinct links across several pages, highest score first. */
function mergeLinks(lists: LinkCandidate[][], seen: Set<string>, max: number): LinkCandidate[] {
  const out = new Map<string, LinkCandidate>();
  for (const l of lists.flat()) {
    if (seen.has(l.url)) continue;
    const prev = out.get(l.url);
    if (!prev || prev.score < l.score) out.set(l.url, l);
  }
  // On a tie the shorter address wins: the section's landing page, not one of its sub-pages.
  return [...out.values()]
    .sort((a, b) => b.score - a.score || a.url.length - b.url.length)
    .slice(0, max);
}

/**
 * Read the admissions email from the admissions pages (and, when they print none, from one
 * admissions contact page), and the financial-aid page linked from the homepage or the
 * admissions pages. Each value found becomes a candidate change for review.
 */
async function readContacts(
  ctx: RunContext,
  s: ContactSchool,
  c: {
    src: string;
    pages: Page[];
    home: FetchSuccess;
    stats: { pagesFetched: number; blockedByRobots: number };
    opts: AdmissionsOptions;
  },
): Promise<{ email: number; financialAid: number }> {
  if (!s.website) return { email: 0, financialAid: 0 };
  const homeHtml = c.home.body.toString("utf8");
  const read: { url: string; html: string; snapshotId: string | null }[] = c.pages.map((p) => ({
    url: p.url,
    html: p.html,
    snapshotId: p.snapshotId,
  }));
  const seen = new Set<string>([c.home.finalUrl, ...read.map((p) => p.url)]);
  if (!pickAdmissionsEmail(read, s.website)) {
    const [contact] = mergeLinks(
      read.map((p) => scoreContactLinks(p.html, p.url)),
      seen,
      1,
    );
    if (contact) {
      seen.add(contact.url);
      const page = await readExtraPage(
        ctx,
        s,
        contact,
        { src: c.src, kind: "admissions_contact", title: "admissions contact page", opts: c.opts },
        c.stats,
      );
      if (page) read.push(page);
    }
  }
  const email = await proposeAdmissionsEmail(ctx, s, read);
  let financialAid = 0;
  // A financial-aid page may already have been read as an admissions page; it is not re-fetched.
  const aidLinks = mergeLinks(
    [
      scoreFinancialAidLinks(homeHtml, c.home.finalUrl),
      ...read.map((p) => scoreFinancialAidLinks(p.html, p.url)),
    ],
    new Set([c.home.finalUrl]),
    3,
  );
  for (const link of aidLinks) {
    const page =
      read.find((p) => p.url === link.url) ??
      (await readExtraPage(
        ctx,
        s,
        link,
        { src: c.src, kind: "financial_aid", title: "financial aid page", opts: c.opts },
        c.stats,
      ));
    if (!page) continue;
    if (!assessFinancialAidPage(page.html, page.url, s.website).ok) continue;
    financialAid = await proposeFinancialAidPage(ctx, s, page);
    break;
  }
  return { email, financialAid };
}

/** The kind of an optional essay, from its wording (lower-cased). */
function essayKind(
  t: string,
): "addendum" | "why_school" | "diversity" | "supplemental" | "optional" {
  if (/addend/.test(t)) return "addendum";
  if (/why [a-z]/.test(t)) return "why_school";
  if (/diversity|perspective|background/.test(t)) return "diversity";
  return /supplemental/.test(t) ? "supplemental" : "optional";
}

/** A cycle runs August to July: an undated deadline from August on falls in the earlier year. */
function cycleYearForMonth(month: number, entryYear: number): number {
  return month >= 8 ? entryYear - 1 : entryYear;
}

type Proposal = {
  base: { lawSchoolId: string; parserVersion: string; checks: CheckResult[] };
  lawSchoolId: string;
  cycleId: string;
  pages: Page[];
  cycle: { label: string; entryYear: number; startsOn: string; endsOn: string };
};

/** Fee, CAS, résumé, rolling admission and interview policy, as one requirements record. */
async function proposeRequirements(ctx: RunContext, p: Proposal): Promise<number> {
  const { base, lawSchoolId, cycleId, pages } = p;
  let n = 0;
  const fee = best(pages, (f) => f.applicationFee);
  const cas = best(pages, (f) => f.casRequired);
  const resume = best(pages, (f) => f.resumeRequired);
  const rolling = best(pages, (f) => f.rolling);
  const interview = best(pages, (f) => f.interviews);
  const waiver = best(pages, (f) => f.feeWaiver);
  const anyReq = fee ?? cas ?? resume ?? rolling ?? interview;
  if (anyReq) {
    const evidence = [fee, cas, resume, rolling, interview]
      .filter(Boolean)
      .map((x) => `• ${x!.finding.evidence}`)
      .join("\n");
    await applyRecord(ctx, {
      ...base,
      table: admissionsRequirements,
      tableName: "admissions_requirements",
      key: { lawSchoolId, cycleId, track: "full_time" },
      values: {
        applicationFee: fee?.finding.value ?? null,
        feeWaiverInfo: waiver?.finding.value ?? null,
        casRequired: cas?.finding.value ?? null,
        resumeRequired: resume?.finding.value ?? null,
        rollingAdmissions: rolling?.finding.value ?? null,
        interviewPolicy: interview?.finding.value ?? null,
        applicationUrl: anyReq.page.url,
        sourceUrl: anyReq.page.url,
      },
      snapshotId: anyReq.page.snapshotId,
      confidence: anyReq.finding.confidence,
      evidence,
    });
    n++;
  }
  return n;
}

/** Dated deadlines, one per kind and date. */
/**
 * The ISO date to propose for a deadline, or null. A date printed without a year is proposed
 * only when the page itself names this cycle (and falls inside it), and the reviewer is told
 * the year was taken from that reference. It is never published without review.
 */
function proposableDate(
  v: DeadlineFinding,
  mentionsCycle: boolean,
  cycle: Proposal["cycle"],
): string | null {
  const inferred = !v.year;
  if (inferred && !mentionsCycle) return null;
  const year = v.year ?? cycleYearForMonth(v.month, cycle.entryYear);
  const date = isoDate(year, v.month, v.day);
  if (!date) return null;
  if (inferred && (date < cycle.startsOn || date > cycle.endsOn)) return null;
  return date;
}

function deadlineConfidence(inferred: boolean, confidence: number, mentionsCycle: boolean): number {
  if (inferred) return 0.5;
  return confidence + (mentionsCycle ? 0.1 : 0);
}

/**
 * The label an existing deadline of this kind already uses for this date. A page that words the
 * same deadline differently ("Priority deadline", "Priority application deadline") has to update
 * that record, not put a second copy beside it.
 */
async function existingDeadlineLabel(
  ctx: RunContext,
  k: { lawSchoolId: string; cycleId: string; kind: DeadlineFinding["kind"]; date: string },
): Promise<string | null> {
  const [row] = await ctx.db
    .select({ label: applicationDeadlines.label })
    .from(applicationDeadlines)
    .where(
      and(
        eq(applicationDeadlines.lawSchoolId, k.lawSchoolId),
        eq(applicationDeadlines.cycleId, k.cycleId),
        eq(applicationDeadlines.track, "full_time"),
        eq(applicationDeadlines.kind, k.kind),
        eq(applicationDeadlines.deadlineDate, k.date),
      ),
    )
    .orderBy(applicationDeadlines.createdAt)
    .limit(1);
  return row?.label ?? null;
}

type EssayKind = (typeof essayPrompts.$inferSelect)["kind"];

const ESSAY_TITLES = {
  addendum: "Addendum",
  why_school: "Why this school",
  diversity: "Perspective or background statement",
  supplemental: "Supplemental essay",
  optional: "Optional statement",
} as const;

/**
 * The title to propose an essay under. If the school has one essay of this kind, use its title so
 * the crawl updates that record instead of adding a near-copy. If it has several and none uses the
 * generic title, return null: the crawl cannot tell which one the page means.
 */
async function essayTitleFor(
  ctx: RunContext,
  k: { lawSchoolId: string; cycleId: string; kind: EssayKind },
  generic: string,
): Promise<string | null> {
  const rows = await ctx.db
    .select({ title: essayPrompts.title })
    .from(essayPrompts)
    .where(
      and(
        eq(essayPrompts.lawSchoolId, k.lawSchoolId),
        eq(essayPrompts.cycleId, k.cycleId),
        eq(essayPrompts.kind, k.kind),
      ),
    );
  if (rows.length === 0 || rows.some((r) => r.title === generic)) return generic;
  return rows.length === 1 ? rows[0]!.title : null;
}

async function proposeDeadlines(ctx: RunContext, p: Proposal): Promise<number> {
  const { base, lawSchoolId, cycleId, pages, cycle } = p;
  let n = 0;
  const seenDeadlines = new Set<string>();
  for (const page of pages) {
    for (const d of page.findings.deadlines) {
      const inferred = !d.value.year;
      const date = proposableDate(d.value, page.mentionsCycle, cycle);
      if (!date) continue;
      const k = `${d.value.kind}:${date}`;
      if (seenDeadlines.has(k)) continue;
      seenDeadlines.add(k);
      const label =
        (await existingDeadlineLabel(ctx, { lawSchoolId, cycleId, kind: d.value.kind, date })) ??
        d.value.label;
      await applyRecord(ctx, {
        ...base,
        table: applicationDeadlines,
        tableName: "application_deadlines",
        key: { lawSchoolId, cycleId, track: "full_time", kind: d.value.kind, label },
        values: {
          deadlineDate: date,
          deadlineTime: null,
          timeZone: null,
          binding: d.value.binding,
          notes: inferred
            ? `The page prints this date without a year; the year follows from its reference to the ${cycle.label} cycle.`
            : null,
          sourceUrl: page.url,
        },
        snapshotId: page.snapshotId,
        confidence: deadlineConfidence(inferred, d.confidence, page.mentionsCycle),
        evidence: inferred
          ? `[Year not printed; taken from the page's reference to the ${cycle.label} cycle] ${d.evidence}`
          : d.evidence,
      });
      n++;
    }
  }
  return n;
}

/** Optional essays and addenda, one per kind. */
async function proposeEssays(ctx: RunContext, p: Proposal): Promise<number> {
  const { base, lawSchoolId, cycleId, pages } = p;
  let n = 0;
  const essaysSeen = new Set<string>();
  for (const page of pages) {
    for (const e of page.findings.optionalEssays) {
      const t = e.value.toLowerCase();
      const kind = essayKind(t);
      if (essaysSeen.has(kind)) continue;
      essaysSeen.add(kind);
      const title = await essayTitleFor(ctx, { lawSchoolId, cycleId, kind }, ESSAY_TITLES[kind]);
      if (!title) continue;
      await applyRecord(ctx, {
        ...base,
        table: essayPrompts,
        tableName: "essay_prompts",
        key: { lawSchoolId, cycleId, kind, title },
        values: {
          requirement: /\brequired\b/.test(t) && !/not required/.test(t) ? "required" : "optional",
          promptText: null,
          pageLimit: null,
          wordLimit: null,
          characterLimit: null,
          formattingNotes: null,
          sourceUrl: page.url,
        },
        snapshotId: page.snapshotId,
        confidence: e.confidence,
        evidence: e.evidence,
      });
      n++;
    }
  }
  return n;
}

/** Whether the GRE, JD-Next and LSAT are accepted. */
async function proposeTestPolicies(ctx: RunContext, p: Proposal): Promise<number> {
  const { base, lawSchoolId, cycleId, pages } = p;
  let n = 0;
  for (const [test, pick] of [
    ["gre", (f: AdmissionsFindings) => f.greAccepted],
    ["jd_next", (f: AdmissionsFindings) => f.jdNextAccepted],
    ["lsat", (f: AdmissionsFindings) => f.lsatRequiredOrAccepted],
  ] as const) {
    const b = best(pages, pick);
    if (!b) continue;
    await applyRecord(ctx, {
      ...base,
      table: testPolicies,
      tableName: "test_policies",
      key: { lawSchoolId, cycleId, test },
      values: { accepted: b.finding.value, timingNotes: null, notes: null, sourceUrl: b.page.url },
      snapshotId: b.page.snapshotId,
      confidence: b.finding.confidence,
      evidence: b.finding.evidence,
    });
    n++;
  }
  return n;
}

/** How many letters of recommendation are required or allowed. */
async function proposeRecommendations(ctx: RunContext, p: Proposal): Promise<number> {
  const { base, lawSchoolId, cycleId, pages } = p;
  let n = 0;
  const recs = best(pages, (f) => f.recommendations);
  if (recs) {
    await applyRecord(ctx, {
      ...base,
      table: recommendationRequirements,
      tableName: "recommendation_requirements",
      key: { lawSchoolId, cycleId },
      values: {
        requiredCount: recs.finding.value.required,
        minimumCount: recs.finding.value.required,
        maximumCount: recs.finding.value.max,
        preferredRecommenders: null,
        notes: null,
        sourceUrl: recs.page.url,
      },
      snapshotId: recs.page.snapshotId,
      confidence: recs.finding.confidence,
      evidence: recs.finding.evidence,
    });
    n++;
  }
  return n;
}

/** The personal statement page limit. */
async function proposePersonalStatement(ctx: RunContext, p: Proposal): Promise<number> {
  const { base, lawSchoolId, cycleId, pages } = p;
  let n = 0;
  const ps = best(pages, (f) => f.personalStatementPages);
  const title = ps
    ? await essayTitleFor(
        ctx,
        { lawSchoolId, cycleId, kind: "personal_statement" },
        "Personal statement",
      )
    : null;
  if (ps && title) {
    await applyRecord(ctx, {
      ...base,
      table: essayPrompts,
      tableName: "essay_prompts",
      key: { lawSchoolId, cycleId, kind: "personal_statement", title },
      values: {
        requirement: "required",
        promptText: null,
        pageLimit: ps.finding.value,
        wordLimit: null,
        characterLimit: null,
        formattingNotes: null,
        sourceUrl: ps.page.url,
      },
      snapshotId: ps.page.snapshotId,
      confidence: ps.finding.confidence,
      evidence: ps.finding.evidence,
    });
    n++;
  }
  return n;
}

export async function proposeFromPages(
  ctx: RunContext,
  lawSchoolId: string,
  cycleId: string,
  pages: Page[],
  cycle: { label: string; entryYear: number; startsOn: string; endsOn: string },
): Promise<number> {
  const base = { lawSchoolId, parserVersion: PARSER_VERSION_ADMISSIONS, checks: [REVIEW] };
  const p: Proposal = { base, lawSchoolId, cycleId, pages, cycle };
  let n = 0;
  n += await proposeRequirements(ctx, p);
  n += await proposeDeadlines(ctx, p);
  n += await proposeEssays(ctx, p);
  n += await proposeTestPolicies(ctx, p);
  n += await proposeRecommendations(ctx, p);
  n += await proposePersonalStatement(ctx, p);
  return n;
}
