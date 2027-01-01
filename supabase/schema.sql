-- Supabase (PostgreSQL) Schema for RGF Royal Goat Farm
-- Paste and run this ONCE in Supabase Dashboard > SQL Editor > New query > Run.
-- Safe to run multiple times (uses IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS public.rgf_members (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL DEFAULT 'Member',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rgf_members_lower_id ON public.rgf_members (LOWER(id));
CREATE INDEX IF NOT EXISTS idx_rgf_members_lower_email ON public.rgf_members (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_rgf_members_phone ON public.rgf_members (phone);
CREATE INDEX IF NOT EXISTS idx_rgf_members_updated ON public.rgf_members (updated_at_ms DESC);

CREATE TABLE IF NOT EXISTS public.rgf_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'deposit',
  status TEXT NOT NULL DEFAULT 'pending',
  amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  date_label TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rgf_requests_lower_user_id ON public.rgf_requests (LOWER(user_id));
CREATE INDEX IF NOT EXISTS idx_rgf_requests_status ON public.rgf_requests (status, updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rgf_requests_updated ON public.rgf_requests (updated_at_ms DESC);

CREATE TABLE IF NOT EXISTS public.rgf_orders (
  order_id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created',
  amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_rgf_orders_lower_user_id ON public.rgf_orders (LOWER(user_id));
CREATE INDEX IF NOT EXISTS idx_rgf_orders_request_id ON public.rgf_orders (request_id);
CREATE INDEX IF NOT EXISTS idx_rgf_orders_created ON public.rgf_orders (created_at_ms DESC);

CREATE TABLE IF NOT EXISTS public.rgf_support_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sender TEXT NOT NULL DEFAULT 'user',
  read_by_admin INTEGER NOT NULL DEFAULT 0,
  read_by_user INTEGER NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at_ms BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rgf_support_lower_user_id ON public.rgf_support_messages (LOWER(user_id), created_at_ms ASC);
CREATE INDEX IF NOT EXISTS idx_rgf_support_created ON public.rgf_support_messages (created_at_ms ASC);

CREATE TABLE IF NOT EXISTS public.rgf_app_store (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);

-- Enable Row Level Security (RLS) so public anon keys CANNOT read or write your data.
-- Your Cloudflare Worker uses the server-side SUPABASE_SERVICE_ROLE_KEY which bypasses RLS safely.
ALTER TABLE public.rgf_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rgf_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rgf_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rgf_support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rgf_app_store ENABLE ROW LEVEL SECURITY;
