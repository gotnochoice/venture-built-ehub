-- Library progress: a member marks a video as watched or a reading as read. Safe to run again.
CREATE TABLE IF NOT EXISTS resource_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, resource_id)
);
