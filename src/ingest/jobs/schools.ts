import { asciiLower, replaceSpaced } from "@/lib/linear-text";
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
        fullName: withoutNameNotes(l).trim(),
        year,
      });
    }
  }
  return out;
}

type LatestList = NonNullable<Awaited<ReturnType<typeof latestYearWithSchools>>>;
type CouncilKey = "alphabetical" | "partTime" | "distanceJd" | "yearApproved";
type CouncilPage = { lines: string[]; snapshotId: string | null; html: string };
type CouncilPages = Partial<Record<CouncilKey, CouncilPage>>;
type CouncilUrls = Record<CouncilKey, string>;
type Identity = { identity: SchoolIdentity | null; snapshotId: string | null };
type EarlierLists = { year: number; schools: DisclosureSchool[] }[];

/** Step 1: the current disclosure school list, or null (with an error recorded) when none. */
async function loadDisclosureList(
  ctx: RunContext,
  year: number | undefined,
  src509: string,
): Promise<LatestList | null> {
  const latest = await latestYearWithSchools("509", year ?? new Date().getFullYear());
  if (!latest) {
    await recordError(ctx, {
      stage: "fetch",
      code: "no_school_list",
      message: "Could not retrieve any ABA 509 school list",
    });
    return null;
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
  return latest;
}

/** Step 2: fetch and snapshot each Council list page, one at a time. */
async function fetchCouncilPages(
  ctx: RunContext,
  opts: SchoolsJobOptions,
  srcCouncil: string,
  pages: CouncilUrls,
): Promise<CouncilPages> {
  const council: CouncilPages = {};
  for (const [k, url] of Object.entries(pages) as [CouncilKey, string][]) {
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
  return council;
}

/**
 * Parse one fetched Council list. Returns null when the page was not fetched, or (with a
 * layout error recorded) when it could not be parsed.
 */
async function parseCouncilPage<T extends unknown[]>(
  ctx: RunContext,
  page: CouncilPage | undefined,
  parse: (lines: string[]) => T,
  report: { label: string; code: string; sourceUrl: string },
): Promise<T | null> {
  if (!page) return null;
  try {
    const parsed = parse(page.lines);
    ctx.log(`${report.label}: ${parsed.length} entries`);
    return parsed;
  } catch (err) {
    await recordError(ctx, {
      stage: "parse",
      code: report.code,
      message: String(err),
      sourceUrl: report.sourceUrl,
    });
    return null;
  }
}

/** Parse a 509 PDF's header, or null when the PDF cannot be read. */
async function readIdentityQuietly(body: Buffer): Promise<SchoolIdentity | null> {
  try {
    return parseIdentity(await pdfText(body));
  } catch {
    return null;
  }
}

/**
 * Some reports print only a PO box. Fall back to the prior years' official reports for the
 * location, never to a guess. Returns the identity with the address filled in (when found)
 * and the snapshot that supplied it.
 */
async function priorYearAddress(
  ctx: RunContext,
  s: DisclosureSchool,
  year: number,
  src509: string,
  found: { identity: SchoolIdentity; snapshotId: string | null },
): Promise<{ identity: SchoolIdentity; snapshotId: string | null }> {
  let { identity, snapshotId } = found;
  for (let back = 1; back <= 3 && !identity.city; back++) {
    const prior = await fetchIndividual509Pdf(s.schoolCode, year - back);
    if (!prior.ok) continue;
    const pi = await readIdentityQuietly(prior.body);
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
          title: `${pi.officialName} — ${year - back} Standard 509 Information Report (address)`,
          effectiveYear: year - back,
          parserVersion: PARSER_VERSION_IDENTITY,
        })) ?? snapshotId;
    }
  }
  return { identity, snapshotId };
}

