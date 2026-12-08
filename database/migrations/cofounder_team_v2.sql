-- Co-founder onboarding: the equity step is now a question with three answers instead of a tick box. Safe to run again.
ALTER TABLE cofounder_onboarding ADD COLUMN IF NOT EXISTS equity_talked VARCHAR(12);   -- agreed | discussed | not_yet
