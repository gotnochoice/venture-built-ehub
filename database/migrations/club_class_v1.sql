-- Club class v1: video lessons with questions and a summary, due dates, and automatic marking. A lesson is an
-- assignment with extra fields, so progress, the review queue and feedback all keep working. Safe to run again.
-- Until it runs, assignments work exactly as before.

ALTER TABLE assignments ADD COLUMN IF NOT EXISTS kind VARCHAR(10) NOT NULL DEFAULT 'task';      -- task | lesson
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS watch_minutes INT;                              -- length of the video; they cannot hand in before most of it has passed
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS questions JSONB;                                -- [{id,type:'choice'|'written',text,options?,correct?,minWords?}]
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS min_words INT DEFAULT 60;                       -- the summary
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS pass_mark INT DEFAULT 60;                       -- percent of the multiple-choice questions
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS auto_mark BOOLEAN NOT NULL DEFAULT TRUE;        -- false = an admin approves each one
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS opens_at TIMESTAMP;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS due_at TIMESTAMP;

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS answers JSONB;                                  -- {answers:{q1:2,q2:'...'}, summary:'...'}
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS score INT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS is_late BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS auto_marked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0;

-- When a student first opened a lesson (so "finish the video first" can be checked).
CREATE TABLE IF NOT EXISTS lesson_opens (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  first_opened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, assignment_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_due ON assignments (due_at);
