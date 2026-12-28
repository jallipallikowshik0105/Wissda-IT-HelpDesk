-- =============================================================================
-- Wissda IT Help Desk - Supabase PostgreSQL Schema
-- Run this in your Supabase Dashboard -> SQL Editor
-- =============================================================================

-- Enable UUID generation if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. App configuration (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.app_config (
  id              SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  th              DOUBLE PRECISION NOT NULL DEFAULT 0.7,
  days            INTEGER NOT NULL DEFAULT 2 CHECK (days BETWEEN 1 AND 14),
  auto_assign     BOOLEAN NOT NULL DEFAULT TRUE,
  pause_sla       BOOLEAN NOT NULL DEFAULT TRUE,
  thanks_close    BOOLEAN NOT NULL DEFAULT TRUE,
  ig_auto         BOOLEAN NOT NULL DEFAULT TRUE,
  ig_no           BOOLEAN NOT NULL DEFAULT TRUE,
  link_replies    BOOLEAN NOT NULL DEFAULT TRUE,
  down_mode       TEXT NOT NULL DEFAULT 'none' CHECK (down_mode IN ('none', 'primary', 'both')),
  sla             JSONB NOT NULL DEFAULT '{"Critical":4,"High":8,"Moderate":48,"Low":120}'::jsonb,
  techs           JSONB NOT NULL DEFAULT '{"Priya Nair":true,"Arjun Mehta":true,"Daniel Okafor":true,"Sofia Reyes":true,"Kavya Iyer":true}'::jsonb,
  open_line       TEXT NOT NULL DEFAULT 'We received your incident.',
  fix_head        TEXT NOT NULL DEFAULT 'Suggested quick fix',
  close_note      TEXT NOT NULL DEFAULT E'If this fixed it, you don''t need to do anything. We''ll close the incident in {days} days.\nStill stuck? Reply to this email and a technician will take over.',
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Prototype clock & counters metadata (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.app_meta (
  id              SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  sim_now         BIGINT NOT NULL,
  next_inc_num    INTEGER NOT NULL DEFAULT 10080,
  chat_solved     INTEGER NOT NULL DEFAULT 64,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Active help chat session state (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.chat_state (
  id              SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  msgs            JSONB NOT NULL DEFAULT '[{"t":"Hello. What is not working? Describe it in your own words, or pick a topic."}]'::jsonb,
  step            TEXT NOT NULL DEFAULT 'idle' CHECK (step IN ('idle', 'ask', 'draft', 'done')),
  q               TEXT NOT NULL DEFAULT '',
  topic           TEXT,
  created_inc_id  TEXT,
  after_text      TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Incidents
CREATE TABLE IF NOT EXISTS public.incidents (
  id              TEXT PRIMARY KEY,
  subj            TEXT NOT NULL,
  caller          TEXT NOT NULL,
  ch              TEXT NOT NULL CHECK (ch IN ('Email', 'Chat')),
  cat             TEXT NOT NULL DEFAULT '',
  sub             TEXT NOT NULL DEFAULT '',
  k               TEXT NOT NULL DEFAULT '',
  conf            DOUBLE PRECISION NOT NULL DEFAULT 0,
  pri             TEXT NOT NULL DEFAULT 'Moderate' CHECK (pri IN ('Critical', 'High', 'Moderate', 'Low')),
  state           TEXT NOT NULL DEFAULT 'New' CHECK (state IN ('New', 'On hold', 'In progress', 'Resolved', 'Closed')),
  tech            TEXT,
  solved_by       TEXT,
  how             TEXT CHECK (how IN ('timer', 'caller') OR how IS NULL),
  miss            BOOLEAN NOT NULL DEFAULT FALSE,
  err             BOOLEAN NOT NULL DEFAULT FALSE,
  rand_assigned   BOOLEAN NOT NULL DEFAULT FALSE,
  vpn             BOOLEAN NOT NULL DEFAULT FALSE,
  resp_ms         INTEGER NOT NULL DEFAULT 60000,
  steps           JSONB,
  created_ms      BIGINT NOT NULL,
  updated_ms      BIGINT NOT NULL,
  solved_ms       BIGINT,
  due_ms          BIGINT,
  sent_ms         BIGINT,
  close_at_ms     BIGINT,
  remain_ms       BIGINT,
  left_ms         BIGINT
);

CREATE INDEX IF NOT EXISTS idx_incidents_state ON public.incidents(state);
CREATE INDEX IF NOT EXISTS idx_incidents_updated ON public.incidents(updated_ms DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_created ON public.incidents(created_ms DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_caller ON public.incidents(caller);
CREATE INDEX IF NOT EXISTS idx_incidents_on_hold_close ON public.incidents(close_at_ms) WHERE state = 'On hold';

-- 5. Incident history timeline events
CREATE TABLE IF NOT EXISTS public.incident_events (
  id              BIGSERIAL PRIMARY KEY,
  incident_id     TEXT NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  seq             INTEGER NOT NULL,
  t               TEXT NOT NULL CHECK (t IN ('in', 'chat', 'sys', 'ai', 'out', 'note')),
  at_ms           BIGINT NOT NULL,
  who             TEXT,
  subject         TEXT,
  body            TEXT,
  chip            TEXT,
  kind            TEXT,
  steps           JSONB,
  note            TEXT,
  sum             TEXT,
  conf            DOUBLE PRECISION,
  pri             TEXT,
  cat             TEXT,
  model           TEXT,
  sent            BOOLEAN,
  err             BOOLEAN
);

CREATE INDEX IF NOT EXISTS idx_events_incident ON public.incident_events(incident_id, seq);

-- 6. Ignored inbound emails (out-of-office, no-reply, etc.)
CREATE TABLE IF NOT EXISTS public.ignored_emails (
  id              BIGSERIAL PRIMARY KEY,
  s               TEXT NOT NULL,
  at_ms           BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ignored_at ON public.ignored_emails(at_ms DESC);

-- 7. Automation logs: Inbound email
CREATE TABLE IF NOT EXISTS public.logs_inbound (
  id              BIGSERIAL PRIMARY KEY,
  at_ms           BIGINT NOT NULL,
  s               TEXT NOT NULL,
  w               TEXT NOT NULL,
  r               TEXT NOT NULL,
  incident_id     TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_logs_in_at ON public.logs_inbound(at_ms DESC);

-- 8. Automation logs: AI triage calls
CREATE TABLE IF NOT EXISTS public.logs_ai (
  id              BIGSERIAL PRIMARY KEY,
  at_ms           BIGINT NOT NULL,
  incident_id     TEXT NOT NULL DEFAULT '',
  model           TEXT NOT NULL,
  fb              TEXT NOT NULL,
  ms              INTEGER NOT NULL,
  st              INTEGER NOT NULL,
  res             TEXT NOT NULL,
  json_text       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_logs_ai_at ON public.logs_ai(at_ms DESC);

-- 9. Automation logs: Outbound email
CREATE TABLE IF NOT EXISTS public.logs_outbound (
  id              BIGSERIAL PRIMARY KEY,
  at_ms           BIGINT NOT NULL,
  s               TEXT NOT NULL,
  w               TEXT NOT NULL,
  r               TEXT NOT NULL,
  incident_id     TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_logs_out_at ON public.logs_outbound(at_ms DESC);

-- 10. Automation logs: Hourly auto-close job runs
CREATE TABLE IF NOT EXISTS public.logs_runs (
  id              BIGSERIAL PRIMARY KEY,
  at_ms           BIGINT NOT NULL,
  n               INTEGER NOT NULL,
  c               INTEGER NOT NULL,
  ids             TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_logs_runs_at ON public.logs_runs(at_ms DESC);

-- =============================================================================
-- Row Level Security (RLS)
-- Our Node.js backend uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS.
-- Enabling RLS ensures anonymous browser clients cannot mutate tables directly.
-- =============================================================================
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ignored_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_inbound ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_ai ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_outbound ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_runs ENABLE ROW LEVEL SECURITY;

-- 11. Real Outlook (Microsoft Graph) integration support
ALTER TABLE public.incidents
  ADD COLUMN IF NOT EXISTS caller_email TEXT,
  ADD COLUMN IF NOT EXISTS last_graph_msg_id TEXT;

CREATE TABLE IF NOT EXISTS public.processed_graph_messages (
  message_id          TEXT PRIMARY KEY,
  internet_message_id TEXT,
  incident_id         TEXT NOT NULL DEFAULT '',
  processed_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.processed_graph_messages ENABLE ROW LEVEL SECURITY;

-- 12. Users and roles (Login & RBAC)
CREATE TABLE IF NOT EXISTS public.app_users (
  id              BIGSERIAL PRIMARY KEY,
  name            TEXT NOT NULL,
  email           TEXT UNIQUE NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('Admin', 'Technician', 'Viewer')),
  password_hash   TEXT NOT NULL,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_users_email ON public.app_users(LOWER(email));
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

-- Explicit grants for service_role (used by the Node.js / Vercel backend)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
