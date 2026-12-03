CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT DEFAULT CURRENT_TIMESTAMP,
  type TEXT, visitor TEXT, session TEXT, is_returning INTEGER,
  path TEXT, referrer TEXT, utm TEXT,
  ip TEXT, country TEXT, region TEXT, city TEXT, asn TEXT, org TEXT,
  lang TEXT, tz TEXT, screen TEXT, viewport TEXT, dpr REAL, touch INTEGER,
  dark INTEGER, reduced_motion INTEGER, platform TEXT, mobile INTEGER,
  cores INTEGER, memory REAL, net TEXT, ua TEXT, browser TEXT,
  seconds INTEGER, scroll INTEGER
);
CREATE INDEX IF NOT EXISTS idx_visits_ts ON visits(ts);
