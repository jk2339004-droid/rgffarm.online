-- Cloudflare D1 Schema for RGF Royal Goat Farm
-- Pure non-expression B-tree indexes so SQLite/D1 always uses index lookups (zero LOWER() full-table scans).
-- All email/id normalization is performed in JavaScript before writing & querying.

CREATE TABLE IF NOT EXISTS rgf_members (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL DEFAULT 'Member',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  updated_at_ms INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rgf_members_email ON rgf_members (email);
CREATE INDEX IF NOT EXISTS idx_rgf_members_phone ON rgf_members (phone);
CREATE INDEX IF NOT EXISTS idx_rgf_members_updated_at ON rgf_members (updated_at_ms DESC);

CREATE TABLE IF NOT EXISTS rgf_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'deposit',
  status TEXT NOT NULL DEFAULT 'pending',
  amount REAL NOT NULL DEFAULT 0,
  date_label TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  updated_at_ms INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rgf_requests_user_id ON rgf_requests (user_id, updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rgf_requests_status ON rgf_requests (status, updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rgf_requests_updated_at ON rgf_requests (updated_at_ms DESC);

CREATE TABLE IF NOT EXISTS rgf_orders (
  order_id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created',
  amount REAL NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_rgf_orders_user_id ON rgf_orders (user_id, created_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rgf_orders_request_id ON rgf_orders (request_id);
CREATE INDEX IF NOT EXISTS idx_rgf_orders_created_at ON rgf_orders (created_at_ms DESC);

CREATE TABLE IF NOT EXISTS rgf_support_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sender TEXT NOT NULL DEFAULT 'user',
  read_by_admin INTEGER NOT NULL DEFAULT 0,
  read_by_user INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL DEFAULT '{}',
  created_at_ms INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rgf_support_user_id ON rgf_support_messages (user_id, created_at_ms ASC);
CREATE INDEX IF NOT EXISTS idx_rgf_support_created_at ON rgf_support_messages (created_at_ms ASC);

CREATE TABLE IF NOT EXISTS rgf_app_store (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL DEFAULT '{}',
  updated_at_ms INTEGER NOT NULL DEFAULT 0
);
