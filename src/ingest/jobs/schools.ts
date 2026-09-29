import { desc, eq, sql } from "drizzle-orm";
import { accreditationRecords, lawSchoolAliases, lawSchools } from "@/db/schema";
import { stateName } from "@/lib/geo";
import {
  fetchIndividual509Pdf,
  fetchSchoolList,
  individual509Url,
  type DisclosureSchool,
} from "../aba/api";
import {
  COUNCIL_LIST_BASE,
  COUNCIL_PAGES,
  assignEntries,
  htmlToLines,
  matchByTokens,
  nameTokens,
  parseAlphabeticalList,
  parseCouncilLinks,
  parseDistanceJdList,
  parsePartTimeList,
  PARSER_VERSION_COUNCIL_LIST,
  type CouncilEntry,
} from "../aba/councilList";
import { fetchCouncilPage } from "../aba/councilFetch";
import {
  parseIdentity,
  pdfText,
  PARSER_VERSION_IDENTITY,
  type SchoolIdentity,
} from "../aba/parseIdentity";
import { locateFromHtml, PARSER_VERSION_LOCATE, type SiteLocation } from "../aba/locate";
import { politeFetch } from "../http";
import { naturalOrderName, normalizeSchoolName, slugify } from "../normalize";
import { SOURCES } from "../sources";
import {
  applyRecord,
  ensureDataSource,
  fetchFailureToError,
  recordError,
  saveSnapshot,
  type RunContext,
} from "../store";
import { validUrl } from "../validate";

export type SchoolsJobOptions = {
  year?: number;
  school?: string;
  councilHtmlDir?: string;
  browser?: boolean;
};

/** Schools on the Council list that do not confer the J.D. and are therefore out of scope. */
const NON_JD_LIST_ENTRIES = [/judge advocate general/i];

export async function latestYearWithSchools(kind: "509" | "employment" | "bar", start: number) {
  for (let y = start; y >= start - 4; y--) {
    const { result, schools } = await fetchSchoolList(kind, y);
    if (result.ok && schools.length > 0) return { year: y, schools, result };
  }
  return null;
}

type YearApproved = { fullName: string; year: number };

function parseYearApproved(lines: string[]): YearApproved[] {
  const out: YearApproved[] = [];
  let year: number | null = null;
  for (const l of lines) {
    if (/^\d{4}$/.test(l)) {
      year = Number(l);
      continue;
    }
    if (/^\d{4}-\d{4}$/.test(l)) continue;
    if (
      year &&
      /(law|school|college|university)/i.test(l) &&
      l.length < 200 &&
      !/^(Note|Council|Legal Education)/i.test(l)
    ) {
      out.push({
        fullName: l
          .replace(/\s*\((provisional|previously[^)]*|formerly[^)]*|name changed[^)]*)\)\s*/gi, " ")
          .trim(),
        year,
      });
    }
  }
  return out;
}

