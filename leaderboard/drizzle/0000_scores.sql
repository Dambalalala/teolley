CREATE TABLE scores (
  board TEXT NOT NULL,
  player_id TEXT NOT NULL,
  username TEXT NOT NULL,
  name_key TEXT NOT NULL,
  best_score INTEGER NOT NULL CHECK (best_score > 0),
  reached_at INTEGER NOT NULL,
  PRIMARY KEY (board, player_id),
  UNIQUE (board, name_key)
);
--> statement-breakpoint
CREATE INDEX scores_ranking ON scores (board, best_score DESC, reached_at, player_id);
