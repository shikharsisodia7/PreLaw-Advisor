"use server";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  applicantProfiles,
  applicantTestScores,
  applicationChecklistItems,
  applications,
  lawSchools,
} from "@/db/schema";
import { currentCycle } from "@/lib/cycles";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { advisorConfigured } from "@/server/advisor-config";
import { type ActionResult, fail, ok } from "./result";

export type AdvisorRecord = {
  id: string;
  kind: "your_data" | "published";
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
});

type Dir = Record<string, string | number | null>;

async function buildRecords(
  userId: string,
  slugs: string[],
  includeScores: boolean,
): Promise<AdvisorRecord[]> {
  const records: AdvisorRecord[] = [];
  const db = getDb();
  const schools = slugs.length
    ? await db
        .select({ id: lawSchools.id, slug: lawSchools.slug, name: lawSchools.name })
        .from(lawSchools)
        .where(inArray(lawSchools.slug, slugs))
    : [];
  let n = 1;
  for (const s of schools) {
    const d = (await db.execute<Dir>(sql`select * from school_directory where id = ${s.id}`))
      .rows[0];
    const src = (
      await db.execute<{ title: string; url: string }>(sql`
        select ss.title, ss.url from admissions_statistics a join source_snapshots ss on ss.id = a.snapshot_id
        where a.law_school_id = ${s.id} and a.verification_status = 'verified' order by a.report_year desc limit 1`)
    ).rows[0];
    if (d) {
      const parts = [
        d.lsat_50 !== null
          ? `LSAT 25th/50th/75th: ${d.lsat_25}/${d.lsat_50}/${d.lsat_75} (entering class fall ${d.stats_year})`
          : "LSAT percentiles: not published",
        d.gpa_50 !== null
          ? `UGPA 25th/50th/75th: ${d.gpa_25}/${d.gpa_50}/${d.gpa_75}`
          : "GPA percentiles: not published",
        d.acceptance_rate !== null
          ? `acceptance rate ${d.acceptance_rate}% of ${d.applications} applications`
          : null,
        d.ft_resident_tuition !== null
          ? `full-time tuition ${d.tuition_year}: resident $${d.ft_resident_tuition}, nonresident $${d.ft_nonresident_tuition ?? "not reported"}`
          : d.ft_resident_per_credit !== null
            ? `full-time tuition ${d.tuition_year} is billed per credit: resident $${d.ft_resident_per_credit}/credit, nonresident $${d.ft_nonresident_per_credit ?? "not reported"}/credit`
            : "tuition: not published",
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
      records.push({
        id: `R${n++}`,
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
      id: `R${n++}`,
      kind: "published",
      label: `${s.name} — ${currentCycle().label} requirements`,
      text: reqs.length
        ? reqs.map((r) => `${r.label}: ${r.deadline_date}`).join("; ")
        : `No ${currentCycle().label} requirements or deadlines have been verified from the school's official site.`,
    });
  }
  await withUserScope(userId, async (tx) => {
    if (includeScores) {
      const p = (await tx.select().from(applicantProfiles).limit(1))[0];
      const scores = await tx
        .select()
        .from(applicantTestScores)
        .orderBy(desc(applicantTestScores.createdAt));
      const lsat = scores
        .filter((x) => x.test === "lsat" && x.lsatScore && !x.isPlanned)
        .map((x) => x.lsatScore!);
      records.push({
        id: `R${n++}`,
        kind: "your_data",
        label: "Your profile",
        text: [
          lsat.length ? `highest LSAT ${Math.max(...lsat)}` : "no LSAT recorded",
          p?.casGpa
            ? `CAS GPA ${p.casGpa}`
            : p?.selfReportedGpa
              ? `self-reported GPA ${p.selfReportedGpa}`
              : "no GPA recorded",
        ].join("; "),
      });
    }
    const schoolIds = schools.map((s) => s.id);
    if (schoolIds.length) {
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
          id: `R${n++}`,
          kind: "your_data",
          label: "Your open checklist items",
          text: open
            .map((o) => `${o.school}: ${o.title} (${o.status.replace("_", " ")})`)
            .join("; "),
        });
      }
    }
  });
  return records;
}

const SYSTEM = `You are PreLaw Advisor's research assistant for prospective law students.
Rules you must follow:
- Use ONLY the numbered records provided. Cite every fact with its record id in square brackets, e.g. [R1].
- If the records do not contain the answer, say so plainly and suggest where the student could check (the school's official admissions site, LSAC). Never fill gaps from memory.
- Never state or estimate an admission probability or chance. Published percentiles describe past entering classes only.
- Never invent school policies, deadlines, essay prompts, scholarship amounts or requirements.
- Distinguish the student's own data ("your data") from published school data.
- Do not give legal advice. Be concise (under 250 words), neutral, and do not declare a "best" school.`;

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
  const records = await buildRecords(user.id, p.data.schools, p.data.includeScores);

  if (!advisorConfigured()) {
    return ok({
      answer: records.length
        ? "The AI explanation is not enabled on this deployment, so here are the verified records that answer questions about the schools you selected. Each is shown exactly as published or as you entered it."
        : "Select one or more schools so the advisor can show their verified records.",
      generated: false,
      model: null,
      records,
    });
  }
  // Default is a model available on the AI Gateway free tier (no paid credits required).
  const model = process.env.AI_MODEL ?? "google/gemini-2.5-flash";
  try {
    const { generateText } = await import("ai");
    const context = records
      .map(
        (r) =>
          `[${r.id}] (${r.kind === "your_data" ? "student's own data" : "published school data"}) ${r.label}: ${r.text}`,
      )
      .join("\n");
    const { text } = await generateText({
      model,
      system: SYSTEM,
      prompt: `Records:\n${context || "(no records — no schools selected)"}\n\nStudent question: ${p.data.question}`,
      // Reasoning models spend part of this budget before answering.
      maxOutputTokens: 2048,
      temperature: 0.2,
      abortSignal: AbortSignal.timeout(45_000),
    });
    if (!text.trim()) throw new Error("empty model response");
    return ok({ answer: text.trim(), generated: true, model, records });
  } catch (err) {
    console.error("Advisor generation failed", err instanceof Error ? err.message : "unknown");
    return ok({
      answer:
        "The AI explanation is temporarily unavailable. The verified records below still answer most factual questions.",
      generated: false,
      model: null,
      records,
    });
  }
}
