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
import { politeFetch } from "../http";
import { scoreLinks } from "../admissions/discover";
import {
  extractAdmissions,
  htmlToText,
  isoDate,
  parseAba509DeadlineText,
  PARSER_VERSION_ADMISSIONS,
  type AdmissionsFindings,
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

export type AdmissionsOptions = { school?: string; limit?: number; skipCrawl?: boolean };

/** Crawled values always require human review before publication. */
const REVIEW: CheckResult = {
  rule: "crawled_value_requires_admin_review",
  passed: false,
  message: "Extracted from a school web page",
};

export async function runAdmissionsJob(ctx: RunContext, opts: AdmissionsOptions = {}) {
  const summary: Record<string, unknown> = {};
  summary.aba509 = await importAbaReportedRequirements(ctx, opts);
  if (!opts.skipCrawl) summary.crawl = await crawlCurrentCycle(ctx, opts);
  return summary;
}

// ── Stage 1: requirements the school reported to the ABA (prior cycles) ──────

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
    const inWindow = parsed.complete
      .map((d) => isoDate(d.year, d.month, d.day))
      .filter((d): d is string => !!d && d >= info.startsOn && d <= info.endsOn);
    for (const [i, date] of inWindow.entries()) {
      await applyRecord(ctx, {
        table: applicationDeadlines,
        tableName: "application_deadlines",
        key: {
          lawSchoolId: b.lawSchoolId,
          cycleId: cycle.id,
          track: "full_time",
          kind: "regular",
          label:
            inWindow.length > 1
              ? `Application deadline (option ${i + 1}, as reported to the ABA)`
              : "Application deadline (as reported to the ABA)",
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
    // Month/day without a year: never assign a year automatically.
    if (parsed.partial.length && inWindow.length === 0) {
      partial++;
      await applyRecord(ctx, {
        table: applicationDeadlines,
        tableName: "application_deadlines",
        key: {
          lawSchoolId: b.lawSchoolId,
          cycleId: cycle.id,
          track: "full_time",
          kind: "regular",
          label: "Application deadline (as reported to the ABA)",
        },
        values: {
          deadlineDate: null,
          deadlineTime: null,
          timeZone: null,
          binding: null,
          notes: `ABA 509 text: “${b.applicationDeadlineText}” (no year stated)`,
          sourceUrl: null,
        },
        lawSchoolId: b.lawSchoolId,
        snapshotId: b.snapshotId,
        parserVersion: PARSER_VERSION_ADMISSIONS,
        evidence: b.applicationDeadlineText,
        checks: [
          {
            rule: "deadline_year_not_stated",
            passed: false,
            message: `Report text "${b.applicationDeadlineText}" gives no year; a reviewer must confirm the date`,
          },
        ],
      });
    }
  }
  return { requirements, deadlines, undatedDeadlinesSentToReview: partial };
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

async function crawlCurrentCycle(ctx: RunContext, opts: AdmissionsOptions) {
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
    })
    .from(lawSchools)
    .where(and(eq(lawSchools.directoryStatus, "active"), isNotNull(lawSchools.websiteUrl)));
  const targets = schools
    .filter((s) => !opts.school || s.slug.includes(opts.school))
    .slice(0, opts.limit ?? Infinity);
  const cycleRe = new RegExp(
    `(fall\\s+${info.entryYear}|${info.entryYear - 1}\\s*[-–/]\\s*(?:20)?${String(info.entryYear).slice(2)})`,
    "i",
  );
  const stats = {
    schools: targets.length,
    reachable: 0,
    pagesFetched: 0,
    candidates: 0,
    blockedByRobots: 0,
    failures: 0,
  };

  await Promise.all(
    chunk(targets, Math.ceil(targets.length / 4) || 1).map(async (batch) => {
      for (const s of batch) {
        try {
          const pages = await crawlSchool(ctx, s, src, cycleRe, stats);
          if (!pages.length) continue;
          stats.reachable++;
          stats.candidates += await proposeFromPages(ctx, s.id, cycle.id, pages);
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

async function crawlSchool(
  ctx: RunContext,
  s: { id: string; name: string; website: string | null },
  src: string,
  cycleRe: RegExp,
  stats: { pagesFetched: number; blockedByRobots: number },
): Promise<Page[]> {
  const home = await politeFetch(s.website!, {
    accept: /html/i,
    respectRobots: true,
    minHostIntervalMs: 1500,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 4_000_000,
  });
  const now = new Date();
  if (!home.ok) {
    if (home.code === "robots_disallowed") stats.blockedByRobots++;
    await recordTarget(ctx, s.id, s.website!, "homepage", {
      lastFetchedAt: now,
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
    return [];
  }
  stats.pagesFetched++;
  const homeHtml = home.body.toString("utf8");
  const queue = scoreLinks(homeHtml, home.finalUrl).slice(0, 3);
  const seen = new Set<string>([home.finalUrl]);
  const pages: Page[] = [];
  for (let i = 0; i < queue.length && pages.length < 5; i++) {
    const cand = queue[i]!;
    if (seen.has(cand.url)) continue;
    seen.add(cand.url);
    const res = await politeFetch(cand.url, {
      accept: /html/i,
      respectRobots: true,
      minHostIntervalMs: 1500,
      retries: 1,
      timeoutMs: 30_000,
      maxBytes: 4_000_000,
    });
    const t = new Date();
    if (!res.ok) {
      if (res.code === "robots_disallowed") stats.blockedByRobots++;
      await recordTarget(ctx, s.id, cand.url, "admissions", {
        lastFetchedAt: t,
        lastHttpStatus: res.status,
        lastError: `${res.code}: ${res.message}`.slice(0, 500),
        consecutiveFailures: 1,
      });
      continue;
    }
    stats.pagesFetched++;
    const html = res.body.toString("utf8");
    const text = htmlToText(html);
    const snapshotId = await saveSnapshot(ctx, {
      dataSourceId: src,
      fetched: res,
      title: `${s.name} — ${cand.text || "admissions page"}`,
      lawSchoolId: s.id,
      effectiveCycle: currentCycle().label,
      parserVersion: PARSER_VERSION_ADMISSIONS,
    });
    const findings = extractAdmissions(text);
    pages.push({
      url: res.finalUrl,
      html,
      snapshotId,
      findings,
      mentionsCycle: cycleRe.test(text),
    });
    await recordTarget(ctx, s.id, res.finalUrl, "admissions", {
      lastFetchedAt: t,
      lastHttpStatus: res.status,
      lastSuccessAt: t,
      lastParseAt: t,
      lastError: null,
      consecutiveFailures: 0,
      robotsAllowed: true,
    });
    // Follow one level of strongly-scored links (deadlines / requirements pages).
    if (i < 3) {
      for (const next of scoreLinks(html, res.finalUrl)
        .filter((l) => l.score >= 6)
        .slice(0, 3)) {
        if (!seen.has(next.url) && !queue.some((q) => q.url === next.url)) queue.push(next);
      }
    }
  }
  if (pages[0] && !ctx.dryRun) {
    await ctx.db
      .update(lawSchools)
      .set({ admissionsUrl: pages[0].url })
      .where(eq(lawSchools.id, s.id));
  }
  return pages;
}

async function proposeFromPages(
  ctx: RunContext,
  lawSchoolId: string,
  cycleId: string,
  pages: Page[],
): Promise<number> {
  let n = 0;
  const base = { lawSchoolId, parserVersion: PARSER_VERSION_ADMISSIONS, checks: [REVIEW] };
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
  const seenDeadlines = new Set<string>();
  for (const page of pages) {
    for (const d of page.findings.deadlines) {
      if (!d.value.year) continue; // a date without a year is never given one automatically
      const date = isoDate(d.value.year, d.value.month, d.value.day);
      if (!date) continue;
      const k = `${d.value.kind}:${date}`;
      if (seenDeadlines.has(k)) continue;
      seenDeadlines.add(k);
      await applyRecord(ctx, {
        ...base,
        table: applicationDeadlines,
        tableName: "application_deadlines",
        key: { lawSchoolId, cycleId, track: "full_time", kind: d.value.kind, label: d.value.label },
        values: {
          deadlineDate: date,
          deadlineTime: null,
          timeZone: null,
          binding: d.value.binding,
          notes: null,
          sourceUrl: page.url,
        },
        snapshotId: page.snapshotId,
        confidence: d.confidence + (page.mentionsCycle ? 0.1 : 0),
        evidence: d.evidence,
      });
      n++;
    }
  }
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
  const ps = best(pages, (f) => f.personalStatementPages);
  if (ps) {
    await applyRecord(ctx, {
      ...base,
      table: essayPrompts,
      tableName: "essay_prompts",
      key: { lawSchoolId, cycleId, kind: "personal_statement", title: "Personal statement" },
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