export async function runSchoolsJob(ctx: RunContext, opts: SchoolsJobOptions = {}) {
  const { db } = ctx;
  const src509 = await ensureDataSource(db, SOURCES.aba509);
  const srcCouncil = await ensureDataSource(db, SOURCES.abaCouncilList);

  // 1. Current disclosure school list (every ABA-approved school files a 509 report).
  const latest = await latestYearWithSchools("509", opts.year ?? new Date().getFullYear());
  if (!latest) {
    await recordError(ctx, {
      stage: "fetch",
      code: "no_school_list",
      message: "Could not retrieve any ABA 509 school list",
    });
    return { schools: 0 };
  }
  ctx.log(`ABA 509 school list: ${latest.schools.length} schools for report year ${latest.year}`);
  if (latest.result.ok) {
    await saveSnapshot(ctx, {
      dataSourceId: src509,
      fetched: latest.result,
      title: `ABA 509 school list (${latest.year})`,
      effectiveYear: latest.year,
      parserVersion: PARSER_VERSION_IDENTITY,
    });
  }

  // 2. Council lists.
  const council: Partial<
    Record<
      "alphabetical" | "partTime" | "distanceJd" | "yearApproved",
      { lines: string[]; snapshotId: string | null; html: string }
    >
  > = {};
  const pages = { ...COUNCIL_PAGES, yearApproved: `${COUNCIL_LIST_BASE}/year-approved/` };
  for (const [k, url] of Object.entries(pages) as [keyof typeof council, string][]) {
    const res = await fetchCouncilPage(url, {
      htmlDir: opts.councilHtmlDir,
      allowBrowser: opts.browser,
    });
    if (!res.ok) {
      await recordError(ctx, {
        stage: "fetch",
        code: "council_list_unavailable",
        message: res.message,
        sourceUrl: url,
      });
      continue;
    }
    const snapshotId = await saveSnapshot(ctx, {
      dataSourceId: srcCouncil,
      fetched: res.page,
      title: `ABA Council-approved law schools — ${k} (via ${res.via})`,
      parserVersion: PARSER_VERSION_COUNCIL_LIST,
    });
    const html = res.page.body.toString("utf8");
    council[k] = { lines: htmlToLines(html), snapshotId, html };
  }

  let entries: CouncilEntry[] = [];
  if (council.alphabetical) {
    try {
      entries = parseAlphabeticalList(council.alphabetical.lines);
      ctx.log(`Council alphabetical list: ${entries.length} entries`);
    } catch (err) {
      await recordError(ctx, {
        stage: "parse",
        code: "council_list_layout",
        message: String(err),
        sourceUrl: pages.alphabetical,
      });
    }
  }
  const councilLinks = council.alphabetical
    ? parseCouncilLinks(council.alphabetical.html)
    : new Map<string, string>();
  let partTime: string[] | null = null;
  if (council.partTime) {
    try {
      partTime = parsePartTimeList(council.partTime.lines);
      ctx.log(`Part-time program list: ${partTime.length} entries`);
    } catch (err) {
      await recordError(ctx, {
        stage: "parse",
        code: "part_time_layout",
        message: String(err),
        sourceUrl: pages.partTime,
      });
    }
  }
  let distance: ReturnType<typeof parseDistanceJdList> | null = null;
  if (council.distanceJd) {
    try {
      distance = parseDistanceJdList(council.distanceJd.lines);
      ctx.log(`Distance-education J.D. list: ${distance.length} entries`);
    } catch (err) {
      await recordError(ctx, {
        stage: "parse",
        code: "distance_layout",
        message: String(err),
        sourceUrl: pages.distanceJd,
      });
    }
  }
  const yearApproved = council.yearApproved ? parseYearApproved(council.yearApproved.lines) : [];

  // 3. Identity from each school's official 509 report.
  const filter = opts.school?.toLowerCase();
  const targets = latest.schools.filter(
    (s) =>
      !filter ||
      String(s.schoolCode) === filter ||
      s.schoolName.toLowerCase().includes(filter) ||
      slugify(s.schoolName).includes(filter),
  );
  const identities = new Map<
    number,
    { identity: SchoolIdentity | null; snapshotId: string | null }
  >();
  for (const s of targets) {
    const res = await fetchIndividual509Pdf(s.schoolCode, latest.year);
    if (!res.ok) {
      await recordError(ctx, { ...fetchFailureToError(res), code: `identity_${res.code}` });
      identities.set(s.schoolCode, { identity: null, snapshotId: null });
      continue;
    }
    let identity: SchoolIdentity | null = null;
    try {
      identity = parseIdentity(await pdfText(res.body));
    } catch (err) {
      await recordError(ctx, {
        stage: "parse",
        code: "identity_pdf",
        message: String(err),
        sourceUrl: individual509Url(s.schoolCode, latest.year),
      });
    }
    if (!identity) {
      await recordError(ctx, {
        stage: "parse",
        code: "identity_header",
        message: `Unrecognised 509 header for ${s.schoolName}`,
        sourceUrl: res.url,
      });
    }
    let snapshotId = await saveSnapshot(ctx, {
      dataSourceId: src509,
      fetched: res,
      title: `${identity?.officialName ?? s.schoolName} — ${latest.year} Standard 509 Information Report`,
      effectiveYear: latest.year,
      parserVersion: PARSER_VERSION_IDENTITY,
    });
    // Some reports print only a PO box. Fall back to the prior year's official report for
    // the location, never to a guess.
    if (identity && !identity.city) {
      for (let back = 1; back <= 3 && !identity.city; back++) {
        const prior = await fetchIndividual509Pdf(s.schoolCode, latest.year - back);
        if (!prior.ok) continue;
        let pi: SchoolIdentity | null = null;
        try {
          pi = parseIdentity(await pdfText(prior.body));
        } catch {
          pi = null;
        }
        if (pi?.city && pi.state) {
          identity = {
            ...identity,
            streetAddress: pi.streetAddress,
            city: pi.city,
            state: pi.state,
            postalCode: pi.postalCode,
          };
          snapshotId =
            (await saveSnapshot(ctx, {
              dataSourceId: src509,
              fetched: prior,
              title: `${pi.officialName} — ${latest.year - back} Standard 509 Information Report (address)`,
              effectiveYear: latest.year - back,
              parserVersion: PARSER_VERSION_IDENTITY,
            })) ?? snapshotId;
        }
      }
      // No recent report prints a city: the school's own site is resolved after the upsert.
    }
    identities.set(s.schoolCode, { identity, snapshotId });
  }

  // 4. Match Council entries to disclosure schools (name tokens + approval year).
  const candidates = latest.schools.map((s) => ({
    key: s.schoolCode,
    names: [s.schoolName, identities.get(s.schoolCode)?.identity?.officialName ?? ""].filter(
      Boolean,
    ),
    approvalYear: identities.get(s.schoolCode)?.identity?.approvalYear ?? null,
  }));
  const jdEntries = entries.filter((e) => !NON_JD_LIST_ENTRIES.some((re) => re.test(e.listName)));
  const assigned = assignEntries(
    jdEntries.map((e) => ({ name: e.listName, approvalYear: e.approvalYear })),
    candidates,
  );
  const entryByCode = new Map<number, CouncilEntry>();
  const unmatchedEntries: CouncilEntry[] = [];
  jdEntries.forEach((e, i) => {
    const code = assigned.get(i);
    if (code === undefined) unmatchedEntries.push(e);
    else entryByCode.set(code, e);
  });
  ctx.log(
    `Matched ${entryByCode.size} Council entries to disclosure schools; ${unmatchedEntries.length} unmatched`,
  );

  // Secondary lists: only disclosure schools that are on the Council list are eligible.
  const listed = candidates.filter((c) => entryByCode.has(c.key));
  const partTimeCodes = new Set<number>();
  if (partTime) {
    const a = assignEntries(
      partTime.map((name) => ({ name })),
      listed,
    );
    partTime.forEach((name, i) => {
      const code = a.get(i);
      if (code !== undefined) partTimeCodes.add(code);
    });
    const missed = partTime.filter((_, i) => !a.has(i));
    for (const name of missed) {
      const listOnly = unmatchedEntries.some((e) =>
        nameTokens(name).includes(nameTokens(e.listName)[0] ?? "\u0000"),
      );
      if (!listOnly) {
        await recordError(ctx, {
          stage: "match",
          code: "part_time_unmatched",
          message: `Part-time list entry not matched: ${name}`,
          sourceUrl: pages.partTime,
        });
      }
    }
  }
  const distanceCodes = new Set<number>();
  if (distance) {
    const unique = [...new Map(distance.map((d) => [d.name, d])).values()];
    const a = assignEntries(
      unique.map((d) => ({ name: d.name })),
      listed,
      0.6,
    );
    for (const [i, d] of unique.entries()) {
      const code = a.get(i);
      if (code !== undefined) distanceCodes.add(code);
      else
        await recordError(ctx, {
          stage: "match",
          code: "distance_unmatched",
          message: `Distance-education entry not matched: ${d.name}`,
          sourceUrl: pages.distanceJd,
        });
    }
  }

  // 5. Upsert disclosure schools.
  const usedSlugs = new Set(
    (await db.select({ slug: lawSchools.slug }).from(lawSchools)).map((r) => r.slug),
  );
  let upserted = 0;
  for (const s of targets) {
    const idn = identities.get(s.schoolCode);
    const entry = entryByCode.get(s.schoolCode) ?? null;
    const existing = (
      await db.select().from(lawSchools).where(eq(lawSchools.abaSchoolCode, s.schoolCode))
    )[0];
    const identity = idn?.identity ?? null;
    // A few reports print the school's name in list order ("X, University of").
    const name = naturalOrderName(
      identity?.officialName ?? existing?.name ?? naturalOrderName(s.schoolName),
    );
    const councilSite = entry ? (councilLinks.get(entry.listName) ?? null) : null;
    let slug = existing?.slug;
    if (!slug) {
      slug = slugify(name);
      if (usedSlugs.has(slug)) slug = slugify(`${name} ${identity?.state ?? s.schoolCode}`);
      usedSlugs.add(slug);
    }
    const status =
      entry?.status ??
      existing?.accreditationStatus ??
      (identity?.provisional ? "aba_provisional" : "aba_approved");
    const values: Record<string, unknown> = {
      slug,
      name,
      abaListName: entry?.listName ?? existing?.abaListName ?? null,
      abaDisclosureName: s.schoolName,
      accreditationStatus: status,
      directoryStatus:
        entries.length === 0
          ? (existing?.directoryStatus ?? "active")
          : entry
            ? "active"
            : "needs_review",
      approvalYear: entry?.approvalYear ?? identity?.approvalYear ?? existing?.approvalYear ?? null,
    };
    if (identity) {
      Object.assign(values, {
        streetAddress: identity.streetAddress,
        city: identity.city,
        state: identity.state,
        postalCode: identity.postalCode,
        phone: identity.phone,
        websiteUrl: identity.websiteUrl ?? existing?.websiteUrl ?? councilSite,
      });
      // A report with no city must not erase a location established from another source.
      if (!identity.city && existing?.city) {
        values.city = existing.city;
        values.state = existing.state;
        values.postalCode = existing.postalCode;
      }
    }
    if (partTime) values.offersPartTime = partTimeCodes.has(s.schoolCode);
    if (distance) values.offersDistanceJd = distanceCodes.has(s.schoolCode);

    const res = await applyRecord(ctx, {
      table: lawSchools,
      tableName: "law_schools",
      key: { abaSchoolCode: s.schoolCode },
      values,
      lawSchoolId: existing?.id ?? null,
      snapshotId: idn?.snapshotId ?? null,
      provenance: false,
      checks: [validUrl("website_url", identity?.websiteUrl)],
    });
    const lawSchoolId = res.id ?? existing?.id;
    if (!lawSchoolId || ctx.dryRun) continue;
    upserted++;
    if (!values.city && values.websiteUrl) {
      const located = await locateOnSchoolSite(ctx, {
        lawSchoolId,
        name,
        website: String(values.websiteUrl),
        abaStreet: identity?.streetAddress ?? existing?.streetAddress ?? null,
        key: { abaSchoolCode: s.schoolCode },
      });
      if (!located) {
        await recordError(ctx, {
          stage: "parse",
          code: "identity_no_city",
          message: `No city/state on recent 509 reports for ${name}, and none could be read unambiguously from ${String(values.websiteUrl)}`,
          lawSchoolId,
          sourceUrl: String(values.websiteUrl),
        });
      }
    }

    // Snapshot pointers are bookkeeping, not facts: update without change tracking.
    await db
      .update(lawSchools)
      .set({
        identitySnapshotId: idn?.snapshotId ?? existing?.identitySnapshotId ?? null,
        listSnapshotId: council.alphabetical?.snapshotId ?? existing?.listSnapshotId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(lawSchools.id, lawSchoolId));

    await recordAccreditation(
      ctx,
      lawSchoolId,
      status,
      entry,
      council.alphabetical?.snapshotId ?? idn?.snapshotId ?? null,
    );
    const aliases: [string, string][] = [
      [s.schoolName, "aba_disclosures"],
      [name, "aba_509_report"],
      ...(entry ? ([[entry.listName, "aba_council_list"]] as [string, string][]) : []),
    ];
    for (const [alias, source] of aliases) await addAlias(ctx, lawSchoolId, alias, source);
  }

  // 6. Council-listed schools with no disclosure record yet (e.g. newly provisionally approved).
  const listOnly: string[] = [];
  // A school that has stopped filing (a teach-out) still has earlier reports: they hold its
  // ABA school code and its last published address.
  const earlier: { year: number; schools: DisclosureSchool[] }[] = [];
  if (!filter && unmatchedEntries.length) {
    const current = new Set(latest.schools.map((s) => s.schoolCode));
    for (let y = latest.year - 1; y >= latest.year - 4; y--) {
      const list = await fetchSchoolList("509", y);
      if (list.result.ok)
        earlier.push({ year: y, schools: list.schools.filter((s) => !current.has(s.schoolCode)) });
    }
  }
  if (!filter) {
    for (const e of unmatchedEntries) {
      const full = yearApproved.find(
        (y) =>
          y.year === e.approvalYear &&
          nameTokens(e.listName).every((t) => nameTokens(y.fullName).includes(t)),
      );
      const name = full?.fullName ?? e.listName;
      const existing = (
        await db
          .select()
          .from(lawSchools)
          // Matched by list name alone: a school that stopped filing keeps the ABA code of
          // its last report, and must still be found here on the next run.
          .where(eq(lawSchools.abaListName, e.listName))
      )[0];
      let slug = existing?.slug ?? slugify(name);
      if (!existing && usedSlugs.has(slug)) slug = slugify(`${name} ${e.approvalYear ?? ""}`);
      usedSlugs.add(slug);
      const site = councilLinks.get(e.listName) ?? existing?.websiteUrl ?? null;
      const res = await applyRecord(ctx, {
        table: lawSchools,
        tableName: "law_schools",
        key: existing ? { id: existing.id } : { abaListName: e.listName, abaSchoolCode: null },
        values: {
          slug,
          name,
          accreditationStatus: e.status,
          directoryStatus: "active",
          approvalYear: e.approvalYear,
          ...(site ? { websiteUrl: site } : {}),
        },
        lawSchoolId: existing?.id ?? null,
        snapshotId: council.alphabetical?.snapshotId ?? null,
        provenance: false,
      });
      listOnly.push(name);
      if (res.id && !ctx.dryRun && !existing?.abaSchoolCode) {
        await attachEarlierReport(ctx, res.id, e, name, earlier, src509);
      }
      if (res.id && !ctx.dryRun) {
        await db
          .update(lawSchools)
          .set({ listSnapshotId: council.alphabetical?.snapshotId ?? null, updatedAt: new Date() })
          .where(eq(lawSchools.id, res.id));
        await recordAccreditation(
          ctx,
          res.id,
          e.status,
          e,
          council.alphabetical?.snapshotId ?? null,
        );
        await addAlias(ctx, res.id, e.listName, "aba_council_list");
        if (full) await addAlias(ctx, res.id, full.fullName, "aba_council_year_approved");
        const now = (
          await db.select().from(lawSchools).where(eq(lawSchools.id, res.id)).limit(1)
        )[0];
        if (site && !now?.city) {
          await locateOnSchoolSite(ctx, {
            lawSchoolId: res.id,
            name,
            website: site,
            abaStreet: now?.streetAddress ?? null,
            key: { id: res.id },
          });
        }
      }
    }
    if (listOnly.length)
      ctx.log(`Council-listed schools without an ABA disclosure record: ${listOnly.join("; ")}`);
  }

  if (!ctx.dryRun) await refreshSearchText(ctx);
  return {
    reportYear: latest.year,
    disclosureSchools: latest.schools.length,
    councilEntries: entries.length,
    matched: entryByCode.size,
    listOnly,
    upserted,
  };
}

/**
 * Give a Council-only school the identity printed on the last 509 report it filed: its ABA
 * school code (which links its historical disclosures) and its published address.
 */
async function attachEarlierReport(
  ctx: RunContext,
  lawSchoolId: string,
  entry: CouncilEntry,
  name: string,
  earlier: { year: number; schools: DisclosureSchool[] }[],
  src509: string,
) {
  for (const { year, schools } of earlier) {
    const match = matchByTokens(
      name,
      schools.map((s) => ({ key: s.schoolCode, names: [s.schoolName] })),
      { minScore: 0.8 },
    );
    if (!match) continue;
    const taken = (
      await ctx.db.select().from(lawSchools).where(eq(lawSchools.abaSchoolCode, match.key))
    )[0];
    if (taken && taken.id !== lawSchoolId) return;
    const pdf = await fetchIndividual509Pdf(match.key, year);
    if (!pdf.ok) continue;
    let identity: SchoolIdentity | null = null;
    try {
      identity = parseIdentity(await pdfText(pdf.body));
    } catch {
      identity = null;
    }
    if (!identity) continue;
    const snapshotId = await saveSnapshot(ctx, {
      dataSourceId: src509,
      fetched: pdf,
      title: `${identity.officialName} — ${year} Standard 509 Information Report (last filed)`,
      lawSchoolId,
      effectiveYear: year,
      parserVersion: PARSER_VERSION_IDENTITY,
    });
    const disclosureName = schools.find((s) => s.schoolCode === match.key)?.schoolName ?? null;
    await applyRecord(ctx, {
      table: lawSchools,
      tableName: "law_schools",
      key: { id: lawSchoolId },
      values: {
        abaSchoolCode: match.key,
        abaDisclosureName: disclosureName,
        streetAddress: identity.streetAddress,
        city: identity.city,
        state: identity.state,
        postalCode: identity.postalCode,
        phone: identity.phone,
      },
      lawSchoolId,
      snapshotId,
      provenance: false,
      parserVersion: PARSER_VERSION_IDENTITY,
      evidence: `Last 509 report filed (${year}) for Council list entry “${entry.listName}”`,
      checks: [validUrl("website_url", identity.websiteUrl)],
    });
    await ctx.db
      .update(lawSchools)
      .set({ identitySnapshotId: snapshotId, updatedAt: new Date() })
      .where(eq(lawSchools.id, lawSchoolId));
    if (disclosureName) await addAlias(ctx, lawSchoolId, disclosureName, "aba_disclosures");
    ctx.log(`${name}: identity taken from its ${year} 509 report (school code ${match.key})`);
    return;
  }
}

/**
 * Resolve a school's city and state from its own website. A location anchored by the street
 * address on the ABA report is applied directly; one read only from page markup goes to
 * review, because nothing independent ties it to this school.
 */
async function locateOnSchoolSite(
  ctx: RunContext,
  a: {
    lawSchoolId: string;
    name: string;
    website: string;
    abaStreet: string | null;
    key: Record<string, unknown>;
  },
): Promise<SiteLocation | null> {
  const res = await politeFetch(a.website, {
    accept: /html/i,
    respectRobots: true,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 4_000_000,
    cache: true,
  });
  if (!res.ok) {
    await recordError(ctx, {
      stage: "fetch",
      code: `location_${res.code}`,
      message: res.message,
      lawSchoolId: a.lawSchoolId,
      sourceUrl: a.website,
      httpStatus: res.status,
    });
    return null;
  }
  const loc = locateFromHtml(res.body.toString("utf8"), a.abaStreet);
  if (!loc) return null;
  const srcSite = await ensureDataSource(ctx.db, SOURCES.schoolWebsite);
  const snapshotId = await saveSnapshot(ctx, {
    dataSourceId: srcSite,
    fetched: res,
    title: `${a.name} — official website (location)`,
    lawSchoolId: a.lawSchoolId,
    parserVersion: PARSER_VERSION_LOCATE,
  });
  const anchored = loc.method === "anchored_street";
  await applyRecord(ctx, {
    table: lawSchools,
    tableName: "law_schools",
    key: a.key,
    values: {
      city: loc.city,
      state: loc.state,
      ...(loc.postalCode ? { postalCode: loc.postalCode } : {}),
      ...(loc.streetAddress && !a.abaStreet ? { streetAddress: loc.streetAddress } : {}),
    },
    lawSchoolId: a.lawSchoolId,
    snapshotId,
    provenance: false,
    parserVersion: PARSER_VERSION_LOCATE,
    confidence: anchored ? 0.95 : 0.7,
    evidence: `${loc.evidence} — ${res.finalUrl}`,
    checks: [
      {
        rule: "location_anchored_to_aba_street_address",
        passed: anchored,
        message: anchored
          ? undefined
          : "Read from page markup only; no ABA street address ties it to this school",
      },
    ],
  });
  return loc;
}

async function recordAccreditation(
  ctx: RunContext,
  lawSchoolId: string,
  status: CouncilEntry["status"] | "state_accredited" | "unaccredited" | "closed",
  entry: CouncilEntry | null,
  snapshotId: string | null,
) {
  const last = (
    await ctx.db
      .select({ status: accreditationRecords.status })
      .from(accreditationRecords)
      .where(eq(accreditationRecords.lawSchoolId, lawSchoolId))
      .orderBy(desc(accreditationRecords.observedAt))
      .limit(1)
  )[0];
  if (last?.status === status) return;
  await ctx.db.insert(accreditationRecords).values({
    lawSchoolId,
    status,
    authority: "ABA Council of the Section of Legal Education and Admissions to the Bar",
    approvalYear: entry?.approvalYear ?? null,
    observedAt: new Date(),
    notes: entry?.note ?? null,
    snapshotId,
    verificationStatus: "verified",
    verifiedAt: new Date(),
    parserVersion: PARSER_VERSION_COUNCIL_LIST,
    confidence: 1,
  });
}

async function addAlias(ctx: RunContext, lawSchoolId: string, alias: string, source: string) {
  const normalized = normalizeSchoolName(alias);
  if (!normalized) return;
  await ctx.db
    .insert(lawSchoolAliases)
    .values({ lawSchoolId, alias, normalized, source })
    .onConflictDoNothing();
}

/** Denormalized text used for full-text search (name, aliases, city, state). */
export async function refreshSearchText(ctx: RunContext) {
  const rows = await ctx.db
    .select({
      id: lawSchools.id,
      name: lawSchools.name,
      city: lawSchools.city,
      state: lawSchools.state,
    })
    .from(lawSchools);
  for (const r of rows) {
    const aliases = await ctx.db
      .select({ alias: lawSchoolAliases.alias })
      .from(lawSchoolAliases)
      .where(eq(lawSchoolAliases.lawSchoolId, r.id));
    const text = [r.name, ...aliases.map((a) => a.alias), r.city, r.state, stateName(r.state)]
      .filter(Boolean)
      .join(" ");
    await ctx.db.update(lawSchools).set({ searchText: text }).where(eq(lawSchools.id, r.id));
  }
  await ctx.db.execute(sql`analyze law_schools`);
}

export type { DisclosureSchool };
