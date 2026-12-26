CREATE TABLE IF NOT EXISTS completed_orders (
  player TEXT NOT NULL CHECK (player IN ('jj', 'doudou')),
  lesson TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('food', 'words')),
  order_number INTEGER NOT NULL CHECK (order_number >= 0),
  completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (player, lesson, mode, order_number)
) WITHOUT ROWID;
