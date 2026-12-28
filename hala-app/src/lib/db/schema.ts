export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','admin')),
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (lower(email));
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
-- עמודות שנוספו בהמשך; ADD COLUMN IF NOT EXISTS לא נוגע בנתונים קיימים
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_used_at TEXT;
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
-- ניסיונות התחברות להגבלת קצב (נמחקים אחרי יום)
CREATE TABLE IF NOT EXISTS login_attempts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_email ON login_attempts(email, created_at);
CREATE INDEX IF NOT EXISTS login_attempts_ip ON login_attempts(ip, created_at);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  type TEXT NOT NULL CHECK (type IN ('lost','found')),
  category TEXT NOT NULL,
  color TEXT NOT NULL,
  description TEXT NOT NULL,
  location TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','verifying','coordinating','returned','suspended','cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_lookup ON reports(type, status, category);
CREATE TABLE IF NOT EXISTS report_photos (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL UNIQUE REFERENCES reports(id),
  filename TEXT NOT NULL,
  mime TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  lost_id TEXT NOT NULL REFERENCES reports(id),
  found_id TEXT NOT NULL REFERENCES reports(id),
  score INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  relevant INTEGER,
  created_at TEXT NOT NULL,
  UNIQUE (lost_id, found_id)
);
CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY,
  lost_id TEXT NOT NULL REFERENCES reports(id),
  found_id TEXT NOT NULL REFERENCES reports(id),
  claimant_id TEXT NOT NULL REFERENCES users(id),
  details TEXT NOT NULL,
  extra_details TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','disputed','approved','completed','rejected','withdrawn')),
  created_at TEXT NOT NULL,
  approved_at TEXT,
  handed_at TEXT,
  received_at TEXT,
  UNIQUE (found_id, claimant_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_winner_per_found
  ON claims(found_id) WHERE status IN ('approved','completed');
CREATE UNIQUE INDEX IF NOT EXISTS one_active_claim_per_lost
  ON claims(lost_id) WHERE status IN ('pending','disputed','approved','completed');
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL REFERENCES claims(id),
  sender_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  href TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, read);
CREATE TABLE IF NOT EXISTS ratings (
  claim_id TEXT NOT NULL REFERENCES claims(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  created_at TEXT NOT NULL,
  PRIMARY KEY (claim_id, user_id)
);
CREATE TABLE IF NOT EXISTS status_events (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`;
