CREATE TABLE score_runs (
  board TEXT NOT NULL,
  player_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score > 0),
  finished_at INTEGER NOT NULL,
  PRIMARY KEY (board, player_id, run_id),
  FOREIGN KEY (board, player_id) REFERENCES scores (board, player_id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX score_runs_recent ON score_runs (board, player_id, finished_at DESC, run_id DESC);