/** Step 3: identity from one school's official 509 report. */
async function readSchoolIdentity(
  ctx: RunContext,
  s: DisclosureSchool,
  year: number,
  src509: string,
): Promise<Identity> {
  const res = await fetchIndividual509Pdf(s.schoolCode, year);
  if (!res.ok) {
    await recordError(ctx, { ...fetchFailureToError(res), code: `identity_${res.code}` });
    return { identity: null, snapshotId: null };
  }
  let identity: SchoolIdentity | null = null;
  try {
    identity = parseIdentity(await pdfText(res.body));
  } catch (err) {
    await recordError(ctx, {
      stage: "parse",
      code: "identity_pdf",
      message: String(err),
      sourceUrl: individual509Url(s.schoolCode, year),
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
  const snapshotId = await saveSnapshot(ctx, {
    dataSourceId: src509,
    fetched: res,
    title: `${identity?.officialName ?? s.schoolName} — ${year} Standard 509 Information Report`,
    effectiveYear: year,
    parserVersion: PARSER_VERSION_IDENTITY,
  });
  // No recent report prints a city: the school's own site is resolved after the upsert.
  if (identity && !identity.city)
    return priorYearAddress(ctx, s, year, src509, { identity, snapshotId });
  return { identity, snapshotId };
}

/** Step 4: match Council entries to disclosure schools (name tokens + approval year). */
function matchCouncilEntries(
  ctx: RunContext,
  schools: DisclosureSchool[],
  identities: Map<number, Identity>,
  entries: CouncilEntry[],
) {
  const candidates = schools.map((s) => ({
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
  return { candidates, entryByCode, unmatchedEntries };
}

type MatchCandidates = ReturnType<typeof matchCouncilEntries>["candidates"];

/** Disclosure schools on the part-time list. Unmatched names that are not list-only are errors. */
async function matchPartTime(
  ctx: RunContext,
  partTime: string[],
  listed: MatchCandidates,
  unmatchedEntries: CouncilEntry[],
  sourceUrl: string,
): Promise<Set<number>> {
  const partTimeCodes = new Set<number>();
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
        sourceUrl,
      });
    }
  }
  return partTimeCodes;
}

/** Disclosure schools on the distance-education J.D. list. Unmatched entries are errors. */
async function matchDistance(
  ctx: RunContext,
  distance: ReturnType<typeof parseDistanceJdList>,
  listed: MatchCandidates,
  sourceUrl: string,
): Promise<Set<number>> {
  const distanceCodes = new Set<number>();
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
        sourceUrl,
      });
  }
  return distanceCodes;
}

/** Match the part-time and distance-education lists, when fetched, in that order. */
async function matchSecondaryLists(
  ctx: RunContext,
  a: {
    partTime: string[] | null;
    distance: ReturnType<typeof parseDistanceJdList> | null;
    listed: MatchCandidates;
    unmatchedEntries: CouncilEntry[];
    pages: CouncilUrls;
  },
) {
  const partTimeCodes = a.partTime
    ? await matchPartTime(ctx, a.partTime, a.listed, a.unmatchedEntries, a.pages.partTime)
    : new Set<number>();
  const distanceCodes = a.distance
    ? await matchDistance(ctx, a.distance, a.listed, a.pages.distanceJd)
    : new Set<number>();
  return { partTimeCodes, distanceCodes };
}

/** Schools selected by `--school` (code, name or slug fragment), or all of them. */
function filterSchools(schools: DisclosureSchool[], filter: string | undefined) {
  return schools.filter(
    (s) =>
      !filter ||
      String(s.schoolCode) === filter ||
      s.schoolName.toLowerCase().includes(filter) ||
      slugify(s.schoolName).includes(filter),
  );
}

/** Everything step 5 needs to upsert one disclosure school. */
type UpsertContext = {
  identities: Map<number, Identity>;
  entryByCode: Map<number, CouncilEntry>;
  councilLinks: Map<string, string>;
  usedSlugs: Set<string>;
  councilEntryCount: number;
  partTime: string[] | null;
  partTimeCodes: Set<number>;
  distance: ReturnType<typeof parseDistanceJdList> | null;
  distanceCodes: Set<number>;
  listSnapshotId: string | null | undefined;
};

type ExistingSchool = typeof lawSchools.$inferSelect;

function disclosureSlug(
  existing: ExistingSchool | undefined,
  name: string,
  disambiguator: string | number,
  usedSlugs: Set<string>,
): string {
  let slug = existing?.slug;
  if (!slug) {
    slug = slugify(name);
    if (usedSlugs.has(slug)) slug = slugify(`${name} ${disambiguator}`);
    usedSlugs.add(slug);
  }
  return slug;
}

