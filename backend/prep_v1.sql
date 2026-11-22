-- Prep resources v1: pick resources from the hub's library to be a week's prep material. Safe to re-run.
-- Members see them under "Prep material" on that week of the Curriculum. Until it runs, the page shows the written
-- prep note as before and the admin "Prep resources" box says it needs this file.

CREATE TABLE IF NOT EXISTS week_resources (
  week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  added_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_id, resource_id)
);
CREATE INDEX IF NOT EXISTS idx_week_resources_week ON week_resources (week_id, position);
