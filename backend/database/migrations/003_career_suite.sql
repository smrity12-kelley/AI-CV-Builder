CREATE TABLE IF NOT EXISTS career_roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_resume_id UUID REFERENCES resumes(id) ON DELETE SET NULL,
  target_role VARCHAR(160) NOT NULL,
  job_description TEXT NOT NULL,
  analysis JSONB NOT NULL,
  missing_skills JSONB NOT NULL,
  tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS career_roadmaps_user_created_idx ON career_roadmaps(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_resume_id UUID REFERENCES resumes(id) ON DELETE SET NULL,
  target_role VARCHAR(160) NOT NULL,
  job_description TEXT NOT NULL,
  questions JSONB NOT NULL,
  answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  feedback JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS interview_sessions_user_created_idx ON interview_sessions(user_id, created_at DESC);