/**
 * Directory status: with no Council list this run, keep what is stored; otherwise a school on
 * the list is active and one missing from it needs review.
 */
function disclosureDirectoryStatus(
  councilEntryCount: number,
  entry: CouncilEntry | null,
  existing: ExistingSchool | undefined,
) {
  if (councilEntryCount === 0) return existing?.directoryStatus ?? "active";
  return entry ? "active" : "needs_review";
}

/** Apply the 509 report's address and contact details to the school's values. */
function applyIdentityValues(
  values: Record<string, unknown>,
  identity: SchoolIdentity,
  existing: ExistingSchool | undefined,
  websiteUrl: string | null,
) {
  Object.assign(values, {
    streetAddress: identity.streetAddress,
    city: identity.city,
    state: identity.state,
    postalCode: identity.postalCode,
    phone: identity.phone,
    websiteUrl,
  });
  // A report with no city must not erase a location established from another source.
  if (!identity.city && existing?.city) {
    values.city = existing.city;
    values.state = existing.state;
    values.postalCode = existing.postalCode;
  }
}

/** No recent report prints a city: try the school's own site, and record when that fails. */
async function locateMissingCity(
  ctx: RunContext,
  a: { lawSchoolId: string; name: string; website: string; abaStreet: string | null; code: number },
) {
  const located = await locateOnSchoolSite(ctx, {
    lawSchoolId: a.lawSchoolId,
    name: a.name,
    website: a.website,
    abaStreet: a.abaStreet,
    key: { abaSchoolCode: a.code },
  });
  if (!located) {
    await recordError(ctx, {
      stage: "parse",
      code: "identity_no_city",
      message: `No city/state on recent 509 reports for ${a.name}, and none could be read unambiguously from ${a.website}`,
      lawSchoolId: a.lawSchoolId,
      sourceUrl: a.website,
    });
  }
}

/** Step 5: upsert one disclosure school. Returns true when a row was written. */
async function upsertDisclosureSchool(
  ctx: RunContext,
  s: DisclosureSchool,
  u: UpsertContext,
): Promise<boolean> {
  const { db } = ctx;
  const idn = u.identities.get(s.schoolCode);
  const entry = u.entryByCode.get(s.schoolCode) ?? null;
  const existing = (
    await db.select().from(lawSchools).where(eq(lawSchools.abaSchoolCode, s.schoolCode))
  )[0];
  const identity = idn?.identity ?? null;
  // A few reports print the school's name in list order ("X, University of").
  const name = naturalOrderName(
    identity?.officialName ?? existing?.name ?? naturalOrderName(s.schoolName),
  );
  const councilSite = entry ? (u.councilLinks.get(entry.listName) ?? null) : null;
  const slug = disclosureSlug(existing, name, identity?.state ?? s.schoolCode, u.usedSlugs);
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
    directoryStatus: disclosureDirectoryStatus(u.councilEntryCount, entry, existing),
    approvalYear: entry?.approvalYear ?? identity?.approvalYear ?? existing?.approvalYear ?? null,
  };
  const websiteUrl = identity
    ? (identity.websiteUrl ?? existing?.websiteUrl ?? councilSite)
    : undefined;
  if (identity) applyIdentityValues(values, identity, existing, websiteUrl ?? null);
  if (u.partTime) values.offersPartTime = u.partTimeCodes.has(s.schoolCode);
  if (u.distance) values.offersDistanceJd = u.distanceCodes.has(s.schoolCode);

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
  if (!lawSchoolId || ctx.dryRun) return false;
  if (!values.city && websiteUrl) {
    await locateMissingCity(ctx, {
      lawSchoolId,
      name,
      website: websiteUrl,
      abaStreet: identity?.streetAddress ?? existing?.streetAddress ?? null,
      code: s.schoolCode,
    });
  }

  // Snapshot pointers are bookkeeping, not facts: update without change tracking.
  await db
    .update(lawSchools)
    .set({
      identitySnapshotId: idn?.snapshotId ?? existing?.identitySnapshotId ?? null,
      listSnapshotId: u.listSnapshotId ?? existing?.listSnapshotId ?? null,
      updatedAt: new Date(),
    })
    .where(eq(lawSchools.id, lawSchoolId));

  await recordAccreditation(
    ctx,
    lawSchoolId,
    status,
    entry,
    u.listSnapshotId ?? idn?.snapshotId ?? null,
  );
  const aliases: [string, string][] = [
    [s.schoolName, "aba_disclosures"],
    [name, "aba_509_report"],
    ...(entry ? ([[entry.listName, "aba_council_list"]] as [string, string][]) : []),
  ];
  for (const [alias, source] of aliases) await addAlias(ctx, lawSchoolId, alias, source);
  return true;
}

