"use server";

import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import {
  applicantProfiles,
  applicantTestScores,
  applicationChecklistItems,
  applications,
  lawSchools,
  legalOpportunities,
  lsatTargets,
  savedOpportunities,
  userDeadlines,
} from "@/db/schema";
import {
  addDaysIso,
  lsatHistoryText,
  opportunitiesText,
  positioningText,
  RECORD_KIND_PROMPT,
  type RecordKind,
  upcomingDeadlinesText,
} from "@/lib/advisor/records";
import {
  advisorPrompt,
  reviewAnswer,
  UNTRUSTED_CONTENT_RULE,
  WITHHELD_ANSWER,
} from "@/lib/advisor/guard";
import { todayIn } from "@/lib/deadlines";
import type { Percentiles } from "@/lib/positioning";
import { currentCycle } from "@/lib/cycles";
import { getDb } from "@/lib/db/client";
import { type UserTx, withUserScope } from "@/lib/db/user-scope";
import { consumeRateLimit } from "@/lib/rate-limit";
import { highestOfficialLsat } from "@/lib/lsat/official";
import { listingClosure } from "@/lib/opportunities/availability";
import { getSessionUser } from "@/lib/session";
import { advisorConfigured } from "@/server/advisor-config";
import { recordAdvisorUsage } from "@/server/advisor-usage";
import { gatewayUsageFacts, tokenCount } from "@/lib/advisor/usage";
import { type ActionResult, fail, ok } from "./result";

export type AdvisorRecord = {
  id: string;
  kind: RecordKind;
  label: string;
  text: string;
  source?: { title: string; url: string };
};
export type AdvisorAnswer = {
  answer: string;
  generated: boolean;
  model: string | null;
  records: AdvisorRecord[];
};

const schema = z.object({
  question: z.string().trim().min(3, "Ask a question").max(1000),
  schools: z
    .array(z.string().regex(/^[a-z0-9-]+$/))
    .max(4)
    .default([]),
  includeScores: z.boolean().default(false),
  includeLsat: z.boolean().default(false),
  includeOpportunities: z.boolean().default(false),
  includeDeadlines: z.boolean().default(false),
});

type Include = Pick<
  z.output<typeof schema>,
  "includeScores" | "includeLsat" | "includeOpportunities" | "includeDeadlines"
>;

type Dir = Record<string, string | number | null>;

type Db = ReturnType<typeof getDb>;
type SchoolRef = { id: string; slug: string; name: string };
type SchoolPercentiles = { name: string; p: Percentiles; year: number | null };
type NextId = () => string;

function tuitionPart(d: Dir): string {
  if (d.ft_resident_tuition !== null) {
    return `full-time tuition ${d.tuition_year}: resident $${d.ft_resident_tuition}, nonresident $${d.ft_nonresident_tuition ?? "not reported"}`;
  }
  if (d.ft_resident_per_credit !== null) {
    return `full-time tuition ${d.tuition_year} is billed per credit: resident $${d.ft_resident_per_credit}/credit, nonresident $${d.ft_nonresident_per_credit ?? "not reported"}/credit`;
  }
  return "tuition: not published";
}

function disclosureParts(d: Dir) {
  return [
    d.lsat_50 !== null
      ? `LSAT 25th/50th/75th: ${d.lsat_25}/${d.lsat_50}/${d.lsat_75} (entering class fall ${d.stats_year})`
      : "LSAT percentiles: not published",
    d.gpa_50 !== null
      ? `UGPA 25th/50th/75th: ${d.gpa_25}/${d.gpa_50}/${d.gpa_75}`
      : "GPA percentiles: not published",
    d.acceptance_rate !== null
      ? `acceptance rate ${d.acceptance_rate}% of ${d.applications} applications`
      : null,
    tuitionPart(d),
    d.first_time_pass_pct !== null
      ? `first-time bar passage ${d.first_time_pass_pct}% (class of ${d.bar_class}; weighted jurisdiction average ${d.weighted_jurisdiction_pct}%)`
      : null,
    d.ultimate_pass_pct !== null
      ? `two-year ultimate bar passage ${d.ultimate_pass_pct}% (class of ${d.ultimate_class})`
      : null,
    d.bar_req_ft_lt_pct !== null
      ? `full-time long-term bar-passage-required jobs: ${d.bar_req_ft_lt} of ${d.total_graduates} graduates (class of ${d.employment_class})`
      : null,
    d.receiving_grants_pct !== null
      ? `${d.receiving_grants_pct}% of students received grants (${d.grants_year})`
      : null,
    `part-time program: ${d.offers_part_time ? "yes (ABA list)" : "not on the ABA part-time list"}`,
  ].filter(Boolean);
}

