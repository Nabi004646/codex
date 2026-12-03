CREATE TABLE IF NOT EXISTS search_windows (
  engine TEXT NOT NULL CHECK (engine IN ('google','bing')),
  end_day TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('reported','empty')),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (engine, end_day)
);

CREATE TABLE IF NOT EXISTS search_changes (
  shipped_day TEXT NOT NULL,
  path TEXT NOT NULL,
  note TEXT NOT NULL,
  PRIMARY KEY (shipped_day, path)
);

CREATE TABLE IF NOT EXISTS backlinks (
  source TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  context TEXT NOT NULL,
  instructions TEXT,
  submission TEXT NOT NULL DEFAULT 'unsubmitted'
    CHECK (submission IN ('unsubmitted','reserved','submitted','declined')),
  receipt TEXT,
  placement TEXT,
  target TEXT,
  link_state TEXT NOT NULL DEFAULT 'unknown'
    CHECK (link_state IN ('unknown','live','missing')),
  checked_at TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_observations (
  source TEXT NOT NULL,
  observed_day TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (source, observed_day)
);
