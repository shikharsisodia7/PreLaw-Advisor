-- Admissions contact details (2026-12). Additive only; no existing row is changed.
--
-- law_schools.admissions_email: the J.D. admissions office's email address, as printed on the
-- school's own admissions pages. The admissions crawl proposes it as a candidate change and it is
-- published only after review, like law_schools.financial_aid_url (which already exists). The
-- source page and review date live on the approving candidate_changes / record_revisions rows.
-- The check keeps the value a single, lower-case address with no surrounding text.
ALTER TABLE law_schools ADD COLUMN admissions_email text;
--> statement-breakpoint
ALTER TABLE law_schools ADD CONSTRAINT law_schools_admissions_email_format CHECK (
  admissions_email IS NULL
  OR (admissions_email = lower(admissions_email)
      AND admissions_email ~ '^[a-z0-9._%+''-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$')
);
