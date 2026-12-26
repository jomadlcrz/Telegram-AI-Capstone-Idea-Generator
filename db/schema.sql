PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS telegram_users (
  user_id INTEGER PRIMARY KEY,
  last_generation_at INTEGER,
  daily_count INTEGER NOT NULL DEFAULT 0,
  daily_reset_date TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS processed_updates (
  update_id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pending_inputs (
  user_id INTEGER PRIMARY KEY REFERENCES telegram_users(user_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('custom_tech', 'refine')),
  ind_idx INTEGER,
  type_idx INTEGER,
  idea_text TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS generated_ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES telegram_users(user_id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  industry TEXT NOT NULL,
  project_type TEXT NOT NULL,
  tech_stack TEXT NOT NULL,
  title TEXT NOT NULL,
  body_text TEXT NOT NULL,
  is_saved INTEGER NOT NULL DEFAULT 0 CHECK (is_saved IN (0, 1)),
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_processed_updates_created_at
  ON processed_updates(created_at);

CREATE INDEX IF NOT EXISTS idx_generated_ideas_user_created
  ON generated_ideas(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generated_ideas_user_saved
  ON generated_ideas(user_id, is_saved, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generated_ideas_created
  ON generated_ideas(created_at DESC);
