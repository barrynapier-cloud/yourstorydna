-- App v37: Google OAuth Reader Accounts, Cloud Genome Sync, Public DNA Passports (/u/<handle>), Real Friends & Book Inbox
CREATE TABLE IF NOT EXISTS site_users (
  id text PRIMARY KEY,
  google_sub text UNIQUE NOT NULL,
  email text UNIQUE NOT NULL,
  handle text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT 'Reader',
  picture text NOT NULL DEFAULT '',
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_public boolean NOT NULL DEFAULT true,
  blocked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS site_users_handle_lower_idx ON site_users (lower(handle));

CREATE TABLE IF NOT EXISTS site_user_sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_user_sessions_user_idx ON site_user_sessions (user_id);
CREATE INDEX IF NOT EXISTS site_user_sessions_exp_idx ON site_user_sessions (expires_at);

CREATE TABLE IF NOT EXISTS site_friends (
  user_id text NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
  friend_id text NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

CREATE INDEX IF NOT EXISTS site_friends_friend_idx ON site_friends (friend_id);

CREATE TABLE IF NOT EXISTS site_inbox (
  id bigserial PRIMARY KEY,
  from_user_id text NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
  to_user_id text NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
  book_id text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  dismissed boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS site_inbox_to_idx ON site_inbox (to_user_id, dismissed, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON site_users, site_user_sessions, site_friends, site_inbox TO site_api;
GRANT USAGE, SELECT ON SEQUENCE site_inbox_id_seq TO site_api;
