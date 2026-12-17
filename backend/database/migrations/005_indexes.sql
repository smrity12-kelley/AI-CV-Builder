-- 005: additive indexes (no data changes)
-- 1) Case-insensitive email uniqueness, matching the LOWER(email) lookup in auth.js login.
--    Registration already lowercases emails, so existing rows should not conflict.
--    If this fails, find conflicts first with:
--    SELECT LOWER(email), COUNT(*) FROM users GROUP BY 1 HAVING COUNT(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key ON users (LOWER(email));

-- 2) Indexes on foreign-key columns that had none (speeds up joins and ON DELETE checks).
CREATE INDEX IF NOT EXISTS ats_analyses_source_resume_idx ON ats_analyses(source_resume_id);
CREATE INDEX IF NOT EXISTS ats_tailored_versions_analysis_idx ON ats_tailored_versions(analysis_id);
CREATE INDEX IF NOT EXISTS ats_tailored_versions_resume_idx ON ats_tailored_versions(resume_id);
CREATE INDEX IF NOT EXISTS career_roadmaps_source_resume_idx ON career_roadmaps(source_resume_id);
CREATE INDEX IF NOT EXISTS interview_sessions_source_resume_idx ON interview_sessions(source_resume_id);
CREATE INDEX IF NOT EXISTS creation_projects_template_idx ON creation_projects(template_id);
CREATE INDEX IF NOT EXISTS creation_projects_category_idx ON creation_projects(category_slug);
