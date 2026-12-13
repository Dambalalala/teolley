CREATE TABLE named_scores (
  board TEXT NOT NULL,
  name_key TEXT NOT NULL,
  username TEXT NOT NULL,
  best_score INTEGER NOT NULL CHECK (best_score > 0),
  reached_at INTEGER NOT NULL,
  PRIMARY KEY (board, name_key)
);
--> statement-breakpoint
CREATE TABLE named_runs (
  board TEXT NOT NULL,
  player_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  name_key TEXT NOT NULL,
  username TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score > 0),
  finished_at INTEGER NOT NULL,
  PRIMARY KEY (board, player_id, run_id)
);
--> statement-breakpoint
CREATE INDEX named_runs_recent ON named_runs (board, player_id, finished_at DESC, run_id DESC);
