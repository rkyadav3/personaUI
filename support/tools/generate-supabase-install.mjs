import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { projectRoot } from './paths.mjs';

const migrations = [
  'schema.sql', 'multitenant.sql', 'registration.sql', 'settings.sql', 'home.sql',
  'page.sql', 'portfolio.sql', 'engage.sql', 'events-commerce.sql',
  'studio-assistant.sql', 'studio-chat.sql', 'profile-questions.sql',
  'platform-governance.sql', 'platform-support.sql', 'admin-experience.sql',
  'knowledge-visibility.sql', 'security-hardening.sql', 'account-settings.sql',
  'hosted-assets.sql', 'tenant-boundaries.sql', 'tenant-trigger-repair.sql',
  'item-quantity.sql', 'store-currency.sql', 'master-rbac.sql',
  'workspaces.sql', 'organization-profiles.sql', 'website-integrations.sql', 'workspace-operations.sql',
  'collaboration-webhooks.sql', 'jobs-profiles.sql', 'staff-permissions.sql', 'tag-visibility.sql',
  'jobs-profile-home.sql',
];
const directory = path.join(projectRoot, 'supabase');
const output = path.join(directory, 'install.sql');
const actual = readdirSync(directory).filter(file => file.endsWith('.sql') && file !== 'install.sql');
if (actual.length !== migrations.length || actual.some(file => !migrations.includes(file))) {
  throw new Error('The SQL file list changed. Add every source script to the installer in dependency order.');
}

function bodyOf(source, filename) {
  const lines = source.replaceAll('\r\n', '\n').split('\n');
  const code = lines.map((line, index) => ({ text: line.trim(), index }))
    .filter(line => line.text && !line.text.startsWith('--'));
  const first = code[0], last = code.at(-1);
  if (first?.text.toLowerCase() === 'begin;') {
    if (last?.text.toLowerCase() !== 'commit;') throw new Error(`Unbalanced outer transaction in ${filename}.`);
    // Remove only the file's outer transaction, preserving all function bodies.
    lines[first.index] = '';
    lines[last.index] = '';
  } else if (last?.text.toLowerCase() === 'commit;') {
    throw new Error(`Unexpected transaction end in ${filename}.`);
  }
  return lines.join('\n').trimEnd();
}

const sources = migrations.map(filename => {
  const source = readFileSync(path.join(directory, filename), 'utf8');
  return { filename, source, hash: createHash('sha256').update(source).digest('hex') };
});
const tables = [...new Set(sources.flatMap(({ source }) =>
  [...source.matchAll(/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_][a-z\d_]*)\s*\(/gi)].map(match => match[1])))]
  .sort();
const tableList = tables.map(name => `    '${name}'`).join(',\n');
const sections = sources.map(({ filename, source, hash }, index) => [
  `-- ===== ${String(index + 1).padStart(2, '0')}/${migrations.length}: ${filename} =====`,
  `-- Source SHA-256: ${hash}`, bodyOf(source, filename), '',
].join('\n')).join('\n');

const sql = `-- Persona: complete fresh Supabase installation
-- Generated from all ${migrations.length} separate source scripts. Keep those scripts for later upgrades.
-- In a NEW Supabase project: SQL Editor > New query > paste this ENTIRE file > Run.
-- Use the SQL Editor's postgres/administrator connection. No external includes are needed.
-- This file creates ${tables.length} application tables, functions, indexes, triggers, RLS, and storage buckets.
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
${tableList}
  ]);
  IF existing_tables IS NOT NULL THEN
    RAISE EXCEPTION 'This installer requires a fresh database. App tables already exist: %. Use the separate migrations for an existing installation.', existing_tables;
  END IF;
END
$fresh_install_guard$;

CREATE SCHEMA IF NOT EXISTS extensions;

${sections}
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
  IF length(owner_email) > 254 OR owner_email !~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Enter a valid owner email address.';
  END IF;
  IF length(owner_slug) < 3 OR length(owner_slug) > 40 OR owner_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Owner user ID must be 3-40 lowercase letters/digits with optional single hyphens.';
  END IF;
  IF owner_hash !~ '^\\$2[aby]\\$12\\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'Provide a bcrypt password hash with cost 12.';
  END IF;
  INSERT INTO public.users(email,name,slug,password_hash)
  VALUES(owner_email,'Platform owner',owner_slug,owner_hash);
END
$bootstrap_owner$;

COMMIT;
`;

if (process.argv.includes('--check')) {
  if (!existsSync(output) || readFileSync(output, 'utf8') !== sql) {
    console.error('supabase/install.sql is missing or stale. Regenerate it with npm run db:bundle.');
    process.exitCode = 1;
  } else console.log(`Installer matches all ${sources.length} source scripts.`);
} else {
  writeFileSync(output, sql);
  console.log(`Created project/supabase/install.sql from ${sources.length} scripts (${tables.length} application tables).`);
}