/**
 * A school that has stopped filing (a teach-out) still has earlier reports: they hold its
 * ABA school code and its last published address.
 */
async function fetchEarlierLists(latest: LatestList): Promise<EarlierLists> {
  const earlier: EarlierLists = [];
  const current = new Set(latest.schools.map((s) => s.schoolCode));
  for (let y = latest.year - 1; y >= latest.year - 4; y--) {
    const list = await fetchSchoolList("509", y);
    if (list.result.ok)
      earlier.push({ year: y, schools: list.schools.filter((s) => !current.has(s.schoolCode)) });
  }
  return earlier;
}

/** Everything step 6 needs to upsert one Council-only school. */
type ListOnlyContext = {
  yearApproved: YearApproved[];
  usedSlugs: Set<string>;
  councilLinks: Map<string, string>;
  listSnapshotId: string | null;
  earlier: EarlierLists;
  src509: string;
};

/** Record accreditation, aliases and (when missing) the location of a Council-only school. */
async function finishListOnlySchool(
  ctx: RunContext,
  id: string,
  e: CouncilEntry,
  found: { name: string; full: YearApproved | undefined; site: string | null },
  listSnapshotId: string | null,
) {
  const { db } = ctx;
  await db
    .update(lawSchools)
    .set({ listSnapshotId, updatedAt: new Date() })
    .where(eq(lawSchools.id, id));
  await recordAccreditation(ctx, id, e.status, e, listSnapshotId);
  await addAlias(ctx, id, e.listName, "aba_council_list");
  if (found.full) await addAlias(ctx, id, found.full.fullName, "aba_council_year_approved");
  const now = (await db.select().from(lawSchools).where(eq(lawSchools.id, id)).limit(1))[0];
  if (found.site && !now?.city) {
    await locateOnSchoolSite(ctx, {
      lawSchoolId: id,
      name: found.name,
      website: found.site,
      abaStreet: now?.streetAddress ?? null,
      key: { id },
    });
  }
}

/** Step 6: upsert one Council-listed school with no disclosure record. Returns its name. */
async function upsertListOnlySchool(
  ctx: RunContext,
  e: CouncilEntry,
  l: ListOnlyContext,
): Promise<string> {
  const { db } = ctx;
  const full = l.yearApproved.find(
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
  if (!existing && l.usedSlugs.has(slug)) slug = slugify(`${name} ${e.approvalYear ?? ""}`);
  l.usedSlugs.add(slug);
  const site = l.councilLinks.get(e.listName) ?? existing?.websiteUrl ?? null;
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
    snapshotId: l.listSnapshotId,
    provenance: false,
  });
  if (res.id && !ctx.dryRun && !existing?.abaSchoolCode) {
    await attachEarlierReport(ctx, res.id, e, name, l.earlier, l.src509);
  }
  if (res.id && !ctx.dryRun) {
    await finishListOnlySchool(ctx, res.id, e, { name, full, site }, l.listSnapshotId);
  }
  return name;
}

