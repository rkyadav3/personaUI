-- Persona: complete fresh Supabase installation
-- Generated from all 24 separate source scripts. Keep those scripts for later upgrades.
-- In a NEW Supabase project: SQL Editor > New query > paste this ENTIRE file > Run.
-- Use the SQL Editor's postgres/administrator connection. No external includes are needed.
-- This file creates 32 application tables, functions, indexes, triggers, RLS, and storage buckets.
-- One transaction protects the installation. Existing application tables cause an error before changes.
-- Configure the application's environment variables separately in Vercel.
-- Optional first owner: edit the THREE blank values below privately in the SQL Editor.
-- Use the same email in Vercel SUPERADMIN_EMAILS. Provide a bcrypt hash with cost 12, not a plaintext password.
-- Leave all three blank to install the schema without creating an account.
-- Regenerate the unconfigured file from the development repository: npm run db:bundle --prefix support.

BEGIN;
SET LOCAL search_path = public, extensions;
SET LOCAL persona.bootstrap_owner_email = '';
SET LOCAL persona.bootstrap_owner_slug = '';
SET LOCAL persona.bootstrap_owner_password_hash = '';

DO $fresh_install_guard$
DECLARE existing_tables text;
BEGIN
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL
    OR (SELECT count(*) FROM pg_catalog.pg_roles WHERE rolname IN ('anon','authenticated','service_role')) <> 3 THEN
    RAISE EXCEPTION 'Run this installer in a new Supabase project with its managed storage schema and API roles.';
  END IF;
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO existing_tables
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = ANY(ARRAY[
    'admin_presence',
    'assets',
    'chat_log',
    'chunks',
    'contributions',
    'enquiries',
    'event_responses',
    'files',
    'folders',
    'invite_codes',
    'invite_redemptions',
    'offering_ratings',
    'offerings',
    'payment_accounts',
    'platform_sales',
    'platform_settings',
    'platform_suggestions',
    'posts',
    'profile_submissions',
    'profile_tags',
    'profiles',
    'public_actions',
    'purchases',
    'site_settings',
    'studio_chat',
    'studio_reviews',
    'support_messages',
    'support_tickets',
    'templates',
    'topics',
    'updates',
    'users'
  ]);
  IF existing_tables IS NOT NULL THEN
    RAISE EXCEPTION 'This installer requires a fresh database. App tables already exist: %. Use the separate migrations for an existing installation.', existing_tables;
  END IF;
END
$fresh_install_guard$;

CREATE SCHEMA IF NOT EXISTS extensions;

-- ===== 01/24: schema.sql =====
-- Source SHA-256: 06f4576433bf874842c2e36d3b96d17fc7c975580e38291a2cd2fc11bab94890
-- Run once: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run.
create extension if not exists vector with schema extensions;