function schoolPercentiles(name: string, d: Dir): SchoolPercentiles {
  return {
    name,
    p: {
      p25: d.lsat_25 === null ? null : Number(d.lsat_25),
      p50: d.lsat_50 === null ? null : Number(d.lsat_50),
      p75: d.lsat_75 === null ? null : Number(d.lsat_75),
    },
    year: d.stats_year === null ? null : Number(d.stats_year),
  };
}

async function addSchoolRecords(
  db: Db,
  s: SchoolRef,
  nextId: NextId,
  records: AdvisorRecord[],
  percentiles: SchoolPercentiles[],
): Promise<void> {
  const d = (await db.execute<Dir>(sql`select * from school_directory where id = ${s.id}`)).rows[0];
  const src = (
    await db.execute<{ title: string; url: string }>(sql`
        select ss.title, ss.url from admissions_statistics a join source_snapshots ss on ss.id = a.snapshot_id
        where a.law_school_id = ${s.id} and a.verification_status = 'verified' order by a.report_year desc limit 1`)
  ).rows[0];
  if (d) {
    percentiles.push(schoolPercentiles(s.name, d));
    const parts = disclosureParts(d);
    records.push({
      id: nextId(),
      kind: "published",
      label: `${s.name} — ABA required disclosures`,
      text: parts.join("; "),
      source: src ? { title: src.title, url: src.url } : undefined,
    });
  }
  const reqs = (
    await db.execute<{ label: string; deadline_date: string }>(sql`
        select d.label, d.deadline_date::text from application_deadlines d join admissions_cycles c on c.id = d.cycle_id
        where d.law_school_id = ${s.id} and c.label = ${currentCycle().label} and d.verification_status = 'verified' order by d.deadline_date`)
  ).rows;
  records.push({
    id: nextId(),
    kind: "published",
    label: `${s.name} — ${currentCycle().label} requirements`,
    text: reqs.length
      ? reqs.map((r) => `${r.label}: ${r.deadline_date}`).join("; ")
      : `No ${currentCycle().label} requirements or deadlines have been verified from the school's official site.`,
  });
}

function gpaText(
  p: Pick<typeof applicantProfiles.$inferSelect, "casGpa" | "selfReportedGpa"> | undefined,
): string {
  if (p?.casGpa) return `CAS GPA ${p.casGpa}`;
  if (p?.selfReportedGpa) return `self-reported GPA ${p.selfReportedGpa}`;
  return "no GPA recorded";
}

async function addScoreRecords(
  tx: UserTx,
  percentiles: SchoolPercentiles[],
  nextId: NextId,
  records: AdvisorRecord[],
): Promise<void> {
  const p = (await tx.select().from(applicantProfiles).limit(1))[0];
  const scores = await tx
    .select()
    .from(applicantTestScores)
    .orderBy(desc(applicantTestScores.createdAt));
  // Only official, completed LSAT attempts; practice scores never reach the advisor.
  const lsat = highestOfficialLsat(scores);
  records.push({
    id: nextId(),
    kind: "your_data",
    label: "Your profile",
    text: [
      lsat !== null ? `highest official LSAT ${lsat}` : "no official LSAT recorded",
      gpaText(p),
    ].join("; "),
  });
  // Descriptive placement against each selected school's published percentiles.
  const lines = percentiles
    .map((x) => positioningText(x.name, lsat, x.p, x.year))
    .filter((t): t is string => !!t);
  if (lines.length)
    records.push({
      id: nextId(),
      kind: "calculated",
      label: "Your highest official LSAT against published percentiles",
      text: lines.join(" "),
    });
}

function targetText(target: { score: number | null; date: string | null } | undefined): string {
  if (!target?.score) return "no target set";
  const by = target.date ? ` by ${target.date}` : "";
  return `target score ${target.score}${by}`;
}