export async function runSchoolsJob(ctx: RunContext, opts: SchoolsJobOptions = {}) {
  const { db } = ctx;
  const src509 = await ensureDataSource(db, SOURCES.aba509);
  const srcCouncil = await ensureDataSource(db, SOURCES.abaCouncilList);

  // 1. Current disclosure school list (every ABA-approved school files a 509 report).
  const latest = await loadDisclosureList(ctx, opts.year, src509);
  if (!latest) return { schools: 0 };

  // 2. Council lists.
  const pages = { ...COUNCIL_PAGES, yearApproved: `${COUNCIL_LIST_BASE}/year-approved/` };
  const council = await fetchCouncilPages(ctx, opts, srcCouncil, pages);

  const entries: CouncilEntry[] =
    (await parseCouncilPage(ctx, council.alphabetical, parseAlphabeticalList, {
      label: "Council alphabetical list",
      code: "council_list_layout",
      sourceUrl: pages.alphabetical,
    })) ?? [];
  const councilLinks = council.alphabetical
    ? parseCouncilLinks(council.alphabetical.html)
    : new Map<string, string>();
  const partTime = await parseCouncilPage(ctx, council.partTime, parsePartTimeList, {
    label: "Part-time program list",
    code: "part_time_layout",
    sourceUrl: pages.partTime,
  });
  const distance = await parseCouncilPage(ctx, council.distanceJd, parseDistanceJdList, {
    label: "Distance-education J.D. list",
    code: "distance_layout",
    sourceUrl: pages.distanceJd,
  });
  const yearApproved = council.yearApproved ? parseYearApproved(council.yearApproved.lines) : [];

  // 3. Identity from each school's official 509 report.
  const filter = opts.school?.toLowerCase();
  const targets = filterSchools(latest.schools, filter);
  const identities = new Map<number, Identity>();
  for (const s of targets) {
    identities.set(s.schoolCode, await readSchoolIdentity(ctx, s, latest.year, src509));
  }

  // 4. Match Council entries to disclosure schools (name tokens + approval year).
  const { candidates, entryByCode, unmatchedEntries } = matchCouncilEntries(
    ctx,
    latest.schools,
    identities,
    entries,
  );

  // Secondary lists: only disclosure schools that are on the Council list are eligible.
  const listed = candidates.filter((c) => entryByCode.has(c.key));
  const { partTimeCodes, distanceCodes } = await matchSecondaryLists(ctx, {
    partTime,
    distance,
    listed,
    unmatchedEntries,
    pages,
  });

  // 5. Upsert disclosure schools.
  const usedSlugs = new Set(
    (await db.select({ slug: lawSchools.slug }).from(lawSchools)).map((r) => r.slug),
  );
  const upsert: UpsertContext = {
    identities,
    entryByCode,
    councilLinks,
    usedSlugs,
    councilEntryCount: entries.length,
    partTime,
    partTimeCodes,
    distance,
    distanceCodes,
    listSnapshotId: council.alphabetical?.snapshotId,
  };
  let upserted = 0;
  for (const s of targets) {
    if (await upsertDisclosureSchool(ctx, s, upsert)) upserted++;
  }

  // 6. Council-listed schools with no disclosure record yet (e.g. newly provisionally approved).
  const listOnly: string[] = [];
  const earlier = !filter && unmatchedEntries.length ? await fetchEarlierLists(latest) : [];
  if (!filter) {
    const listOnlyContext: ListOnlyContext = {
      yearApproved,
      usedSlugs,
      councilLinks,
      listSnapshotId: council.alphabetical?.snapshotId ?? null,
      earlier,
      src509,
    };
    for (const e of unmatchedEntries) {
      listOnly.push(await upsertListOnlySchool(ctx, e, listOnlyContext));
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

const NOTE_WORDS = ["previously", "formerly", "name changed"];

/**
 * `s.replace(/\s*\((provisional|previously[^)]*|formerly[^)]*|name changed[^)]*)\)\s*\/gi, " ")`:
 * a "(provisional)" or "(formerly …)" note and the space around it become one space.
 */
export function withoutNameNotes(s: string): string {
  let close = -1;
  return replaceSpaced(
    s,
    "(",
    (text, p) => {
      const after = asciiLower(text.slice(p + 1, p + 13));
      if (after === "provisional)") return p + 13;
      if (!NOTE_WORDS.some((w) => after.startsWith(w))) return -1;
      if (close <= p) close = text.indexOf(")", p + 1);
      return close < 0 ? -1 : close + 1;
    },
    " ",
  );
}
