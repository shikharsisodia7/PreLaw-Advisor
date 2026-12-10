-- Checklist items can be marked "waiting" (on a recommender, a registrar, a fee-waiver
-- decision). Additive: one enum value. The migrator runs in one transaction, and nothing in this
-- migration uses the new value, so ADD VALUE is safe here.
ALTER TYPE checklist_status ADD VALUE IF NOT EXISTS 'waiting' AFTER 'in_progress';
