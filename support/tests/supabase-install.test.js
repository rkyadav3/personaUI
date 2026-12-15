import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const install = await readFile(new URL('../../project/supabase/install.sql', import.meta.url), 'utf8');
const owner = '11111111-1111-4111-8111-111111111111';
const expectedTables = [
  'admin_presence', 'api_security_buckets', 'assets', 'chat_log', 'chunks', 'contributions',
  'enquiries', 'event_responses', 'file_uploads', 'files', 'folders', 'invite_codes',
  'invite_redemptions', 'job_resumes', 'jobs', 'jobs_profiles', 'offering_ratings', 'offerings',
  'payment_accounts', 'persona_api_keys', 'persona_migrations', 'persona_requests',
  'persona_sessions', 'platform_health_checks', 'platform_sales', 'platform_settings',
  'platform_suggestions', 'posts', 'profile_submissions', 'profile_tags', 'profiles',
  'public_actions', 'purchases', 'site_settings', 'studio_chat', 'studio_reviews',
  'support_messages', 'support_tickets', 'templates', 'topics', 'updates', 'users',
  'webhook_deliveries', 'webhook_events', 'website_integrations', 'workspace_api_settings',
  'workspace_audit', 'workspace_invitations', 'workspace_members', 'workspace_webhooks',
  'workspaces',
];

async function freshSupabaseDatabase() {
  const db = new PGlite({ extensions: { vector, pgcrypto } });
  try {
    // Only Supabase-managed scaffolding is mocked; the complete application SQL
    // runs unchanged in PostgreSQL, with the real vector and crypto extensions.
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema storage; create schema extensions;
      grant usage on schema public,storage,extensions to anon,authenticated,service_role;
      alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
      alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb default '{}');
      alter table storage.objects enable row level security;
      grant all on storage.buckets,storage.objects to anon,authenticated,service_role;
      create policy legacy_storage_read on storage.objects for select to anon,authenticated using(true);
    `);
    return db;
  } catch (error) { await db.close(); throw error; }
}

test('one fresh installer creates the full protected schema, vector index and usable tenant triggers', async () => {
  const db = await freshSupabaseDatabase();
  try {
    await db.exec(install);
    const tables = await db.query("select tablename from pg_tables where schemaname='public' order by tablename");
    assert.deepEqual(tables.rows.map(row => row.tablename), expectedTables);
    const unprotected = await db.query("select relname from pg_class join pg_namespace n on n.oid=relnamespace where n.nspname='public' and relkind='r' and not relrowsecurity");
    assert.deepEqual(unprotected.rows, []);
    const buckets = await db.query('select id,public from storage.buckets order by id');
    assert.deepEqual(buckets.rows, [{ id: 'backgrounds', public: false }, { id: 'files', public: false }, { id: 'persona-assets', public: false }]);
    const indexes = await db.query("select indexdef from pg_indexes where schemaname='public' and indexname='chunks_embedding_idx'");
    assert.match(indexes.rows[0].indexdef, /USING hnsw/);
    const extensions = await db.query("select extname from pg_extension where extname in ('vector','pgcrypto') order by extname");
    assert.deepEqual(extensions.rows.map(row => row.extname), ['pgcrypto', 'vector']);
    const permissions = await db.query("select has_function_privilege('anon','public.set_embeddings(jsonb,uuid)','EXECUTE') as anon,has_function_privilege('service_role','public.set_embeddings(jsonb,uuid)','EXECUTE') as service");
    assert.deepEqual(permissions.rows[0], { anon: false, service: true });

    await db.exec(`
      insert into public.users(id,email,slug,password_hash) values('${owner}','owner@example.test','owner','test-hash');
      insert into public.files(owner_id,name,storage_path) values('${owner}','Document','${owner}/document.txt');
      insert into storage.objects(bucket_id,name) values('files','${owner}/document.txt');
    `);
    assert.equal((await db.query('select count(*)::int as total from public.files')).rows[0].total, 1, 'The repaired no-argument tenant trigger supports uploads.');
    assert.equal((await db.query('select session_version from public.users')).rows[0].session_version, 0);
    await db.exec('set role anon');
    assert.deepEqual((await db.query('select name from public.files')).rows, [], 'Public API roles cannot read private knowledge.');
    assert.deepEqual((await db.query('select name from storage.objects')).rows, [], 'The restrictive storage policy overrides the old broad read policy.');
    await db.exec('reset role');
  } finally { await db.close(); }
});

test('a failure near the end rolls back schema creation and storage changes together', async () => {
  const db = await freshSupabaseDatabase();
  try {
    const failingInstall = install.replace(/\nCOMMIT;\s*$/, '\nSELECT 1/0;\nCOMMIT;\n');
    assert.notEqual(failingInstall, install);
    await assert.rejects(db.exec(failingInstall), /division by zero/);
    await db.exec('rollback');
    assert.equal((await db.query("select to_regclass('public.users') as users")).rows[0].users, null);
    assert.equal((await db.query('select count(*)::int as total from storage.buckets')).rows[0].total, 0);
  } finally { await db.close(); }
});

test('the fresh installer refuses an existing application database and preserves its data', async () => {
  const db = await freshSupabaseDatabase();
  try {
    await db.exec(install);
    await db.exec(`insert into public.users(id,email,slug,password_hash) values('${owner}','kept@example.test','kept','test-hash')`);
    await assert.rejects(db.exec(install), /requires a fresh database.*already exist/i);
    await db.exec('rollback');
    assert.equal((await db.query('select email from public.users')).rows[0].email, 'kept@example.test');
    assert.equal((await db.query('select count(*)::int as total from storage.buckets where public=false')).rows[0].total, 3);
  } finally { await db.close(); }
});

test('optional owner provisioning creates only the configured account and stores its bcrypt hash', async () => {
  const db = await freshSupabaseDatabase();
  try {
    const hash = '$2b$12$' + 'A'.repeat(53);
    const configured = install
      .replace("persona.bootstrap_owner_email = ''", "persona.bootstrap_owner_email = 'Owner@Example.test'")
      .replace("persona.bootstrap_owner_slug = ''", "persona.bootstrap_owner_slug = 'platform-owner'")
      .replace("persona.bootstrap_owner_password_hash = ''", `persona.bootstrap_owner_password_hash = '${hash}'`);
    await db.exec(configured);
    const users = await db.query('select email,slug,password_hash,session_version from public.users');
    assert.deepEqual(users.rows, [{ email: 'owner@example.test', slug: 'platform-owner', password_hash: hash, session_version: 0 }]);
  } finally { await db.close(); }
});

test('incomplete owner configuration aborts the entire fresh installation', async () => {
  const db = await freshSupabaseDatabase();
  try {
    const incomplete = install.replace("persona.bootstrap_owner_email = ''", "persona.bootstrap_owner_email = 'owner@example.test'");
    await assert.rejects(db.exec(incomplete), /Fill all three owner values/);
    await db.exec('rollback');
    assert.equal((await db.query("select to_regclass('public.users') as users")).rows[0].users, null);
  } finally { await db.close(); }
});