async function addLsatRecord(
  tx: UserTx,
  today: string,
  nextId: NextId,
  records: AdvisorRecord[],
): Promise<void> {
  const rows = await tx
    .select({
      score: applicantTestScores.lsatScore,
      testDate: applicantTestScores.testDate,
      isPlanned: applicantTestScores.isPlanned,
      attemptKind: applicantTestScores.attemptKind,
      attemptStatus: applicantTestScores.attemptStatus,
    })
    .from(applicantTestScores)
    .where(eq(applicantTestScores.test, "lsat"));
  const [target] = await tx
    .select({ score: lsatTargets.targetScore, date: lsatTargets.targetTestDate })
    .from(lsatTargets)
    .limit(1);
  records.push({
    id: nextId(),
    kind: "your_data",
    label: "Your LSAT history",
    text: [lsatHistoryText(rows, today), targetText(target)].join("; "),
  });
}

async function addOpportunitiesRecord(
  tx: UserTx,
  today: string,
  nextId: NextId,
  records: AdvisorRecord[],
): Promise<void> {
  // RLS on legal_opportunities returns published listings only.
  const opps = await tx
    .select({
      title: legalOpportunities.title,
      organization: legalOpportunities.organization,
      status: savedOpportunities.status,
      deadline: legalOpportunities.deadline,
      deadlineKind: legalOpportunities.deadlineKind,
      lastVerifiedAt: legalOpportunities.lastVerifiedAt,
      availability: legalOpportunities.availability,
    })
    .from(savedOpportunities)
    .innerJoin(legalOpportunities, eq(legalOpportunities.id, savedOpportunities.opportunityId))
    .limit(15);
  records.push({
    id: nextId(),
    kind: "your_data",
    label: "Your saved opportunities (verified listings)",
    text: opportunitiesText(
      opps.map(({ availability, ...o }) => ({
        ...o,
        lastVerifiedAt: o.lastVerifiedAt ? new Date(o.lastVerifiedAt).toISOString() : null,
        closure: listingClosure({ ...o, availability }, today),
      })),
    ),
  });
}

async function addDeadlinesRecord(
  tx: UserTx,
  today: string,
  nextId: NextId,
  records: AdvisorRecord[],
): Promise<void> {
  const until = addDaysIso(today, 30);
  const rows = await tx
    .select({
      title: userDeadlines.title,
      dueDate: userDeadlines.dueDate,
      schoolName: lawSchools.name,
    })
    .from(userDeadlines)
    .leftJoin(lawSchools, eq(lawSchools.id, userDeadlines.lawSchoolId))
    .where(and(gte(userDeadlines.dueDate, today), lte(userDeadlines.dueDate, until)))
    .limit(30);
  records.push({
    id: nextId(),
    kind: "your_data",
    label: "Your deadlines in the next 30 days",
    text: upcomingDeadlinesText(rows, today, until),
  });
}

async function addChecklistRecord(
  tx: UserTx,
  schoolIds: string[],
  nextId: NextId,
  records: AdvisorRecord[],
): Promise<void> {
  const open = await tx
    .select({
      title: applicationChecklistItems.title,
      status: applicationChecklistItems.status,
      school: lawSchools.name,
    })
    .from(applicationChecklistItems)
    .innerJoin(applications, eq(applications.id, applicationChecklistItems.applicationId))
    .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
    .where(
      and(
        inArray(applications.lawSchoolId, schoolIds),
        inArray(applicationChecklistItems.status, ["not_started", "in_progress", "ready"]),
      ),
    );
  if (open.length) {
    records.push({
      id: nextId(),
      kind: "your_data",
      label: "Your open checklist items",
      text: open.map((o) => `${o.school}: ${o.title} (${o.status.replace("_", " ")})`).join("; "),
    });
  }
}

async function buildRecords(
  userId: string,
  slugs: string[],
  include: Include,
  today: string,
): Promise<AdvisorRecord[]> {
  const { includeScores } = include;
  const percentiles: SchoolPercentiles[] = [];
  const records: AdvisorRecord[] = [];
  const db = getDb();
  const schools = slugs.length
    ? await db
        .select({ id: lawSchools.id, slug: lawSchools.slug, name: lawSchools.name })
        .from(lawSchools)
        .where(inArray(lawSchools.slug, slugs))
    : [];
  let n = 1;
  const nextId: NextId = () => `R${n++}`;
  for (const s of schools) {
    await addSchoolRecords(db, s, nextId, records, percentiles);
  }
  await withUserScope(userId, async (tx) => {
    if (includeScores) await addScoreRecords(tx, percentiles, nextId, records);
    if (include.includeLsat) await addLsatRecord(tx, today, nextId, records);
    if (include.includeOpportunities) await addOpportunitiesRecord(tx, today, nextId, records);
    if (include.includeDeadlines) await addDeadlinesRecord(tx, today, nextId, records);
    const schoolIds = schools.map((s) => s.id);
    if (schoolIds.length) await addChecklistRecord(tx, schoolIds, nextId, records);
  });
  return records;
}