create table if not exists topics (
  id bigint generated always as identity primary key,
  name text not null, description text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists folders (
  id bigint generated always as identity primary key,
  parent_id bigint references folders(id) on delete cascade,
  name text not null, created_at timestamptz not null default now()
);
create unique index if not exists folders_unique_name on folders (coalesce(parent_id, 0), name);
create table if not exists files (
  id bigint generated always as identity primary key,
  folder_id bigint references folders(id) on delete cascade,
  topic_id bigint references topics(id) on delete set null,
  name text not null, storage_path text not null, mime text, size bigint not null default 0,
  text_content text not null default '',
  status text not null default 'published' check (status in ('draft','published')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists files_folder_idx on files (folder_id);
create table if not exists templates (
  id bigint generated always as identity primary key,
  name text not null, html text not null default '', created_at timestamptz not null default now()
);
create table if not exists posts (
  id bigint generated always as identity primary key,
  title text not null default 'Untitled', html text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  topic_id bigint references topics(id) on delete set null,
  template_id bigint references templates(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- The knowledge index: one row per chunk, with its meaning vector and a keyword index.
create table if not exists chunks (
  id bigint generated always as identity primary key,
  source_key text not null,            -- 'file:12' or 'post:3'
  source_type text, source_id bigint, source_name text, source_hash text,
  ord int, heading text not null default '', content text not null,
  embedding extensions.vector(768),
  fts tsvector generated always as (
    to_tsvector('english', coalesce(source_name,'') || ' ' || coalesce(heading,'') || ' ' || content)
  ) stored
);
create index if not exists chunks_source_idx on chunks (source_key);
create index if not exists chunks_fts_idx on chunks using gin (fts);
create index if not exists chunks_embedding_idx on chunks using hnsw (embedding extensions.vector_cosine_ops);

create table if not exists chat_log (
  id bigint generated always as identity primary key,
  question text not null, answered boolean not null default false,
  answer text, sources jsonb not null default '[]'::jsonb,
  top_similarity real, created_at timestamptz not null default now()
);

-- Security: the website and the admin both use the server-side secret key, which bypasses RLS.
-- With RLS on and no policies, nobody using the public (publishable/anon) key can read or write anything.
alter table topics enable row level security;
alter table folders enable row level security;
alter table files enable row level security;
alter table templates enable row level security;
alter table posts enable row level security;
alter table chunks enable row level security;
alter table chat_log enable row level security;

-- Private bucket for the uploaded files themselves.
insert into storage.buckets (id, name, public) values ('files', 'files', false) on conflict (id) do nothing;

-- Accounts start with no prefilled templates. Owners can create their own in Content.

-- ---------- functions ----------
create or replace function chunk_sources()
returns table (source_key text, source_hash text)
language sql stable as $$ select source_key, min(source_hash) from chunks group by source_key $$;

create or replace function set_embeddings(items jsonb)
returns void language sql set search_path = public, extensions as $$
  update chunks c set embedding = (i->>'embedding')::extensions.vector(768)
  from jsonb_array_elements(items) i where c.id = (i->>'id')::bigint
$$;

-- Hybrid search: meaning (vector) + keywords, merged with reciprocal rank fusion.
-- A chunk passes the relevance gate if its similarity >= min_similarity, or it is a strong keyword hit.
create or replace function hybrid_search(
  query_embedding extensions.vector(768),
  keyword_query text default '',
  match_count int default 6,
  min_similarity float default 0.6,
  min_keyword_rank float default 0.2
)
returns table (id bigint, source_name text, heading text, content text, similarity float, keyword_rank float, score float)
language sql stable set search_path = public, extensions as $$
  with vec as (
    select c.id, 1 - (c.embedding <=> query_embedding) as sim,
           row_number() over (order by c.embedding <=> query_embedding) as rnk
    from chunks c where c.embedding is not null
    order by c.embedding <=> query_embedding limit 30
  ),
  q as (select case when coalesce(keyword_query,'') = '' then null else to_tsquery('english', keyword_query) end as tsq),
  kw as (
    select c.id, ts_rank_cd(c.fts, q.tsq) as r,
           row_number() over (order by ts_rank_cd(c.fts, q.tsq) desc) as rnk
    from chunks c, q where q.tsq is not null and c.fts @@ q.tsq
    order by r desc limit 30
  ),
  fused as (
    select coalesce(v.id, k.id) as id, v.sim, k.r,
           coalesce(1.0 / (60 + v.rnk), 0) + coalesce(1.0 / (60 + k.rnk), 0) as score
    from vec v full outer join kw k on k.id = v.id
  )
  select c.id, c.source_name, c.heading, c.content,
         coalesce(f.sim, 0)::float, coalesce(f.r, 0)::float, f.score::float
  from fused f join chunks c on c.id = f.id
  where coalesce(f.sim, 0) >= min_similarity or coalesce(f.r, 0) >= min_keyword_rank
  order by f.score desc limit match_count
$$;

-- ===== 02/24: multitenant.sql =====
-- Source SHA-256: 31c9a7d58d3214c308e4bbb6f3b93b79b8677edaeeca9f5f86a366376769fd6d
-- Run AFTER schema.sql (safe to run again). The admin code was already multi-tenant (accounts, invite codes,
-- owner_id on every table) but schema.sql predates that. If your Supabase project already has these objects,
-- compare before running: this file only adds what is missing.
create extension if not exists pgcrypto;

create table if not exists invite_codes (
  id bigint generated always as identity primary key,
  code text not null unique, label text,
  max_uses int not null default 1, uses int not null default 0,
  expires_at timestamptz, revoked boolean not null default false,
  created_by uuid, created_at timestamptz not null default now()
);
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique, name text, slug text unique,
  password_hash text not null,
  failed_attempts int not null default 0, locked_until timestamptz,
  invite_code_id bigint references invite_codes(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table users enable row level security;
alter table invite_codes enable row level security;

do $$ declare t text; begin
  foreach t in array array['files','folders','topics','posts','templates','chunks','chat_log'] loop
    execute format('alter table %I add column if not exists owner_id uuid references users(id) on delete cascade', t);
    execute format('create index if not exists %I on %I (owner_id)', t || '_owner_idx', t);
  end loop;
end $$;

-- Folder names are unique per owner and parent, not globally.
drop index if exists folders_unique_name;
create unique index if not exists folders_unique_name on folders (owner_id, coalesce(parent_id, 0), name);

create or replace function chunk_sources(p_owner uuid)
returns table (source_key text, source_hash text)
language sql stable as $$ select source_key, min(source_hash) from chunks where owner_id = p_owner group by source_key $$;

create or replace function hybrid_search(
  query_embedding extensions.vector(768),
  keyword_query text default '',
  match_count int default 6,
  min_similarity float default 0.6,
  min_keyword_rank float default 0.2,
  p_owner uuid default null
)
returns table (id bigint, source_name text, heading text, content text, similarity float, keyword_rank float, score float)
language sql stable set search_path = public, extensions as $$
  with vec as (
    select c.id, 1 - (c.embedding <=> query_embedding) as sim,
           row_number() over (order by c.embedding <=> query_embedding) as rnk
    from chunks c where c.embedding is not null and c.owner_id = p_owner
    order by c.embedding <=> query_embedding limit 30
  ),
  q as (select case when coalesce(keyword_query,'') = '' then null else to_tsquery('english', keyword_query) end as tsq),
  kw as (
    select c.id, ts_rank_cd(c.fts, q.tsq) as r,
           row_number() over (order by ts_rank_cd(c.fts, q.tsq) desc) as rnk
    from chunks c, q where q.tsq is not null and c.owner_id = p_owner and c.fts @@ q.tsq
    order by r desc limit 30
  ),
  fused as (
    select coalesce(v.id, k.id) as id, v.sim, k.r,
           coalesce(1.0 / (60 + v.rnk), 0) + coalesce(1.0 / (60 + k.rnk), 0) as score
    from vec v full outer join kw k on k.id = v.id
  )
  select c.id, c.source_name, c.heading, c.content,
         coalesce(f.sim, 0)::float, coalesce(f.r, 0)::float, f.score::float
  from fused f join chunks c on c.id = f.id
  where coalesce(f.sim, 0) >= min_similarity or coalesce(f.r, 0) >= min_keyword_rank
  order by f.score desc limit match_count
$$;
-- The old single-tenant signatures would leak across owners; drop them.
drop function if exists hybrid_search(extensions.vector, text, int, float, float);
drop function if exists chunk_sources();

-- ===== 03/24: registration.sql =====
-- Source SHA-256: 59014eec9f83a1985d2f8990eb1b67f002b97affec8a7b317b4e7eae166eea50
-- AI registration: profile, contributions, offerings. Run after multitenant.sql. Safe to run again.
-- Profile data and contribution data live in separate tables on purpose.

create table if not exists profiles (
  id bigint generated always as identity primary key,
  owner_id uuid not null unique references users(id) on delete cascade,
  name text, education jsonb not null default '[]', contact jsonb not null default '{}',
  experience jsonb not null default '{}', designation text, expertise jsonb not null default '[]',
  purpose text not null default '',
  visibility jsonb not null default '{}',                 -- per-section show/hide; contact is private by default
  status text not null default 'draft' check (status in ('draft','published')),
  original_text text,                                     -- what the person wrote (private, for corrections and audit)
  ai_extracted jsonb,                                     -- what the AI produced, kept to tell AI vs user-confirmed apart
  field_sources jsonb not null default '{}',              -- per field: 'ai' (unchanged) or 'user' (edited/added)
  confirmed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists contributions (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  category text not null, subtype text not null default '', description text not null default '',
  intent text not null default 'unspecified' check (intent in ('free','paid','mixed','unspecified')),
  enabled boolean not null default true, visible boolean not null default true,
  source text not null default 'user' check (source in ('ai','user')),
  created_at timestamptz not null default now()
);
create unique index if not exists contributions_unique on contributions (owner_id, category, lower(subtype));

create table if not exists offerings (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  contribution_id bigint not null references contributions(id) on delete cascade,
  title text not null, description text not null default '',
  pricing text not null default 'unspecified' check (pricing in ('free','paid','unspecified')),
  price numeric, currency text, details jsonb not null default '{}',
  active boolean not null default true, created_at timestamptz not null default now()
);
create index if not exists offerings_contribution_idx on offerings (contribution_id);

create table if not exists profile_submissions (            -- every AI extraction, for audit and rate limiting
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  input_text text not null, ai_output jsonb, created_at timestamptz not null default now()
);
create index if not exists profile_submissions_owner_time on profile_submissions (owner_id, created_at);

alter table profiles enable row level security;
alter table contributions enable row level security;
alter table offerings enable row level security;
alter table profile_submissions enable row level security;

-- ===== 04/24: settings.sql =====
-- Source SHA-256: 0bb097d6aed6abe90a7d661666e62b623eedc8ead137b60512cd0d67eb826e74
-- Personal-AI page look (background image + adjustments). Run after registration.sql. Safe to run again.
create table if not exists site_settings (
  id bigint generated always as identity primary key,
  owner_id uuid not null unique references users(id) on delete cascade,
  bg_path text,                                   -- file in the public "backgrounds" bucket, under <owner id>/
  bg jsonb not null default '{}',                 -- focal point, zoom, blur, brightness, dim, parallax, ball
  updated_at timestamptz not null default now()
);
alter table site_settings enable row level security;

-- Public bucket (visitors must be able to see the image). Only images, 3 MB max; uploads need a server-issued token.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backgrounds', 'backgrounds', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- ===== 05/24: home.sql =====
-- Source SHA-256: 7342fc500bfc3e80b6df8dcc93c09dd4a73acffd9f6017f0c49d2d1d76f27303
-- Home page: view / click / rating counters for the member directory and the ranked rails.
-- Run after settings.sql. Safe to run again.

alter table profiles  add column if not exists views int not null default 0;
alter table offerings add column if not exists views int not null default 0;          -- opened on a profile
alter table offerings add column if not exists clicks int not null default 0;         -- "Buy / Open / Enquire" clicks (demand, not confirmed sales)
alter table offerings add column if not exists rating_sum int not null default 0;
alter table offerings add column if not exists rating_count int not null default 0;

-- One rating per visitor per offering. `voter` is a salted hash (never an IP or an email).
create table if not exists offering_ratings (
  id bigint generated always as identity primary key,
  offering_id bigint not null references offerings(id) on delete cascade,
  voter text not null,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  unique (offering_id, voter)
);
alter table offering_ratings enable row level security;

create index if not exists offerings_created_idx on offerings (created_at desc);

-- Atomic counters (supabase-js cannot do `views = views + 1`).
create or replace function bump_profile_view(p_owner uuid) returns void
language sql as $$ update profiles set views = views + 1 where owner_id = p_owner and status = 'published' $$;

create or replace function bump_offering(p_id bigint, p_field text) returns void
language plpgsql as $$
begin
  if p_field = 'views' then update offerings set views = views + 1 where id = p_id and active;
  elsif p_field = 'clicks' then update offerings set clicks = clicks + 1 where id = p_id and active;
  end if;
end $$;

-- Insert or change a visitor's rating and refresh the totals in one transaction.
create or replace function rate_offering(p_id bigint, p_voter text, p_stars int) returns void
language plpgsql as $$
begin
  if not exists (select 1 from offerings where id = p_id and active) then return; end if;
  insert into offering_ratings (offering_id, voter, stars) values (p_id, p_voter, p_stars)
    on conflict (offering_id, voter) do update set stars = excluded.stars, created_at = now();
  update offerings o set rating_sum = s.sum, rating_count = s.n
    from (select coalesce(sum(stars), 0)::int as sum, count(*)::int as n from offering_ratings where offering_id = p_id) s
    where o.id = p_id;
end $$;

-- ===== 06/24: page.sql =====
-- Source SHA-256: 6b681aa499a95855e46b6077f98797a952f74e23db4af1626ec4947e1ac65fd2
-- Public page (/p/<slug>) customisation: hero photo + texts, chips, store/sidebar layout, accent colour.
-- Run after settings.sql. Safe to run again.
alter table site_settings add column if not exists page jsonb not null default '{}';
alter table site_settings add column if not exists hero_path text;   -- file in the public "backgrounds" bucket, under <owner id>/

-- ===== 07/24: portfolio.sql =====
-- Source SHA-256: 757444df03443cac458b227867bdd1e60ca100c4e005b5f0aa3a22ec48976d83
-- Portfolio-style public site (/p/<slug>, /work, /products, /experience, /talks, /about): every member's own text, as one JSON document.
-- Run after page.sql. Safe to run again.
alter table site_settings add column if not exists portfolio jsonb not null default '{}';

-- ===== 08/24: engage.sql =====
-- Source SHA-256: 911f66b3762d1153f31636313c62433d69db78eff09c287946b16174b65ff559
-- Updates, schedule and enquiries. Run after portfolio.sql. Safe to run again.
--  updates   : what an admin posts for visitors (kind 'update' = news / upcoming update, kind 'schedule' = dated event)
--  enquiries : what visitors send through the form on /p/<slug>/contact; each row belongs to the profile owner only

create table if not exists updates (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  kind text not null default 'update' check (kind in ('update','schedule')),
  title text not null,
  body text not null default '',
  starts_at timestamptz,                     -- schedule: when it starts. update: optional "happens on" date (a future date shows as Upcoming)
  ends_at timestamptz,
  location text not null default '',
  url text not null default '', link_label text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  pinned boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists updates_owner_idx on updates (owner_id, kind, status, starts_at);

create table if not exists enquiries (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  -- who
  name text not null, email text not null, phone text not null default '',
  organisation text not null default '', location text not null default '',
  -- what
  kind text not null default 'general',
  offering_id bigint references offerings(id) on delete set null,
  offering_title text not null default '',   -- copied at send time, so it still reads right if the offering is renamed or removed
  subject text not null, message text not null,
  -- when / how
  pref_date date, pref_time text not null default '', pref_contact text not null default '',
  meeting_mode text not null default '', budget text not null default '',
  consent boolean not null default false,
  -- admin side
  status text not null default 'new' check (status in ('new','read','replied','archived')),
  admin_note text not null default '',
  ip_hash text,                              -- salted hash for rate limiting, never the IP itself
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists enquiries_owner_idx on enquiries (owner_id, status, created_at desc);
create index if not exists enquiries_rate_idx on enquiries (ip_hash, created_at);

alter table updates enable row level security;
alter table enquiries enable row level security;

-- ===== 09/24: events-commerce.sql =====
-- Source SHA-256: 3560110efe00e9e91a88bf3017a5322bed3101f37592156499d4e359cf981154
-- Run after engage.sql. Re-running is safe. Changes are applied together.


alter table updates drop constraint if exists updates_kind_check;
alter table updates add constraint updates_kind_check check (kind in ('update','schedule','event'));
alter table updates add column if not exists rsvp jsonb not null default '{}'::jsonb;
create unique index if not exists updates_owner_event_idx on updates (owner_id, id);
alter table offerings add column if not exists delivery_url text not null default '';

create table if not exists event_responses (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  event_id bigint not null,
  name text not null check (length(name) between 2 and 100),
  email text not null check (length(email) <= 160 and email = lower(email)),
  phone text not null default '',
  response text not null check (response in ('going','not_going')),
  public_name boolean not null default false,
  note text not null default '' check (length(note) <= 500),
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) <= 6),
  edit_token_hash text not null check (edit_token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (owner_id,event_id) references updates(owner_id,id) on delete cascade,
  unique (owner_id,event_id,email)
);
create index if not exists event_responses_owner_idx on event_responses (owner_id,event_id,response,created_at);

create table if not exists payment_accounts (
  owner_id uuid primary key references users(id) on delete cascade,
  enabled boolean not null default false, updated_at timestamptz not null default now()
);

create table if not exists purchases (
  id uuid primary key,
  owner_id uuid not null references users(id) on delete cascade,
  request_id uuid not null,
  receipt_token_hash text not null check (receipt_token_hash ~ '^[a-f0-9]{64}$'),
  item_kind text not null check (item_kind in ('offering','product')), item_id text not null, item_title text not null,
  buyer_name text not null, buyer_email text not null, buyer_phone text not null default '',
  amount integer not null check (amount >= 0), currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null check (status in ('pending','paid','free','failed','refunded')),
  refunded_amount integer not null default 0 check (refunded_amount >= 0 and refunded_amount <= amount),
  razorpay_order_id text, razorpay_payment_id text, razorpay_key_id text,
  payment_credentials text, -- encrypted credential snapshot; never returned to a browser
  delivery_url text not null default '',
  fulfillment_status text not null default 'pending' check (fulfillment_status in ('pending','fulfilled')),
  admin_note text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), paid_at timestamptz,
  unique (owner_id,request_id),
  check ((status = 'free' and amount = 0) or (status <> 'free' and amount > 0))
);
create unique index if not exists purchases_order_idx on purchases (owner_id,razorpay_order_id) where razorpay_order_id is not null;
create unique index if not exists purchases_payment_idx on purchases (owner_id,razorpay_payment_id) where razorpay_payment_id is not null;
create unique index if not exists purchases_shared_order_idx on purchases (razorpay_order_id) where razorpay_order_id is not null;
create unique index if not exists purchases_shared_payment_idx on purchases (razorpay_payment_id) where razorpay_payment_id is not null;
create index if not exists purchases_owner_idx on purchases (owner_id,created_at desc);

create table if not exists public_actions (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('rsvp','checkout')), ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists public_actions_rate_idx on public_actions (owner_id,kind,ip_hash,created_at);

-- Serialize requests for each owner/IP/action to make the hourly limit reliable across serverless workers.
create or replace function claim_public_action(p_owner uuid,p_kind text,p_ip_hash text,p_limit integer)
returns boolean language plpgsql security invoker set search_path = public as $$
begin
  if p_owner is null or p_kind is null or p_kind not in ('rsvp','checkout') or p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' or p_limit is null or p_limit < 1 or p_limit > 50 then raise exception 'Invalid submission.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text || ':' || p_kind || ':' || p_ip_hash,0));
  if (select count(*) from public_actions where owner_id=p_owner and kind=p_kind and ip_hash=p_ip_hash and created_at > now()-interval '1 hour') >= p_limit then
    raise exception 'Too many requests. Please try again later.';
  end if;
  delete from public_actions where owner_id=p_owner and created_at < now()-interval '1 day';
  insert into public_actions(owner_id,kind,ip_hash) values(p_owner,p_kind,p_ip_hash);
  return true;
end $$;

-- Lock the event before validating and saving. An email's existing response requires its private edit token.
create or replace function save_event_response(p_owner uuid,p_event bigint,p_value jsonb,p_token_hash text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare e updates%rowtype; previous event_responses%rowtype; q jsonb; saved_id bigint; v_email text;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid edit receipt.'; end if;
  select * into e from updates where owner_id=p_owner and id=p_event and kind='event' and status='published' for update;
  if not found then raise exception 'Event not found.'; end if;
  if coalesce(e.rsvp->>'enabled','true')='false' or coalesce(e.ends_at,e.starts_at+interval '3 hours') < now() or e.starts_at is null then raise exception 'This event is no longer accepting responses.'; end if;
  if p_value->>'response' not in ('going','not_going') or length(coalesce(p_value->>'name','')) < 2 then raise exception 'Check your response form.'; end if;
  if coalesce(e.rsvp->>'requirePhone','false')='true' and length(regexp_replace(coalesce(p_value->>'phone',''),'\D','','g')) < 7 then raise exception 'A phone number is required.'; end if;
  for q in select value from jsonb_array_elements(coalesce(e.rsvp->'questions','[]'::jsonb)) loop
    if q->>'required'='true' and not exists(select 1 from jsonb_array_elements(coalesce(p_value->'answers','[]'::jsonb)) a where a->>'id'=q->>'id' and length(trim(coalesce(a->>'value',''))) > 0) then raise exception 'Please answer every required question.'; end if;
  end loop;
  v_email := lower(trim(p_value->>'email'));
  select * into previous from event_responses where owner_id=p_owner and event_id=p_event and email=v_email for update;
  if found then
    if previous.edit_token_hash <> p_token_hash then raise exception 'A response using this email already exists. Use the browser where it was submitted to update it.'; end if;
    update event_responses set name=p_value->>'name',phone=coalesce(p_value->>'phone',''),response=p_value->>'response',public_name=coalesce(p_value->>'publicName','false')='true',note=coalesce(p_value->>'note',''),answers=coalesce(p_value->'answers','[]'::jsonb),updated_at=now() where owner_id=p_owner and id=previous.id returning id into saved_id;
  else
    insert into event_responses(owner_id,event_id,name,email,phone,response,public_name,note,answers,edit_token_hash)
    values(p_owner,p_event,p_value->>'name',v_email,coalesce(p_value->>'phone',''),p_value->>'response',coalesce(p_value->>'publicName','false')='true',coalesce(p_value->>'note',''),coalesce(p_value->'answers','[]'::jsonb),p_token_hash) returning id into saved_id;
  end if;
  return jsonb_build_object('id',saved_id,'response',p_value->>'response');
end $$;

-- Contact details and edit capabilities never appear in this public summary. Counts include all responses.
create or replace function event_rsvp_summary(p_owner uuid,p_event bigint)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'going',(select count(*) from event_responses where owner_id=p_owner and event_id=p_event and response='going'),
    'notGoing',(select count(*) from event_responses where owner_id=p_owner and event_id=p_event and response='not_going'),
    'goingNames',case when coalesce(u.rsvp->>'showAttendees','true')='true' then (select coalesce(jsonb_agg(name),'[]'::jsonb) from (select name from event_responses where owner_id=p_owner and event_id=p_event and response='going' and public_name order by created_at,id limit 200) names) else '[]'::jsonb end,
    'notGoingNames',case when coalesce(u.rsvp->>'showAttendees','true')='true' then (select coalesce(jsonb_agg(name),'[]'::jsonb) from (select name from event_responses where owner_id=p_owner and event_id=p_event and response='not_going' and public_name order by created_at,id limit 200) names) else '[]'::jsonb end
  ) from updates u where u.owner_id=p_owner and u.id=p_event and u.kind='event' and u.status='published';
$$;

-- The only transition to paid. Compare the stored order, owner, amount and currency under a row lock.
create or replace function complete_purchase(p_owner uuid,p_purchase uuid,p_order text,p_payment text,p_amount integer,p_currency text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare p purchases%rowtype;
begin
  select * into p from purchases where owner_id=p_owner and id=p_purchase for update;
  if not found or p.razorpay_order_id is distinct from p_order or p.amount is distinct from p_amount or p.currency is distinct from p_currency or p_order is null or p_payment is null or p_payment !~ '^pay_[A-Za-z0-9]+$' then raise exception 'The payment does not match this purchase.'; end if;
  if p.status in ('paid','refunded') then
    if p.razorpay_payment_id is distinct from p_payment then raise exception 'This purchase already has a different payment.'; end if;
    return to_jsonb(p);
  end if;
  update purchases set status='paid',razorpay_payment_id=p_payment,paid_at=coalesce(paid_at,now()),fulfillment_status=case when delivery_url<>'' then 'fulfilled' else fulfillment_status end,updated_at=now() where owner_id=p_owner and id=p_purchase returning * into p;
  return to_jsonb(p);
end $$;

create or replace function purchase_summary(p_owner uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'total',(select count(*) from purchases where owner_id=p_owner),
    'paid',(select count(*) from purchases where owner_id=p_owner and status='paid'),
    'free',(select count(*) from purchases where owner_id=p_owner and status='free'),
    'pending',(select count(*) from purchases where owner_id=p_owner and status='pending'),
    'revenue',(select coalesce(jsonb_agg(t),'[]'::jsonb) from (select currency,sum(amount-refunded_amount) as amount from purchases where owner_id=p_owner and status in ('paid','refunded') group by currency order by currency) t)
  );
$$;

-- Use Razorpay's cumulative refunded amount so repeated notifications never count a refund twice.
create or replace function record_purchase_refund(p_owner uuid,p_purchase uuid,p_amount integer)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare p purchases%rowtype;
begin
  select * into p from purchases where owner_id=p_owner and id=p_purchase and status in ('paid','refunded') for update;
  if not found or p_amount is null or p_amount < 0 or p_amount > p.amount then raise exception 'Invalid refund amount.'; end if;
  update purchases set refunded_amount=greatest(refunded_amount,p_amount),status=case when greatest(refunded_amount,p_amount)=amount then 'refunded' else status end,updated_at=now() where owner_id=p_owner and id=p_purchase returning * into p;
  return to_jsonb(p);
end $$;

alter table event_responses enable row level security;
alter table payment_accounts enable row level security;
alter table purchases enable row level security;
alter table public_actions enable row level security;
revoke all on event_responses,payment_accounts,purchases,public_actions from anon,authenticated;
grant select,insert,update,delete on event_responses,payment_accounts,purchases,public_actions to service_role;
grant usage,select on sequence event_responses_id_seq,public_actions_id_seq to service_role;
revoke all on function claim_public_action(uuid,text,text,integer),save_event_response(uuid,bigint,jsonb,text),event_rsvp_summary(uuid,bigint),complete_purchase(uuid,uuid,text,text,integer,text),record_purchase_refund(uuid,uuid,integer),purchase_summary(uuid) from public,anon,authenticated;
grant execute on function claim_public_action(uuid,text,text,integer),save_event_response(uuid,bigint,jsonb,text),event_rsvp_summary(uuid,bigint),complete_purchase(uuid,uuid,text,text,integer,text),record_purchase_refund(uuid,uuid,integer),purchase_summary(uuid) to service_role;

-- ===== 10/24: studio-assistant.sql =====
-- Source SHA-256: 4b3e3eeb72b1c199c9e884a0bd9287744cd29caa0f2f0b6534f29fc8bd4a2e1e
-- Run after schema.sql, multitenant.sql and events-commerce.sql.
-- Custom admin sessions use the server's service role. Browsers cannot read or approve reviews directly.

create table if not exists studio_reviews (
  id uuid primary key,
  owner_id uuid not null references users(id) on delete cascade,
  command text not null check (char_length(command) between 1 and 2000),
  plan jsonb not null check (jsonb_typeof(plan) = 'object'),
  status text not null default 'pending' check (status in ('pending','running','applied','partial','failed','cancelled')),
  results jsonb not null default '[]'::jsonb check (jsonb_typeof(results) = 'array'),
  error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  expires_at timestamptz not null,
  check (plan ? 'steps' and jsonb_typeof(plan->'steps') = 'array' and jsonb_array_length(plan->'steps') between 1 and 16),
  check (expires_at > created_at)
);
create index if not exists studio_reviews_owner_created_idx on studio_reviews (owner_id, created_at desc);
alter table studio_reviews enable row level security;
revoke all on studio_reviews from anon, authenticated;
grant all on studio_reviews to service_role;

-- ===== 11/24: studio-chat.sql =====
-- Source SHA-256: dc94d830803e192c9d12f7929600b603a0f57e8fbb21e908e399e1417661b157
-- Run after schema.sql, multitenant.sql and studio-assistant.sql.
-- Admin conversations are private and are written only by the command service.

create table if not exists studio_chat (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 2000),
  answer text not null check (char_length(answer) between 1 and 12000),
  review_id uuid references studio_reviews(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists studio_chat_owner_id_idx on studio_chat (owner_id, id desc);
alter table studio_chat enable row level security;
revoke all on studio_chat from anon, authenticated;
grant all on studio_chat to service_role;
grant usage, select on sequence studio_chat_id_seq to service_role;

-- ===== 12/24: profile-questions.sql =====
-- Source SHA-256: 9258dcdac5cf6ab92cab72afa29fd542f91fae10e37bd01a72f0e5341d1b5cc1
-- Run after schema.sql and multitenant.sql, before deploying the Profile Q&A code.
-- Existing questions remain available; their answers were never stored and stay NULL.
alter table public.chat_log add column if not exists answer text;
alter table public.chat_log add column if not exists sources jsonb not null default '[]'::jsonb;
create index if not exists chat_log_owner_history_idx
  on public.chat_log (owner_id, created_at desc, id desc);

-- ===== 13/24: platform-governance.sql =====
-- Source SHA-256: 418da8184e5f34c662afb9140e5b9e85f50737a108fcd2337b6299d1234ae409
-- Run after multitenant.sql, registration.sql and events-commerce.sql, before deploying the platform dashboard.

alter table public.users add column if not exists tags text[] not null default '{}';
alter table public.users drop constraint if exists users_profile_tags_check;
alter table public.users add constraint users_profile_tags_check check (tags <@ array['hero','special','private']::text[]);
alter table public.invite_codes add column if not exists creator_name text;
alter table public.invite_codes add column if not exists creator_email text;
update public.invite_codes c set creator_name = creator.name, creator_email = creator.email
from public.users creator where creator.id = c.created_by and c.creator_email is null;

create table if not exists public.platform_suggestions (
  id bigint generated always as identity primary key,
  owner_id uuid references public.users(id) on delete set null,
  author_name text, author_email text not null,
  kind text not null check (kind in ('add','remove','update')),
  title text not null check (length(title) between 1 and 160),
  body text not null check (length(body) between 1 and 5000),
  status text not null default 'new' check (status in ('new','reviewed','planned','done','declined')),
  owner_reply text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists platform_suggestions_owner_time on public.platform_suggestions(owner_id, created_at desc);
alter table public.platform_suggestions enable row level security;

create table if not exists public.invite_redemptions (
  id bigint generated always as identity primary key,
  invite_code_id bigint references public.invite_codes(id) on delete set null,
  code text not null, created_by uuid,
  creator_name text, creator_email text,
  invited_user_id uuid unique references public.users(id) on delete set null,
  invited_name text, invited_email text not null,
  joined_at timestamptz not null default now()
);
create index if not exists invite_redemptions_creator_time on public.invite_redemptions(created_by, joined_at desc);
alter table public.invite_redemptions enable row level security;

create table if not exists public.platform_settings (
  key text primary key check (key = 'home'), value jsonb not null default '{}' check (jsonb_typeof(value) = 'object'),
  updated_by uuid references public.users(id) on delete set null, updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;

-- Financial snapshots survive account deletion and never contain payment credentials or delivery links.
create table if not exists public.platform_sales (
  id uuid primary key, owner_id uuid not null, seller_name text, seller_email text,
  item_kind text not null, item_id text not null, item_title text not null, buyer_name text,
  amount integer not null check (amount >= 0), currency text not null,
  status text not null check (status in ('pending','paid','free','failed','refunded')),
  refunded_amount integer not null default 0 check (refunded_amount >= 0 and refunded_amount <= amount),
  razorpay_payment_id text, created_at timestamptz not null, paid_at timestamptz, updated_at timestamptz not null default now()
);
create index if not exists platform_sales_owner_time on public.platform_sales(owner_id, created_at desc);
alter table public.platform_sales enable row level security;
create or replace function public.record_platform_sale() returns trigger
language plpgsql set search_path = public as $$
begin
  insert into platform_sales(id, owner_id, seller_name, seller_email, item_kind, item_id, item_title, buyer_name, amount, currency, status, refunded_amount, razorpay_payment_id, created_at, paid_at)
  select new.id, new.owner_id, u.name, u.email, new.item_kind, new.item_id, new.item_title, new.buyer_name, new.amount, new.currency, new.status, new.refunded_amount, new.razorpay_payment_id, new.created_at, new.paid_at
  from users u where u.id = new.owner_id
  on conflict (id) do update set amount = excluded.amount, currency = excluded.currency, status = excluded.status,
  refunded_amount = excluded.refunded_amount, razorpay_payment_id = excluded.razorpay_payment_id, paid_at = excluded.paid_at, updated_at = now();
  return new;
end $$;
drop trigger if exists purchases_platform_sale on public.purchases;
create trigger purchases_platform_sale after insert or update on public.purchases for each row execute function public.record_platform_sale();
insert into public.platform_sales(id, owner_id, seller_name, seller_email, item_kind, item_id, item_title, buyer_name, amount, currency, status, refunded_amount, razorpay_payment_id, created_at, paid_at)
select p.id, p.owner_id, u.name, u.email, p.item_kind, p.item_id, p.item_title, p.buyer_name, p.amount, p.currency, p.status, p.refunded_amount, p.razorpay_payment_id, p.created_at, p.paid_at
from public.purchases p join public.users u on u.id = p.owner_id on conflict (id) do nothing;

create or replace function public.log_invite_redemption() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.invite_code_id is not null then
    insert into invite_redemptions(invite_code_id, code, created_by, creator_name, creator_email, invited_user_id, invited_name, invited_email, joined_at)
    select c.id, c.code, c.created_by, coalesce(c.creator_name, creator.name), coalesce(c.creator_email, creator.email), new.id, new.name, new.email, new.created_at
    from invite_codes c left join users creator on creator.id = c.created_by where c.id = new.invite_code_id
    on conflict (invited_user_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists users_invite_redemption on public.users;
create trigger users_invite_redemption after insert or update of invite_code_id on public.users
for each row execute function public.log_invite_redemption();

-- Existing joins retain their original creation date; snapshots survive account deletion.
insert into public.invite_redemptions(invite_code_id, code, created_by, creator_name, creator_email, invited_user_id, invited_name, invited_email, joined_at)
select c.id, c.code, c.created_by, coalesce(c.creator_name, creator.name), coalesce(c.creator_email, creator.email), u.id, u.name, u.email, u.created_at
from public.users u join public.invite_codes c on c.id = u.invite_code_id left join public.users creator on creator.id = c.created_by
on conflict (invited_user_id) do nothing;

-- Lock the code, create the account, consume one use and record attribution in one transaction.
create or replace function public.register_with_invite(p_code text, p_email text, p_name text, p_slug text, p_password_hash text)
returns setof public.users language plpgsql set search_path = public as $$
declare invitation public.invite_codes; created public.users;
begin
  select * into invitation from invite_codes where code = p_code for update;
  if invitation.id is null or invitation.revoked or (invitation.expires_at is not null and invitation.expires_at <= now()) or invitation.uses >= invitation.max_uses then
    raise exception 'Invite unavailable';
  end if;
  insert into users(email, name, slug, password_hash, invite_code_id)
  values (p_email, p_name, p_slug, p_password_hash, invitation.id) returning * into created;
  update invite_codes set uses = uses + 1 where id = invitation.id;
  return next created;
end $$;
revoke all on function public.register_with_invite(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.register_with_invite(text,text,text,text,text) to service_role;
revoke all on public.platform_suggestions, public.invite_redemptions, public.platform_settings, public.platform_sales from anon, authenticated;
grant all on public.platform_suggestions, public.invite_redemptions, public.platform_settings, public.platform_sales to service_role;
grant usage, select on sequence public.platform_suggestions_id_seq, public.invite_redemptions_id_seq to service_role;

-- ===== 14/24: platform-support.sql =====
-- Source SHA-256: 8744953477838158c5994bec2b44ef5afb160324b5ec2d541e68c31ffe6c6011
-- Apply after registration.sql. Support requires an authenticated platform account.

create table if not exists public.support_tickets (
  id bigint generated always as identity primary key,
  owner_id uuid references public.users(id) on delete set null,
  author_name text,
  author_email text not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  category text not null check (category in ('account','payments','technical','other')),
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_tickets_owner_updated on public.support_tickets(owner_id,updated_at desc,id desc);
create index if not exists support_tickets_updated on public.support_tickets(updated_at desc,id desc);
create table if not exists public.support_messages (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.support_tickets(id) on delete cascade,
  author_id uuid references public.users(id) on delete set null,
  author_name text,
  author_email text not null,
  is_superadmin boolean not null,
  body text not null default '' check (char_length(body) <= 5000),
  status text not null check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now()
);
create index if not exists support_messages_ticket_order on public.support_messages(ticket_id,created_at,id);
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_tickets,public.support_messages from public,anon,authenticated;
grant all on public.support_tickets,public.support_messages to service_role;
grant usage,select on sequence public.support_tickets_id_seq,public.support_messages_id_seq to service_role;

create or replace function public.reply_support_ticket(p_ticket bigint,p_actor uuid,p_superadmin boolean,p_body text,p_status text default null)
returns jsonb language plpgsql set search_path = public as $$
declare request public.support_tickets; actor public.users; next_status text; observed timestamptz;
begin
  if p_superadmin is null or p_actor is null then raise exception 'Missing support identity'; end if;
  if p_body is null or char_length(btrim(p_body)) > 5000 then raise exception 'Invalid support message'; end if;
  if p_status is not null and (not p_superadmin or p_status not in ('open','in_progress','resolved')) then raise exception 'Invalid support status'; end if;
  if btrim(p_body) = '' and (not p_superadmin or p_status is null) then raise exception 'Enter a reply'; end if;
  select * into request from public.support_tickets where id=p_ticket for update;
  if not found then return jsonb_build_object('ok',false); end if;
  if not p_superadmin and request.owner_id is distinct from p_actor then return jsonb_build_object('ok',false); end if;
  select * into actor from public.users where id=p_actor;
  if not found then return jsonb_build_object('ok',false); end if;
  observed := clock_timestamp();
  next_status := case when p_superadmin then coalesce(p_status,case when request.status='open' then 'in_progress' else request.status end)
    when request.status = 'resolved' then 'open' else request.status end;
  if btrim(p_body) <> '' or next_status <> request.status then
    insert into public.support_messages(ticket_id,author_id,author_name,author_email,is_superadmin,body,status,created_at)
      values(p_ticket,p_actor,actor.name,actor.email,p_superadmin,btrim(p_body),next_status,observed);
    update public.support_tickets set status=next_status,updated_at=observed where id=p_ticket;
  end if;
  return jsonb_build_object('ok',true,'status',next_status);
end $$;
revoke all on function public.reply_support_ticket(bigint,uuid,boolean,text,text) from public,anon,authenticated;
grant execute on function public.reply_support_ticket(bigint,uuid,boolean,text,text) to service_role;

-- ===== 15/24: admin-experience.sql =====
-- Source SHA-256: 73b8cf4c5d438c7767dfde1d8a06c476f3886a37990fab18f6f5323c24462d1f
-- Run after platform-governance.sql and studio-chat.sql. Uses the existing service-role session architecture.

create table if not exists public.profile_tags (
  key text primary key, label text not null check (length(label) between 1 and 40),
  visibility text not null check (visibility in ('public','private')),
  check (key in ('hero','special','private') or key ~ '^custom-[a-z0-9]+(-[a-z0-9]+)*$')
);
create unique index if not exists profile_tags_label_unique on public.profile_tags(lower(label));
insert into public.profile_tags(key,label,visibility) values ('hero','Hero','public'),('special','Special','public'),('private','Private profile','private') on conflict (key) do nothing;
alter table public.profile_tags enable row level security;
alter table public.users add column if not exists profile_private boolean not null default false;
alter table public.users drop constraint if exists users_profile_tags_check;
alter table public.users add constraint users_profile_tags_check check (cardinality(tags) <= 20);
create or replace function public.resolve_profile_tags() returns trigger language plpgsql set search_path = public as $$
begin
  if exists(select 1 from unnest(new.tags) t where not exists(select 1 from profile_tags d where d.key=t)) then raise exception 'Unknown profile tag'; end if;
  new.profile_private := exists(select 1 from profile_tags where key=any(new.tags) and visibility='private');
  return new;
end $$;
drop trigger if exists users_resolve_profile_tags on public.users;
create trigger users_resolve_profile_tags before insert or update of tags,profile_private on public.users for each row execute function public.resolve_profile_tags();
update public.users set tags=tags;
create or replace function public.refresh_tag_visibility() returns trigger language plpgsql set search_path = public as $$
begin
  if old.key in ('hero','special','private') or new.key<>old.key then raise exception 'Built-in tags and tag keys cannot be changed'; end if;
  update users set tags=tags where new.key=any(tags);
  return new;
end $$;
drop trigger if exists profile_tags_refresh_visibility on public.profile_tags;
create trigger profile_tags_refresh_visibility after update on public.profile_tags for each row execute function public.refresh_tag_visibility();

create table if not exists public.admin_presence (
  owner_id uuid primary key references public.users(id) on delete cascade,
  last_seen timestamptz not null default now(), snapshot jsonb not null default '{}'
);
alter table public.admin_presence enable row level security;
create or replace function public.admin_activity_snapshot(p_owner uuid) returns jsonb language sql stable set search_path=public as $$
select jsonb_build_object(
  'sales',(select count(*) from purchases where owner_id=p_owner and status in ('paid','refunded')),
  'views',(select coalesce(sum(views),0) from profiles where owner_id=p_owner),
  'exchanges',(select count(*) from chat_log where owner_id=p_owner),
  'enquiries',(select count(*) from enquiries where owner_id=p_owner),
  'revenue',(select coalesce(jsonb_agg(r),'[]'::jsonb) from (select currency,sum(amount-refunded_amount)::bigint as net from purchases where owner_id=p_owner and status in ('paid','refunded') group by currency order by currency) r)
);
$$;
create or replace function public.resume_admin_activity(p_owner uuid) returns jsonb language plpgsql set search_path=public as $$
declare old_row admin_presence; current_snapshot jsonb; observed timestamptz := now();
begin
  -- Serialize resume and heartbeat calls for this admin, including the first insert.
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
  select * into old_row from admin_presence where owner_id=p_owner for update;
  current_snapshot := admin_activity_snapshot(p_owner);
  insert into admin_presence(owner_id,last_seen,snapshot) values(p_owner,observed,current_snapshot)
  on conflict(owner_id) do update set last_seen=excluded.last_seen,snapshot=excluded.snapshot;
  return jsonb_build_object('since',old_row.last_seen,'asOf',observed,'previous',old_row.snapshot,'current',current_snapshot);
end $$;
create or replace function public.touch_admin_activity(p_owner uuid) returns jsonb language plpgsql set search_path=public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
  insert into admin_presence(owner_id,last_seen,snapshot) values(p_owner,now(),admin_activity_snapshot(p_owner))
  on conflict(owner_id) do update set last_seen=excluded.last_seen,snapshot=excluded.snapshot;
  return jsonb_build_object('ok',true);
end $$;
create or replace function public.admin_analytics(p_owner uuid) returns jsonb language sql stable set search_path=public as $$
with bounds as (select (now() at time zone 'UTC')::date as today), sales as (
  select (coalesce(paid_at,created_at) at time zone 'UTC')::date as day,count(*) as total
  from purchases,bounds where owner_id=p_owner and status in ('paid','refunded')
    and coalesce(paid_at,created_at)>=((today-29)::timestamp at time zone 'UTC') and coalesce(paid_at,created_at)<=now()
  group by 1
)
select jsonb_build_object('snapshot',admin_activity_snapshot(p_owner),'asOf',now(),'since',(today-29)::timestamp at time zone 'UTC',
  'dailySales',(select jsonb_agg(r order by r.day) from (
    select to_char(today-(29-i),'YYYY-MM-DD') as day,coalesce(s.total,0) as sales
    from generate_series(0,29) i left join sales s on s.day=today-(29-i)
  ) r)) from bounds;
$$;
alter table public.studio_chat add column if not exists insights jsonb;
revoke all on public.profile_tags,public.admin_presence from anon,authenticated;
grant all on public.profile_tags,public.admin_presence to service_role;
revoke all on function public.admin_activity_snapshot(uuid),public.resume_admin_activity(uuid),public.touch_admin_activity(uuid),public.admin_analytics(uuid) from public,anon,authenticated;
grant execute on function public.admin_activity_snapshot(uuid),public.resume_admin_activity(uuid),public.touch_admin_activity(uuid),public.admin_analytics(uuid) to service_role;

-- ===== 16/24: knowledge-visibility.sql =====
-- Source SHA-256: 84c213c371063d39c2d10b43188ed32fa6fba035d03bd6822e1a1ea38df1a99a
-- Apply after schema.sql and multitenant.sql. Safe to run again.
-- Public retrieval must check the current source state even if a sync is delayed.


create or replace function public.hybrid_search(
  query_embedding extensions.vector(768),
  keyword_query text default '', match_count int default 6,
  min_similarity float default 0.6, min_keyword_rank float default 0.2,
  p_owner uuid default null
)
returns table (id bigint, source_name text, heading text, content text, similarity float, keyword_rank float, score float)
language sql stable set search_path = public, extensions as $$
  with eligible as not materialized (
    select c.* from chunks c where c.owner_id = p_owner and (
      (c.source_type = 'file' and exists (
        select 1 from files f where f.id = c.source_id and f.owner_id = p_owner and f.status = 'published'
      )) or (c.source_type = 'post' and exists (
        select 1 from posts p where p.id = c.source_id and p.owner_id = p_owner and p.status = 'published'
      ))
    )
  ), vec as (
    select c.id, 1 - (c.embedding <=> query_embedding) as sim,
           row_number() over (order by c.embedding <=> query_embedding) as rnk
    from eligible c where c.embedding is not null
    order by c.embedding <=> query_embedding limit 30
  ), q as (
    select case when coalesce(keyword_query, '') = '' then null else to_tsquery('english', keyword_query) end as tsq
  ), kw as (
    select c.id, ts_rank_cd(c.fts, q.tsq) as r,
           row_number() over (order by ts_rank_cd(c.fts, q.tsq) desc) as rnk
    from eligible c, q where q.tsq is not null and c.fts @@ q.tsq
    order by r desc limit 30
  ), fused as (
    select coalesce(v.id, k.id) as id, v.sim, k.r,
           coalesce(1.0 / (60 + v.rnk), 0) + coalesce(1.0 / (60 + k.rnk), 0) as score
    from vec v full outer join kw k on k.id = v.id
  )
  select c.id, c.source_name, c.heading, c.content,
         coalesce(f.sim, 0)::float, coalesce(f.r, 0)::float, f.score::float
  from fused f join eligible c on c.id = f.id
  where coalesce(f.sim, 0) >= min_similarity or coalesce(f.r, 0) >= min_keyword_rank
  order by f.score desc limit match_count
$$;

create or replace function public.remove_unpublished_chunks()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from chunks where owner_id = old.owner_id and source_key = tg_argv[0] || ':' || old.id::text;
    return old;
  end if;
  if new.status <> 'published' then
    delete from chunks where owner_id = old.owner_id and source_key = tg_argv[0] || ':' || old.id::text;
  end if;
  return new;
end $$;
drop trigger if exists files_remove_unpublished_chunks on public.files;
create trigger files_remove_unpublished_chunks after update of status or delete on public.files
for each row execute function public.remove_unpublished_chunks('file');
drop trigger if exists posts_remove_unpublished_chunks on public.posts;
create trigger posts_remove_unpublished_chunks after update of status or delete on public.posts
for each row execute function public.remove_unpublished_chunks('post');

-- Clean up rows left behind by earlier saves/deletes; republishing requires Sync.
delete from public.chunks c where (
  (c.source_type = 'file' and exists (select 1 from public.files f where f.id = c.source_id and f.owner_id = c.owner_id and f.status = 'published'))
  or (c.source_type = 'post' and exists (select 1 from public.posts p where p.id = c.source_id and p.owner_id = c.owner_id and p.status = 'published'))
) is not true;
revoke all on function public.hybrid_search(extensions.vector, text, int, float, float, uuid), public.remove_unpublished_chunks() from public, anon, authenticated;
grant execute on function public.hybrid_search(extensions.vector, text, int, float, float, uuid), public.remove_unpublished_chunks() to service_role;

-- ===== 17/24: security-hardening.sql =====
-- Source SHA-256: 62ab97ecee35632160f81e7931be67baa6c15b7480c4401b205bd627dbecc74b
-- Apply after platform-governance.sql, home.sql and studio-assistant.sql, before deploying the matching server.

create or replace function public.finalize_login(p_user uuid, p_email text, p_password_hash text, p_matched boolean)
returns jsonb language plpgsql set search_path = public as $$
declare current_user_row public.users; observed timestamptz; failures int;
begin
  select * into current_user_row from public.users where id = p_user for update;
  if not found then return jsonb_build_object('status','invalid'); end if;
  observed := clock_timestamp();
  -- A reset/email change/deletion invalidates the earlier bcrypt comparison.
  if current_user_row.email is distinct from p_email or current_user_row.password_hash is distinct from p_password_hash then
    return jsonb_build_object('status','invalid');
  end if;
  if current_user_row.locked_until > observed then
    return jsonb_build_object('status','locked','locked_until',current_user_row.locked_until);
  end if;
  if p_matched is true then
    update public.users set failed_attempts=0,locked_until=null where id=p_user;
    return jsonb_build_object('status','authenticated','user',jsonb_build_object(
      'id',current_user_row.id,'email',current_user_row.email,'name',current_user_row.name,'slug',current_user_row.slug,'tags',current_user_row.tags,
      'session_version',coalesce((to_jsonb(current_user_row)->>'session_version')::bigint,0),'slug_changed_at',to_jsonb(current_user_row)->'slug_changed_at',
      'profile_type',to_jsonb(current_user_row)->'profile_type'
    ));
  end if;
  failures := coalesce(current_user_row.failed_attempts,0)+1;
  update public.users set failed_attempts=case when failures>=5 then 0 else failures end,
    locked_until=case when failures>=5 then observed+interval '10 minutes' else null end where id=p_user;
  return jsonb_build_object('status','invalid');
end $$;
revoke all on function public.finalize_login(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.finalize_login(uuid,text,text,boolean) to service_role;

-- Serialize votes on one offering before reading its aggregated vote totals.
create or replace function public.rate_offering(p_id bigint, p_voter text, p_stars int) returns void
language plpgsql set search_path = public as $$
begin
  perform 1 from public.offerings where id=p_id and active for update;
  if not found then return; end if;
  insert into public.offering_ratings(offering_id,voter,stars) values(p_id,p_voter,p_stars)
    on conflict(offering_id,voter) do update set stars=excluded.stars,created_at=now();
  update public.offerings o set rating_sum=s.sum,rating_count=s.n
    from (select coalesce(sum(stars),0)::int as sum,count(*)::int as n from public.offering_ratings where offering_id=p_id) s
    where o.id=p_id;
end $$;
revoke all on function public.rate_offering(bigint,text,int) from public,anon,authenticated;
grant execute on function public.rate_offering(bigint,text,int) to service_role;

-- ===== 18/24: account-settings.sql =====
-- Source SHA-256: 7e7f9689a94cb62d3468f96c5a518e7cecc958522f6d257788cd9c099a0f8cb8
-- Apply after multitenant.sql and security-hardening.sql, before deploying account changes.

alter table public.users add column if not exists session_version bigint not null default 0;
alter table public.users add column if not exists slug_changed_at timestamptz;

create or replace function public.guard_account_changes() returns trigger language plpgsql set search_path = public as $$
declare observed timestamptz := clock_timestamp();
begin
  if new.slug is distinct from old.slug then
    if old.slug_changed_at is not null and observed < old.slug_changed_at+interval '14 days' then
      raise exception 'User ID can be changed again on %.',old.slug_changed_at+interval '14 days';
    end if;
    new.slug_changed_at := observed;
  else new.slug_changed_at := old.slug_changed_at;
  end if;
  new.session_version := old.session_version + case when new.password_hash is distinct from old.password_hash then 1 else 0 end;
  return new;
end $$;
drop trigger if exists guard_account_changes on public.users;
create trigger guard_account_changes before update on public.users for each row execute function public.guard_account_changes();

create or replace function public.change_own_account(p_user uuid,p_expected_hash text,p_password_hash text,p_slug text)
returns jsonb language plpgsql set search_path = public as $$
declare account public.users;
begin
  select * into account from public.users where id=p_user for update;
  if not found or account.password_hash is distinct from p_expected_hash or account.locked_until>clock_timestamp() then
    raise exception 'Your account changed or was suspended. Sign in again before changing it.';
  end if;
  if (p_password_hash is null) = (p_slug is null) then raise exception 'Choose one account change.'; end if;
  if p_slug is not null and (length(p_slug)<3 or length(p_slug)>40 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$') then raise exception 'Choose a valid user ID.'; end if;
  if p_password_hash is not null and p_password_hash !~ '^\$2[aby]\$12\$[./A-Za-z0-9]{53}$' then raise exception 'Invalid password hash.'; end if;
  update public.users set password_hash=coalesce(p_password_hash,password_hash),slug=coalesce(p_slug,slug) where id=p_user returning * into account;
  return to_jsonb(account)-'password_hash';
end $$;
revoke all on function public.change_own_account(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.change_own_account(uuid,text,text,text) to service_role;

-- Upgrade existing sign-in installations so newly issued cookies carry the current session version.
create or replace function public.finalize_login(p_user uuid,p_email text,p_password_hash text,p_matched boolean)
returns jsonb language plpgsql set search_path = public as $$
declare current_user_row public.users; observed timestamptz; failures int;
begin
  select * into current_user_row from public.users where id=p_user for update;
  if not found then return jsonb_build_object('status','invalid'); end if;
  observed := clock_timestamp();
  if current_user_row.email is distinct from p_email or current_user_row.password_hash is distinct from p_password_hash then
    return jsonb_build_object('status','invalid');
  end if;
  if current_user_row.locked_until>observed then return jsonb_build_object('status','locked','locked_until',current_user_row.locked_until); end if;
  if p_matched is true then
    update public.users set failed_attempts=0,locked_until=null where id=p_user;
    return jsonb_build_object('status','authenticated','user',jsonb_build_object(
      'id',current_user_row.id,'email',current_user_row.email,'name',current_user_row.name,'slug',current_user_row.slug,'tags',current_user_row.tags,
      'session_version',current_user_row.session_version,'slug_changed_at',current_user_row.slug_changed_at,
      'profile_type',to_jsonb(current_user_row)->'profile_type'
    ));
  end if;
  failures := coalesce(current_user_row.failed_attempts,0)+1;
  update public.users set failed_attempts=case when failures>=5 then 0 else failures end,
    locked_until=case when failures>=5 then observed+interval '10 minutes' else null end where id=p_user;
  return jsonb_build_object('status','invalid');
end $$;
revoke all on function public.finalize_login(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.finalize_login(uuid,text,text,boolean) to service_role;

-- ===== 19/24: hosted-assets.sql =====
-- Source SHA-256: bb25a8a324c2babd5b5a49052b22298e704857d8f109e386c30122caab4407f9
-- Apply after the existing migrations, including events-commerce.sql and knowledge-visibility.sql.
-- Uploads are separate from files/chunks: store assets never become persona knowledge.

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  name text not null, storage_path text not null unique,
  mime text not null, size bigint not null check (size between 1 and 52428800),
  bucket text not null default 'persona-assets' check(bucket in ('persona-assets','backgrounds')),
  purpose text not null check (purpose in ('media','delivery')),
  status text not null default 'pending' check (status in ('pending','ready')),
  created_at timestamptz not null default now(),
  unique(owner_id,id),
  check (storage_path like owner_id::text || '/' || id::text || '.%')
);
create index if not exists assets_owner_idx on public.assets(owner_id);
alter table public.assets enable row level security;
revoke all on public.assets from public,anon,authenticated;
grant all on public.assets to service_role;
alter table public.offerings add column if not exists delivery_asset_id uuid;
alter table public.offerings add column if not exists updated_at timestamptz not null default now();
create or replace function public.touch_store_item() returns trigger language plpgsql set search_path=public as $$
begin new.updated_at:=clock_timestamp(); return new; end $$;
drop trigger if exists store_item_updated on public.offerings;
create trigger store_item_updated before update on public.offerings for each row execute function public.touch_store_item();
alter table public.offerings add column if not exists delivery_kind text not null default 'file' check (delivery_kind in ('file','service'));
alter table public.purchases add column if not exists delivery_asset_id uuid;
alter table public.purchases add column if not exists delivery_kind text not null default 'file' check (delivery_kind in ('file','service'));
-- Keep snapshots and old receipts intact. New checkouts require a hosted asset or service fulfillment.
create index if not exists purchases_owner_email_idx on public.purchases(owner_id,buyer_email,created_at desc);
create index if not exists purchases_owner_phone_idx on public.purchases(owner_id,buyer_phone,created_at desc);
update public.purchases set buyer_email=lower(trim(buyer_email)),buyer_phone=regexp_replace(coalesce(buyer_phone,''),'[^0-9+]','','g');
do $$ begin
  if not exists(select 1 from pg_constraint where conname='offerings_owned_delivery_asset') then
    alter table public.offerings add constraint offerings_owned_delivery_asset foreign key(owner_id,delivery_asset_id) references public.assets(owner_id,id);
  end if;
  if not exists(select 1 from pg_constraint where conname='purchases_owned_delivery_asset') then
    alter table public.purchases add constraint purchases_owned_delivery_asset foreign key(owner_id,delivery_asset_id) references public.assets(owner_id,id);
  end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('persona-assets','persona-assets',false,52428800,array['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/epub+zip','text/plain','video/mp4','video/webm','audio/mpeg','audio/wav','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
update storage.buckets set public=false where id in ('files','backgrounds');
-- Register previous cover/image uploads in place, without copying or indexing their contents.
insert into public.assets(id,owner_id,name,storage_path,mime,size,purpose,status,bucket)
select split_part(split_part(o.name,'/',2),'.',1)::uuid,u.id,split_part(o.name,'/',2),o.name,
  o.metadata->>'mimetype',case when o.metadata->>'size' ~ '^[0-9]{1,8}$' then (o.metadata->>'size')::bigint end,'media','ready','backgrounds'
from storage.objects o join public.users u on split_part(o.name,'/',1)=u.id::text
where o.bucket_id='backgrounds' and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')
  and case when o.metadata->>'size' ~ '^[0-9]{1,8}$' then (o.metadata->>'size')::bigint end between 1 and 52428800
on conflict(id) do nothing;
-- Restrictive policies override any broad permissive policy previously installed.
drop policy if exists persona_private_objects on storage.objects;
create policy persona_private_objects on storage.objects as restrictive for all to anon,authenticated
using(bucket_id not in ('files','persona-assets','backgrounds')) with check(bucket_id not in ('files','persona-assets','backgrounds'));

-- ===== 20/24: tenant-boundaries.sql =====
-- Source SHA-256: e138dae1a6b6b14eb7b747b47314a3ee953cf16aedd933b2fea9bf821c6214d1
-- Apply after hosted-assets.sql. Transaction aborts if legacy foreign-owner references exist.
-- Service role bypasses RLS, so enforce ownership and relationship boundaries in the database too.

drop function if exists public.set_embeddings(jsonb);
create or replace function public.set_embeddings(items jsonb, p_owner uuid)
returns void language sql set search_path=public,extensions as $$
  update public.chunks c set embedding=(i->>'embedding')::extensions.vector(768)
  from jsonb_array_elements(items) i where c.id=(i->>'id')::bigint and c.owner_id=p_owner
$$;
revoke all on function public.set_embeddings(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.set_embeddings(jsonb,uuid) to service_role;
create or replace function public.check_tenant_reference() returns trigger
language plpgsql set search_path=public as $$
declare values_json jsonb; field_name text; target_table text; target_id text; valid_reference boolean; pair text;
begin
  values_json:=to_jsonb(new);
  if new.owner_id is null or (tg_op='UPDATE' and new.owner_id is distinct from old.owner_id) then
    raise exception 'Account ownership cannot be changed.';
  end if;
  foreach pair in array coalesce(tg_argv, array[]::text[]) loop
    field_name:=split_part(pair,':',1); target_table:=split_part(pair,':',2); target_id:=values_json->>field_name;
    if target_id is not null then
      execute format('select exists(select 1 from public.%I where id::text=$1 and owner_id=$2)',target_table)
        into valid_reference using target_id,new.owner_id;
      if not valid_reference then raise exception 'Referenced record is not available in this account.'; end if;
    end if;
  end loop;
  if tg_table_name='chunks' then
    target_table:=case new.source_type when 'file' then 'files' when 'post' then 'posts' else null end;
    if target_table is null then raise exception 'Unknown knowledge source.'; end if;
    execute format('select exists(select 1 from public.%I where id=$1 and owner_id=$2)',target_table)
      into valid_reference using new.source_id,new.owner_id;
    if not valid_reference then raise exception 'Knowledge source is not available in this account.'; end if;
  end if;
  if tg_table_name='purchases' then
    if new.delivery_kind='file' and new.delivery_asset_id is not null and new.status in ('paid','free') and (tg_op='INSERT' or old.status not in ('paid','free')) then
      new.fulfillment_status:='fulfilled';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.check_tenant_reference() from public,anon,authenticated;
grant execute on function public.check_tenant_reference() to service_role;
do $$ declare table_name text; references_sql text; begin
  foreach table_name in array array['files','folders','topics','posts','templates','chunks','chat_log','profiles','contributions','offerings','profile_submissions','site_settings','updates','enquiries','event_responses','purchases','payment_accounts','public_actions','studio_reviews','studio_chat','admin_presence','assets'] loop
    references_sql:=case table_name
      when 'files' then '''folder_id:folders'',''topic_id:topics'''
      when 'folders' then '''parent_id:folders'''
      when 'posts' then '''topic_id:topics'',''template_id:templates'''
      when 'offerings' then '''contribution_id:contributions'',''delivery_asset_id:assets'''
      when 'event_responses' then '''event_id:updates'''
      when 'purchases' then '''delivery_asset_id:assets'''
      else '' end;
    execute format('drop trigger if exists tenant_reference_boundary on public.%I',table_name);
    execute format('create trigger tenant_reference_boundary before insert or update on public.%I for each row execute function public.check_tenant_reference(%s)',table_name,references_sql);
  end loop;
end $$;
-- Validate existing relationships without modifying customer content.
do $$ declare pair text; child_table text; field_name text; parent_table text; invalid boolean; begin
  foreach pair in array array['files:folder_id:folders','files:topic_id:topics','folders:parent_id:folders','posts:topic_id:topics','posts:template_id:templates','offerings:contribution_id:contributions','event_responses:event_id:updates'] loop
    child_table:=split_part(pair,':',1); field_name:=split_part(pair,':',2); parent_table:=split_part(pair,':',3);
    execute format('select exists(select 1 from public.%I c join public.%I p on p.id=c.%I where c.owner_id is distinct from p.owner_id)',child_table,parent_table,field_name) into invalid;
    if invalid then raise exception 'Legacy account references require repair before deploying tenant boundaries.'; end if;
  end loop;
end $$;

-- ===== 21/24: tenant-trigger-repair.sql =====
-- Source SHA-256: 25e60943aac6dbfeb1cdf479d8951beb011143f3505a77be0e051aae3613ed66
-- Repairs the no-argument trigger upload error after tenant-boundaries.sql.
-- Replaces only the function; existing triggers and account checks remain in place.

create or replace function public.check_tenant_reference() returns trigger
language plpgsql set search_path=public as $$
declare values_json jsonb; field_name text; target_table text; target_id text; valid_reference boolean; pair text;
begin
  values_json:=to_jsonb(new);
  if new.owner_id is null or (tg_op='UPDATE' and new.owner_id is distinct from old.owner_id) then
    raise exception 'Account ownership cannot be changed.';
  end if;
  foreach pair in array coalesce(tg_argv, array[]::text[]) loop
    field_name:=split_part(pair,':',1); target_table:=split_part(pair,':',2); target_id:=values_json->>field_name;
    if target_id is not null then
      execute format('select exists(select 1 from public.%I where id::text=$1 and owner_id=$2)',target_table)
        into valid_reference using target_id,new.owner_id;
      if not valid_reference then raise exception 'Referenced record is not available in this account.'; end if;
    end if;
  end loop;
  if tg_table_name='chunks' then
    target_table:=case new.source_type when 'file' then 'files' when 'post' then 'posts' else null end;
    if target_table is null then raise exception 'Unknown knowledge source.'; end if;
    execute format('select exists(select 1 from public.%I where id=$1 and owner_id=$2)',target_table)
      into valid_reference using new.source_id,new.owner_id;
    if not valid_reference then raise exception 'Knowledge source is not available in this account.'; end if;
  end if;
  if tg_table_name='purchases' then
    if new.delivery_kind='file' and new.delivery_asset_id is not null and new.status in ('paid','free') and (tg_op='INSERT' or old.status not in ('paid','free')) then
      new.fulfillment_status:='fulfilled';
    end if;
  end if;
  return new;
end $$;

-- ===== 22/24: item-quantity.sql =====
-- Source SHA-256: a2e1c6f4cbfbd2f11edd0ca3a379c59bbd720b8b92afda75ec0c42ba17891b04
-- Run after hosted-assets.sql and tenant-boundaries.sql. Safe to re-run.
-- NULL quantity is unlimited. Limited items reserve one unit per checkout.

alter table public.offerings add column if not exists quantity integer check (quantity between 0 and 1000000000);
alter table public.purchases add column if not exists inventory_reserved boolean not null default false;

create or replace function public.change_item_inventory(p_owner uuid,p_kind text,p_item text,p_change integer)
returns boolean language plpgsql security invoker set search_path=public as $$
declare stock integer; document jsonb; position integer; stock_text text;
begin
  if p_owner is null or p_change not in (-1,1) or p_change is null then raise exception 'Invalid inventory operation.'; end if;
  if p_kind='offering' then
    select quantity into stock from public.offerings where owner_id=p_owner and id::text=p_item for update;
    if not found then
      if p_change=1 then return false; end if;
      raise exception 'Item is not available in this account.';
    end if;
    if stock is null then return false; end if;
    if stock+p_change<0 then raise exception 'This item is sold out.'; end if;
    update public.offerings set quantity=least(1000000000,stock+p_change),updated_at=clock_timestamp() where owner_id=p_owner and id::text=p_item;
  elsif p_kind='product' then
    select portfolio into document from public.site_settings where owner_id=p_owner for update;
    select (ordinality-1)::integer,value->>'quantity' into position,stock_text
      from jsonb_array_elements(coalesce(document->'products','[]'::jsonb)) with ordinality where value->>'id'=p_item;
    if not found then
      if p_change=1 then return false; end if;
      raise exception 'Item is not available in this account.';
    end if;
    if stock_text is null then return false; end if;
    if stock_text !~ '^\d+$' then raise exception 'Item quantity is invalid.'; end if;
    stock:=stock_text::integer;
    if stock>1000000000 or stock+p_change<0 then raise exception 'This item is sold out.'; end if;
    update public.site_settings set portfolio=jsonb_set(document,array['products',position::text,'quantity'],to_jsonb(least(1000000000,stock+p_change))),updated_at=clock_timestamp() where owner_id=p_owner;
  else raise exception 'Unknown item type.';
  end if;
  return true;
end $$;

create or replace function public.reserve_purchase_inventory() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
  if new.owner_id is null or (tg_op='UPDATE' and new.owner_id is distinct from old.owner_id) then raise exception 'Account ownership cannot be changed.'; end if;
  if tg_op='INSERT' then
    new.inventory_reserved:=false;
    perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text||':checkout:'||new.request_id::text,0));
    if exists(select 1 from public.purchases where owner_id=new.owner_id and request_id=new.request_id) then return new; end if;
    if new.status in ('pending','free','paid') then
      new.inventory_reserved:=public.change_item_inventory(new.owner_id,new.item_kind,new.item_id,-1);
    end if;
  else
    if (new.item_kind,new.item_id) is distinct from (old.item_kind,old.item_id) then raise exception 'A purchase item cannot be changed.'; end if;
    new.inventory_reserved:=old.inventory_reserved;
    if old.inventory_reserved and old.status='pending' and new.status='failed' and old.razorpay_order_id is null and new.razorpay_order_id is null then
      perform public.change_item_inventory(old.owner_id,old.item_kind,old.item_id,1);
      new.inventory_reserved:=false;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists purchase_inventory_boundary on public.purchases;
create trigger purchase_inventory_boundary before insert or update on public.purchases for each row execute function public.reserve_purchase_inventory();
revoke all on function public.change_item_inventory(uuid,text,text,integer),public.reserve_purchase_inventory() from public,anon,authenticated;
grant execute on function public.change_item_inventory(uuid,text,text,integer),public.reserve_purchase_inventory() to service_role;

-- ===== 23/24: store-currency.sql =====
-- Source SHA-256: 9e7185276cd4fac85a0611a67c9c9ce0d44d68285c5b695adf88fd04f8222470
-- Apply after portfolio.sql and profile setup. Updates only the selected owner's catalogue.

create or replace function public.save_store_currency(p_owner uuid, p_currency text, p_expected_version timestamptz)
returns void language plpgsql set search_path = public as $$
declare current_site public.site_settings; products jsonb;
begin
  if p_currency not in ('INR','USD','EUR','GBP','AUD','CAD','SGD','AED') or p_currency is null then raise exception 'Choose a supported Store currency.'; end if;
  -- Match the inventory lock order for offerings, then portfolio products.
  perform 1 from public.offerings where owner_id=p_owner order by id for update;
  select * into current_site from public.site_settings where owner_id=p_owner for update;
  if not found then
    if p_expected_version is not null then raise exception 'Your settings changed. Reload before applying Store currency.'; end if;
    insert into public.site_settings(owner_id,page,portfolio,updated_at) values(p_owner,'{}'::jsonb,'{}'::jsonb,clock_timestamp())
      on conflict(owner_id) do nothing returning * into current_site;
    if not found then raise exception 'Your settings changed. Reload before applying Store currency.'; end if;
  elsif current_site.updated_at is distinct from p_expected_version then raise exception 'Your settings changed. Reload before applying Store currency.';
  end if;
  select coalesce(jsonb_agg(jsonb_set(item,'{currency}',to_jsonb(p_currency)) order by ord),'[]'::jsonb)
    into products from jsonb_array_elements(coalesce(current_site.portfolio->'products','[]'::jsonb)) with ordinality as entries(item,ord);
  update public.offerings set currency=p_currency,updated_at=clock_timestamp() where owner_id=p_owner;
  update public.site_settings set page=jsonb_set(coalesce(page,'{}'::jsonb),'{currency}',to_jsonb(p_currency)),
    portfolio=jsonb_set(coalesce(portfolio,'{}'::jsonb),'{products}',products),updated_at=clock_timestamp() where owner_id=p_owner;
end $$;
revoke all on function public.save_store_currency(uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.save_store_currency(uuid,text,timestamptz) to service_role;

-- ===== 24/24: master-rbac.sql =====
-- Source SHA-256: e855f2b099380383f7ae1f7047cbf80336d50cf4fe4a1e28034756a613807f04
-- Existing installations: run after admin-experience.sql. Safe to rerun.

drop trigger if exists profile_tags_refresh_visibility on public.profile_tags;
alter table public.profile_tags drop constraint if exists profile_tags_key_check;
alter table public.users add column if not exists profile_type text check (profile_type in ('individual','organisation'));
-- Move former parent tags to the account's onboarding type, then flatten tags.
update public.users set profile_type='organisation' where profile_type is null and 'organisation'=any(tags);
update public.users set profile_type='individual' where profile_type is null and 'individual-profile'=any(tags);
update public.users set tags=array_remove(array_remove(tags,'organisation'),'individual-profile') where tags && array['organisation','individual-profile'];
alter table public.profile_tags drop column if exists parent_key;
alter table public.profile_tags drop column if exists category;
delete from public.profile_tags where key in ('organisation','individual-profile');
alter table public.profile_tags add constraint profile_tags_key_check check (
  key in ('hero','special','private','university','hospital','contributors','standard','founders','god','fraud','scammer','narration-setter','gov-departments','commercial-enterprises','community','manufacturer')
  or key ~ '^custom-[a-z0-9]+(-[a-z0-9]+)*$'
);
-- Existing published or draft profiles keep working; new accounts choose a type.
do $$ begin
  if to_regclass('public.profiles') is not null then
    update public.users u set profile_type='individual' where profile_type is null and exists(select 1 from public.profiles p where p.owner_id=u.id);
  end if;
end $$;
alter table public.profile_tags add column if not exists permissions text[] not null default array['profile','content','knowledge','commerce','enquiries','community'];
alter table public.profile_tags drop constraint if exists profile_tags_permissions_check;
alter table public.profile_tags add constraint profile_tags_permissions_check check (
  permissions <@ array['profile','content','knowledge','commerce','enquiries','community']::text[]
  and array_position(permissions,null) is null
);
-- Preserve custom tag keys, assignments, permissions and privacy when a label
-- overlaps a newly seeded tag. Its display name gets a bounded suffix.
do $$
declare tag record; candidate text; suffix text; attempt integer;
begin
  for tag in select key,label from public.profile_tags where key like 'custom-%' and lower(label) in
    ('university','hospital','contributors','standard','founders','god','fraud','scammer','narration setter','gov-departments','commercial/enterprises','community','manufacturer')
  loop
    attempt := 1;
    loop
      suffix := case when attempt=1 then ' (custom)' else ' (custom ' || attempt || ')' end;
      candidate := left(tag.label,40-length(suffix)) || suffix;
      exit when not exists(select 1 from public.profile_tags where lower(label)=lower(candidate));
      attempt := attempt+1;
    end loop;
    update public.profile_tags set label=candidate where key=tag.key;
  end loop;
end $$;
insert into public.profile_tags(key,label,visibility) values
  ('university','University','public'), ('hospital','Hospital','public'),
  ('contributors','Contributors','public'), ('standard','Standard','public'),
  ('founders','Founders','public'), ('god','God','public'), ('fraud','Fraud','public'),
  ('scammer','Scammer','public'), ('narration-setter','Narration Setter','public'),
  ('gov-departments','Gov-Departments','public'),
  ('commercial-enterprises','Commercial/Enterprises','public'),
  ('community','Community','public'), ('manufacturer','Manufacturer','public')
on conflict (key) do nothing;

create or replace function public.refresh_tag_visibility() returns trigger language plpgsql set search_path = public as $$
begin
  if new.key<>old.key then raise exception 'Tag keys cannot be changed'; end if;
  if old.key not like 'custom-%' and (new.label<>old.label or new.visibility<>old.visibility) then raise exception 'Protected tag names and visibility cannot be changed'; end if;
  if new.visibility is distinct from old.visibility then update users set tags=tags where new.key=any(tags); end if;
  return new;
end $$;
create trigger profile_tags_refresh_visibility after update on public.profile_tags for each row execute function public.refresh_tag_visibility();

create or replace function public.choose_profile_type(p_user uuid,p_type text) returns jsonb language plpgsql set search_path=public as $$
declare account public.users;
begin
  if p_type is null or p_type not in ('individual','organisation') then raise exception 'Choose Individual or Organisation'; end if;
  select * into account from public.users where id=p_user for update;
  if not found then raise exception 'Account not found'; end if;
  if account.profile_type is not null and account.profile_type<>p_type then raise exception 'Your profile type has already been chosen'; end if;
  update public.users set profile_type=p_type where id=p_user;
  return jsonb_build_object('profile_type',p_type);
end $$;
revoke all on function public.choose_profile_type(uuid,text) from public,anon,authenticated;
grant execute on function public.choose_profile_type(uuid,text) to service_role;
-- Refresh the existing login RPC as part of this upgrade so a saved profile
-- type is returned immediately on sign-in, including unfinished onboarding.
create or replace function public.finalize_login(p_user uuid,p_email text,p_password_hash text,p_matched boolean)
returns jsonb language plpgsql set search_path=public as $$
declare account public.users; observed timestamptz; failures int;
begin
  select * into account from public.users where id=p_user for update;
  if not found then return jsonb_build_object('status','invalid'); end if;
  observed := clock_timestamp();
  if account.email is distinct from p_email or account.password_hash is distinct from p_password_hash then return jsonb_build_object('status','invalid'); end if;
  if account.locked_until>observed then return jsonb_build_object('status','locked','locked_until',account.locked_until); end if;
  if p_matched is true then
    update public.users set failed_attempts=0,locked_until=null where id=p_user;
    return jsonb_build_object('status','authenticated','user',jsonb_build_object(
      'id',account.id,'email',account.email,'name',account.name,'slug',account.slug,'tags',account.tags,
      'session_version',coalesce((to_jsonb(account)->>'session_version')::bigint,0),'slug_changed_at',to_jsonb(account)->'slug_changed_at',
      'profile_type',account.profile_type));
  end if;
  failures := coalesce(account.failed_attempts,0)+1;
  update public.users set failed_attempts=case when failures>=5 then 0 else failures end,
    locked_until=case when failures>=5 then observed+interval '10 minutes' else null end where id=p_user;
  return jsonb_build_object('status','invalid');
end $$;
revoke all on function public.finalize_login(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.finalize_login(uuid,text,text,boolean) to service_role;
revoke all on public.profile_tags from anon,authenticated;
grant all on public.profile_tags to service_role;

-- Optional trusted provisioning of the first platform owner.
-- Ownership is derived from SUPERADMIN_EMAILS in the application, not a database role flag.
DO $bootstrap_owner$
DECLARE
  owner_email text := lower(btrim(current_setting('persona.bootstrap_owner_email')));
  owner_slug text := btrim(current_setting('persona.bootstrap_owner_slug'));
  owner_hash text := btrim(current_setting('persona.bootstrap_owner_password_hash'));
BEGIN
  IF owner_email = '' AND owner_slug = '' AND owner_hash = '' THEN RETURN; END IF;
  IF owner_email = '' OR owner_slug = '' OR owner_hash = '' THEN
    RAISE EXCEPTION 'Fill all three owner values, or leave all three blank.';
  END IF;
  IF length(owner_email) > 254 OR owner_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Enter a valid owner email address.';
  END IF;
  IF length(owner_slug) < 3 OR length(owner_slug) > 40 OR owner_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Owner user ID must be 3-40 lowercase letters/digits with optional single hyphens.';
  END IF;
  IF owner_hash !~ '^\$2[aby]\$12\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'Provide a bcrypt password hash with cost 12.';
  END IF;
  INSERT INTO public.users(email,name,slug,password_hash)
  VALUES(owner_email,'Platform owner',owner_slug,owner_hash);
END
$bootstrap_owner$;

COMMIT;
