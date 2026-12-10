-- Two student-owned fields. Additive and nullable; existing rows are untouched.
-- applicant_profiles.goals: the student's own goals, kept apart from private notes. Like notes,
-- it is not an advisor sharing category and is never sent to the AI advisor.
-- recommenders.follow_up_on: the date the student plans to check in with a recommender.
-- Both tables already have owner-only RLS, which covers the new columns.
ALTER TABLE applicant_profiles ADD COLUMN IF NOT EXISTS goals text;
ALTER TABLE applicant_profiles DROP CONSTRAINT IF EXISTS profile_goals_len;
ALTER TABLE applicant_profiles ADD CONSTRAINT profile_goals_len
  CHECK (goals IS NULL OR char_length(goals) <= 2000);
ALTER TABLE recommenders ADD COLUMN IF NOT EXISTS follow_up_on date;
