import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { isIsoDate, shortDate } from "@/lib/lsat/dates";
import { journalFromForm, one, qs } from "@/lib/lsat/form";
import { recurringCategories } from "@/lib/lsat/stats";
import {
  categoryLabel,
  MISTAKE_KEYS,
  MISTAKE_TYPES,
  mistakeLabel,
  SECTION_LABELS,
  SECTION_SHORT,
  SECTION_TYPES,
} from "@/lib/lsat/taxonomy";
import {
  deleteJournalEntry,
  saveJournalEntry,
  setJournalReviewDate,
  setJournalReviewed,
} from "@/server/actions/lsat";
import { backWith, str } from "@/server/forms";
import { loadAttempts, loadJournal } from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { Badge } from "@/components/ui/badge";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { FilterBox, KeyFigure, KeyFigures, NoQuestionTextNote } from "@/components/lsat/bits";
import {
  attemptOptionLabel,
  CategoryOptions,
  JournalFields,
} from "@/components/lsat/journal-fields";

export const metadata: Metadata = { title: "Wrong-answer journal" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

/** Return to the journal keeping the student's filters. */
function back(fd: FormData) {
  const ret = str(fd, "return");
  return ret.startsWith("/lsat/journal") ? ret : "/lsat/journal";
}

async function onAdd(fd: FormData) {
  "use server";
  backWith("/lsat/journal", await saveJournalEntry(journalFromForm(fd)), "Entry added.");
}
async function onEdit(fd: FormData) {
  "use server";
  backWith(back(fd), await saveJournalEntry(journalFromForm(fd, str(fd, "id"))), "Entry updated.");
}
async function onReviewed(fd: FormData) {
  "use server";
  const reviewed = str(fd, "reviewed") === "1";
  backWith(
    back(fd),
    await setJournalReviewed({ id: str(fd, "id"), reviewed }),
    reviewed ? "Marked as reviewed." : "Marked as not reviewed.",
  );
}
async function onReviewDate(fd: FormData) {
  "use server";
  const date = str(fd, "reviewOn");
  backWith(
    back(fd),
    await setJournalReviewDate({ id: str(fd, "id"), reviewOn: date || null }),
    date ? "Review date set." : "Review date cleared.",
  );
}
async function onDelete(fd: FormData) {
  "use server";
  backWith(back(fd), await deleteJournalEntry(str(fd, "id")), "Entry deleted.");
}

export default async function JournalPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await requireUser("/lsat/journal");
  const today = todayIn();
  const f = {
    section: (SECTION_TYPES as readonly string[]).includes(one(sp.section) ?? "")
      ? one(sp.section)!
      : "",
    category: (one(sp.category) ?? "").slice(0, 40),
    mistake: MISTAKE_KEYS.has(one(sp.mistake) ?? "") ? one(sp.mistake)! : "",
    reviewed: one(sp.reviewed) === "yes" ? "yes" : one(sp.reviewed) === "no" ? "no" : "",
    from: isIsoDate(one(sp.from)) ? one(sp.from)! : "",
    to: isIsoDate(one(sp.to)) ? one(sp.to)! : "",
    q: (one(sp.q) ?? "").trim().slice(0, 100),
    due: one(sp.due) === "1",
  } as const;
  const filtering = !!(
    f.section ||
    f.category ||
    f.mistake ||
    f.reviewed ||
    f.from ||
    f.to ||
    f.q ||
    f.due
  );
  const returnTo = `/lsat/journal${qs({ ...f, due: f.due ? "1" : null })}`;

  const [{ entries, all }, attempts] = await Promise.all([
    loadJournal(
      user.id,
      {
        section: f.section || null,
        category: f.category || null,
        mistake: f.mistake || null,
        reviewed: f.reviewed || null,
        from: f.from || null,
        to: f.to || null,
        q: f.q || null,
        due: f.due,
      },
      today,
    ),
    loadAttempts(user.id),
  ]);
  const options = [...attempts].reverse();
  const attemptById = new Map(attempts.map((a) => [a.id, a]));
  const recurring = recurringCategories(all);
  const unreviewed = all.filter((e) => !e.reviewed).length;
  const dueCount = all.filter((e) => !e.reviewed && e.reviewOn && e.reviewOn <= today).length;

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="LSAT Center"
        title="Wrong-answer journal"
        description="Log the questions you missed in your own words, spot patterns and schedule a second look."
        actions={<ButtonLink href="#add">Add an entry</ButtonLink>}
      />
      <FlashMessage sp={sp} />
      <NoQuestionTextNote />

      <KeyFigures label="Journal summary">
        <KeyFigure label="Entries" source="journal" value={all.length} sub="All sections" />
        <KeyFigure
          label="Not yet reviewed"
          value={unreviewed}
          sub={
            unreviewed ? (
              <Link href="/lsat/journal?reviewed=no" className="link">
                Show them
              </Link>
            ) : (
              "Nothing waiting"
            )
          }
        />
        <KeyFigure
          label="Due for review"
          value={dueCount}
          sub={
            dueCount ? (
              <Link href="/lsat/journal?due=1&reviewed=no" className="link">
                Review now
              </Link>
            ) : (
              "Review date reached"
            )
          }
        />
        <KeyFigure
          label="Reviewed"
          value={all.length - unreviewed}
          sub={
            all.length
              ? `${Math.round(((all.length - unreviewed) / all.length) * 100)}% of entries`
              : "No entries yet"
          }
        />
      </KeyFigures>

      <section aria-labelledby="journal-summary-h">
        <div>
          <h2 id="journal-summary-h" className="t-h3">
            Recurring patterns
          </h2>
          <p className="t-meta">
            Question types and reasons logged at least twice, across all entries.
          </p>
          {recurring.categories.length || recurring.mistakes.length ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <DataTable caption="Question types" className="[&_table]:min-w-0">
                <thead>
                  <tr>
                    <Th>Question type</Th>
                    <Th className="text-right">Entries</Th>
                  </tr>
                </thead>
                <tbody>
                  {recurring.categories.slice(0, 8).map((r) => (
                    <tr key={`${r.section}-${r.key}`}>
                      <Td>
                        <Link
                          href={`/lsat/journal${qs({ section: r.section, category: r.key })}`}
                          className="link"
                        >
                          {categoryLabel(r.key)}
                        </Link>{" "}
                        <span className="text-fg-muted text-xs">({SECTION_SHORT[r.section!]})</span>
                      </Td>
                      <TdNum>{r.count}</TdNum>
                    </tr>
                  ))}
                  {!recurring.categories.length ? (
                    <tr>
                      <Td colSpan={2} className="text-fg-muted">
                        None yet
                      </Td>
                    </tr>
                  ) : null}
                </tbody>
              </DataTable>
              <DataTable caption="Reasons for the miss" className="[&_table]:min-w-0">
                <thead>
                  <tr>
                    <Th>Reason</Th>
                    <Th className="text-right">Entries</Th>
                  </tr>
                </thead>
                <tbody>
                  {recurring.mistakes.slice(0, 8).map((r) => (
                    <tr key={r.key}>
                      <Td>
                        <Link href={`/lsat/journal${qs({ mistake: r.key })}`} className="link">
                          {mistakeLabel(r.key)}
                        </Link>
                      </Td>
                      <TdNum>{r.count}</TdNum>
                    </tr>
                  ))}
                  {!recurring.mistakes.length ? (
                    <tr>
                      <Td colSpan={2} className="text-fg-muted">
                        None yet
                      </Td>
                    </tr>
                  ) : null}
                </tbody>
              </DataTable>
            </div>
          ) : (
            <p className="text-fg-muted mt-3 text-sm">
              Patterns appear once a category or mistake type has been logged at least twice.
            </p>
          )}
        </div>
      </section>

      <WorkspaceSection
        id="entries"
        title="Entries"
        description={filtering ? `${entries.length} matching` : `${all.length} in total`}
      >
        {all.length ? (
          <FilterBox>
            <form
              method="get"
              aria-label="Filter journal entries"
              className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:items-end"
            >
              <Field label="Search" htmlFor="j-q" className="col-span-2">
                <Input
                  id="j-q"
                  name="q"
                  type="search"
                  maxLength={100}
                  defaultValue={f.q}
                  placeholder="Your notes or test name"
                />
              </Field>
              <Field label="Section" htmlFor="j-section">
                <Select id="j-section" name="section" defaultValue={f.section}>
                  <option value="">All</option>
                  {SECTION_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {SECTION_LABELS[s]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Question type" htmlFor="j-cat">
                <Select id="j-cat" name="category" defaultValue={f.category}>
                  <CategoryOptions />
                </Select>
              </Field>
              <Field label="Reason" htmlFor="j-mistake">
                <Select id="j-mistake" name="mistake" defaultValue={f.mistake}>
                  <option value="">All</option>
                  {MISTAKE_TYPES.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Reviewed" htmlFor="j-rev">
                <Select id="j-rev" name="reviewed" defaultValue={f.reviewed}>
                  <option value="">All</option>
                  <option value="no">Not reviewed</option>
                  <option value="yes">Reviewed</option>
                </Select>
              </Field>
              <Field label="From" htmlFor="j-from">
                <Input id="j-from" name="from" type="date" defaultValue={f.from} />
              </Field>
              <Field label="To" htmlFor="j-to">
                <Input id="j-to" name="to" type="date" defaultValue={f.to} />
              </Field>
              <div className="col-span-2 flex flex-wrap items-center gap-3 sm:col-span-4">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="due"
                    value="1"
                    defaultChecked={f.due}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  Only entries due for review
                </label>
                <button type="submit" className={buttonClass("secondary", "sm")}>
                  Apply filters
                </button>
                {filtering ? (
                  <Link href="/lsat/journal" className={buttonClass("ghost", "sm")}>
                    Clear
                  </Link>
                ) : null}
              </div>
            </form>
          </FilterBox>
        ) : null}

        {all.length === 0 ? (
          <EmptyState
            title="No journal entries yet"
            action={<ButtonLink href="#add">Add an entry</ButtonLink>}
          >
            After a practice test, record each missed question: which test and question, the kind of
            question, what went wrong and what you will do differently.
          </EmptyState>
        ) : entries.length === 0 ? (
          <EmptyState
            title="No entries match these filters"
            action={
              <ButtonLink href="/lsat/journal" variant="secondary">
                Clear filters
              </ButtonLink>
            }
          />
        ) : (
          <ol className="border-border divide-border divide-y rounded-lg border">
            {entries.map((e) => {
              const att = e.testScoreId ? attemptById.get(e.testScoreId) : undefined;
              const isDue = !e.reviewed && e.reviewOn && e.reviewOn <= today;
              return (
                <li key={e.id} className="px-4 py-4 sm:px-5">
                  <article aria-labelledby={`je-${e.id}`}>
                    <div className="grid gap-x-6 gap-y-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_10.5rem]">
                      <div className="min-w-0">
                        <h3 id={`je-${e.id}`} className="font-sans text-[0.9375rem] font-bold">
                          {SECTION_LABELS[e.sectionType]}
                          {e.questionNumber ? `, question ${e.questionNumber}` : ""}
                        </h3>
                        <p className="t-meta mt-0.5">
                          {shortDate(e.entryDate)}
                          {att ? (
                            <>
                              {" · "}
                              <Link href={`/lsat/scores/${att.id}`} className="link">
                                {attemptOptionLabel(att)}
                              </Link>
                            </>
                          ) : e.testName ? (
                            ` · ${e.testName}`
                          ) : null}
                        </p>
                      </div>
                      <dl className="contents text-sm">
                        <div className="min-w-0">
                          <dt className="t-eyebrow text-fg-muted text-[0.625rem]">Question type</dt>
                          <dd className="mt-0.5">{categoryLabel(e.questionCategory)}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="t-eyebrow text-fg-muted text-[0.625rem]">Reason</dt>
                          <dd className="mt-0.5">{mistakeLabel(e.mistakeType)}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="t-eyebrow text-fg-muted text-[0.625rem]">Review status</dt>
                          <dd className="mt-1 flex flex-wrap gap-1.5">
                            {e.reviewed ? (
                              <Badge tone="success">Reviewed</Badge>
                            ) : isDue ? (
                              <Badge tone="warning">Review due</Badge>
                            ) : (
                              <Badge tone="neutral">Not reviewed</Badge>
                            )}
                            {e.reviewOn && !e.reviewed ? (
                              <span className="t-meta w-full">
                                {isDue ? "Due" : "Planned"} {shortDate(e.reviewOn)}
                              </span>
                            ) : null}
                          </dd>
                        </div>
                      </dl>
                    </div>
                    {e.whyChosen || e.correctReasoning || e.lesson ? (
                      <details className="group mt-3">
                        <summary className="text-primary cursor-pointer text-sm font-semibold">
                          Your notes
                        </summary>
                        <dl className="bg-surface-muted mt-2 grid gap-3 rounded-md px-4 py-3 text-sm sm:grid-cols-3">
                          {(
                            [
                              ["Why I chose it", e.whyChosen],
                              ["Why the right answer is right", e.correctReasoning],
                              ["Lesson", e.lesson],
                            ] as const
                          )
                            .filter(([, v]) => v)
                            .map(([k, v]) => (
                              <div key={k}>
                                <dt className="text-fg-muted text-xs font-semibold">{k}</dt>
                                <dd className="mt-0.5 whitespace-pre-wrap">{v}</dd>
                              </div>
                            ))}
                        </dl>
                      </details>
                    ) : null}
                    <div className="border-border mt-3 flex flex-wrap items-end gap-x-3 gap-y-2 border-t pt-3">
                      <form action={onReviewed}>
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="return" value={returnTo} />
                        <input type="hidden" name="reviewed" value={e.reviewed ? "0" : "1"} />
                        <SubmitButton variant="secondary" size="sm" pendingText="Saving…">
                          {e.reviewed ? "Mark not reviewed" : "Mark reviewed"}
                        </SubmitButton>
                      </form>
                      <form action={onReviewDate} className="flex items-end gap-2">
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="return" value={returnTo} />
                        <label className="sr-only" htmlFor={`rd-${e.id}`}>
                          Review date for this entry
                        </label>
                        <Input
                          id={`rd-${e.id}`}
                          name="reviewOn"
                          type="date"
                          className="h-8 w-40"
                          defaultValue={e.reviewOn ?? ""}
                        />
                        <SubmitButton variant="ghost" size="sm">
                          Set review date
                        </SubmitButton>
                      </form>
                      <form action={onDelete} className="ml-auto">
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="return" value={returnTo} />
                        <ConfirmSubmit variant="ghost" message="Delete this journal entry?">
                          Delete
                        </ConfirmSubmit>
                      </form>
                    </div>
                    <details className="mt-2">
                      <summary className="text-primary cursor-pointer text-sm font-semibold">
                        Edit entry
                      </summary>
                      <form action={onEdit} className="mt-3 space-y-3">
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="return" value={returnTo} />
                        <JournalFields
                          e={e}
                          prefix={`je-${e.id}`}
                          attempts={options}
                          today={today}
                        />
                        <SubmitButton variant="secondary" size="sm">
                          Save entry
                        </SubmitButton>
                      </form>
                    </details>
                  </article>
                </li>
              );
            })}
          </ol>
        )}
        {entries.length >= 500 ? (
          <p className="text-fg-muted mt-3 text-xs">
            Showing the 500 most recent matching entries.
          </p>
        ) : null}
      </WorkspaceSection>

      <WorkspaceSection
        id="add"
        title="Add an entry"
        description="Record the test, question number, question type and the reason you missed it, in your own words."
      >
        <FilterBox className="mb-0 sm:p-5">
          <form action={onAdd} className="space-y-4">
            <JournalFields prefix="new-entry" attempts={options} today={today} />
            <NoQuestionTextNote />
            <SubmitButton>Save entry</SubmitButton>
          </form>
        </FilterBox>
      </WorkspaceSection>
    </div>
  );
}