const SYSTEM = `You are PreLaw Advisor's research assistant for prospective law students.
Rules you must follow:
- Use ONLY the numbered records provided. Cite every fact with its record id in square brackets, e.g. [R1].
- If the records do not contain the answer, say so plainly and suggest where the student could check (the school's official admissions site, LSAC). Never fill gaps from memory.
- Never state or estimate an admission probability or chance. Published percentiles describe past entering classes only.
- Never invent school policies, deadlines, essay prompts, scholarship amounts or requirements.
- Each record is labeled as published official data, student-entered data, or calculated by PreLaw Advisor. Say which kind a fact is when it matters. Calculated records are arithmetic on the other records, not predictions.
- Practice LSAT scores are not official scores. Never treat them as official.
- Do not give legal advice. Be concise (under 250 words), neutral, and do not declare a "best" school.
${UNTRUSTED_CONTENT_RULE}`;

function usageOutcome(review: { ok: boolean } | null): "answered" | "withheld" | "failed" {
  if (!review) return "failed";
  return review.ok ? "answered" : "withheld";
}

export async function askAdvisor(
  input: z.input<typeof schema>,
): Promise<ActionResult<AdvisorAnswer>> {
  const user = await getSessionUser();
  if (!user) return fail("Sign in to use the advisor.", "unauthenticated");
  const p = schema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid question.", "invalid");
  const limit = await consumeRateLimit(`advisor:${user.id}`, { window: 3600, max: 30 });
  if (!limit.allowed)
    return fail(
      `You've reached the hourly limit. Try again in ${Math.ceil((limit.retryAfter ?? 60) / 60)} minutes.`,
      "rate_limited",
    );
  const records = await buildRecords(user.id, p.data.schools, p.data, todayIn());

  if (!advisorConfigured()) {
    return ok({
      answer: records.length
        ? "The AI explanation is not enabled on this deployment, so here are the verified records that answer questions about the schools you selected. Each is shown exactly as published or as you entered it."
        : "Select one or more schools, or include some of your own records, so the advisor has something to show.",
      generated: false,
      model: null,
      records,
    });
  }
  // Default is a model available on the AI Gateway free tier (no paid credits required).
  const model = process.env.AI_MODEL || "google/gemini-2.5-flash";
  let recorded = false;
  try {
    const { generateText } = await import("ai");
    const { text, usage, providerMetadata } = await generateText({
      model,
      system: SYSTEM,
      prompt: advisorPrompt(
        records.map((r) => ({
          id: r.id,
          kindLabel: RECORD_KIND_PROMPT[r.kind],
          label: r.label,
          text: r.text,
        })),
        p.data.question,
      ),
      // Reasoning models spend part of this budget before answering.
      maxOutputTokens: 2048,
      temperature: 0.2,
      abortSignal: AbortSignal.timeout(45_000),
      // Tagged so the gateway's spend report can separate advisor answers from other use.
      providerOptions: { gateway: { tags: ["advisor"] } },
    });
    const review = text.trim()
      ? reviewAnswer(
          text,
          records.map((r) => r.id),
        )
      : null;
    recorded = true;
    await recordAdvisorUsage({
      model,
      outcome: usageOutcome(review),
      inputTokens: tokenCount(usage?.inputTokens),
      outputTokens: tokenCount(usage?.outputTokens),
      ...gatewayUsageFacts(providerMetadata),
    });
    if (!review) throw new Error("empty model response");
    if (!review.ok) {
      console.warn("Advisor answer withheld", review.reasons.join("; "));
      return ok({ answer: WITHHELD_ANSWER, generated: false, model, records });
    }
    return ok({ answer: text.trim(), generated: true, model, records });
  } catch (err) {
    console.error("Advisor generation failed", err instanceof Error ? err.message : "unknown");
    // A call the gateway refused or that timed out is still a use worth counting.
    if (!recorded)
      await recordAdvisorUsage({
        model,
        outcome: "failed",
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
        generationId: null,
      });
    return ok({
      answer:
        "The AI explanation is temporarily unavailable. The verified records below still answer most factual questions.",
      generated: false,
      model: null,
      records,
    });
  }
}
