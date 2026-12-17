CREATE TABLE IF NOT EXISTS ats_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_resume_id UUID REFERENCES resumes(id) ON DELETE SET NULL,
  source_resume_text TEXT NOT NULL,
  job_description TEXT NOT NULL,
  job_title VARCHAR(160) NOT NULL DEFAULT '',
  result JSONB NOT NULL,
  tailored_content JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ats_analyses_user_created_idx ON ats_analyses(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS ats_tailored_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID NOT NULL REFERENCES ats_analyses(id) ON DELETE CASCADE,
  resume_id UUID NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ats_tailored_versions_user_created_idx ON ats_tailored_versions(user_id, created_at DESC);
