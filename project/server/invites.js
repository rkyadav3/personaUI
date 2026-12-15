// Global tables (users, invite_codes): admin only. The route layer checks isAdmin before calling these.
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { BUCKET } from './config.js';
import { isSuperAdminEmail, normCode } from './auth.js';
import { raw, run, paged } from './supabase.js';
import { HttpError } from './http.js';
import { createTagService } from './tags.js';
import { normalizeTags } from '../shared/governance.js';
import { normalizePlatformPermissions } from '../shared/rbac.js';
import { requirePlatformPermission } from './rbac.js';
import { isJobsProfileAccount } from '../shared/jobsProfile.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O/1/I
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Customer management may only touch admin (customer) accounts. SuperAdmin accounts are provisioned by the
// platform operator and can never be edited, suspended, reset or deleted from the app, including by another
// SuperAdmin or through the Studio assistant.
async function customerAccount(db, targetUserId, columns = '*') {
  if (typeof targetUserId !== 'string' || !UUID_RE.test(targetUserId)) throw new HttpError(400, 'Choose a valid customer account.');
  const [user] = await run(db.from('users').select(columns).eq('id', targetUserId).limit(1));
  if (!user) throw new HttpError(404, 'Customer account not found.');
  if (isSuperAdminEmail(user.email)) throw new HttpError(403, 'SuperAdmin accounts cannot be changed from customer management.');
  return user;
}

async function makeCode(db) {
  for (;;) {
    const c = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    if (!(await run(db.from('invite_codes').select('id').eq('code', c))).length) return c;
  }
}

// Platform owners (SuperAdmins) may create large or non-expiring links. Every other admin gets a small,
// always-expiring link, so a leaked link from a customer account cannot be used to onboard people indefinitely.
export const INVITE_LIMITS = Object.freeze({
  owner: Object.freeze({ maxUses: 1000, minDays: 0, maxDays: 365 }),
  admin: Object.freeze({ maxUses: 25, minDays: 1, maxDays: 30 }),
});

export async function createInvite(uid, { label, maxUses = 1, days = 14 } = {}, db) {
  if (!Number.isInteger(Number(maxUses)) || Number(maxUses) < 1 || Number(maxUses) > INVITE_LIMITS.owner.maxUses || !Number.isInteger(Number(days)) || Number(days) < 0 || Number(days) > INVITE_LIMITS.owner.maxDays) throw new HttpError(400, 'Use 1–1000 invite uses and an expiry of 0–365 days.');
  db ||= raw();
  const [creator] = await run(db.from('users').select('id,name,email').eq('id', uid).limit(1));
  if (!creator) throw new HttpError(404, 'Creator account not found.');
  // The role comes from the stored account email, not from the caller, so every route (Studio, assistant) gets the same limits.
  if (!isSuperAdminEmail(creator.email)) {
    const { maxUses: limit, minDays, maxDays } = INVITE_LIMITS.admin;
    if (Number(maxUses) > limit || Number(days) < minDays || Number(days) > maxDays) throw new HttpError(403, `Your invite links can have at most ${limit} uses and must expire within ${minDays}–${maxDays} days.`);
  }
  const code = await makeCode(db);
  const expires = Number(days) > 0 ? new Date(Date.now() + Number(days) * 86400000).toISOString() : null;
  await run(db.from('invite_codes').insert({ code, label: String(label || '').trim().slice(0, 200) || null, max_uses: Number(maxUses), expires_at: expires, created_by: uid, creator_name: creator.name || null, creator_email: creator.email }));
  return code;
}

export const listInvites = () => paged(raw(), 'invite_codes', '*', q => q.order('created_at', { ascending: false }).order('id', { ascending: false }));
export async function listInviteHistory(user, db = raw()) {
  const codes = await paged(db, 'invite_codes', '*', q => (user.isSuperAdmin ? q : q.eq('created_by', user.id)).order('created_at', { ascending: false }).order('id', { ascending: false }));
  const redemptions = await paged(db, 'invite_redemptions', '*', q => (user.isSuperAdmin ? q : q.eq('created_by', user.id)).order('joined_at', { ascending: false }).order('id', { ascending: false }));
  const creatorIds = [...new Set(codes.map(code => code.created_by).filter(Boolean))];
  const creators = creatorIds.length ? await run(db.from('users').select('id,name,email').in('id', creatorIds)) : [];
  return { codes: codes.map(code => ({ ...code, creator: code.creator_email ? { name: code.creator_name, email: code.creator_email } : creators.find(creator => creator.id === code.created_by) || null })), redemptions };
}
export async function revokeInvite(id, user, db = raw()) {
  if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) throw new HttpError(400, 'Invalid invite.');
  let query = db.from('invite_codes').update({ revoked: true }).eq('id', id);
  if (!user.isSuperAdmin) query = query.eq('created_by', user.id);
  if (!(await run(query.select('id'))).length) throw new HttpError(404, 'Invite not found or it belongs to another user.');
}
export const listUsers = () => run(raw().from('users').select('email,name,slug,created_at,invite_code_id').order('created_at', { ascending: false }));

export async function validateInvite(code) {
  const c = normCode(code);
  if (!c) return { ok: false, error: 'No invite code provided.' };
  const [r] = await run(raw().from('invite_codes').select('id,code,label,max_uses,uses,expires_at,revoked').eq('code', c));
  if (!r) return { ok: false, error: "Invalid invite code or link." };
  if (r.revoked) return { ok: false, error: "This invite link has been revoked." };
  const exp = r.expires_at ? new Date(r.expires_at) : null;
  if (exp && exp < new Date()) return { ok: false, error: "This invite link has expired." };
  if ((r.uses || 0) >= (r.max_uses || 1)) return { ok: false, error: "This invite link has already been used up." };
  return {
    ok: true,
    code: r.code,
    label: r.label,
    expires_at: r.expires_at,
    max_uses: r.max_uses,
    uses: r.uses,
  };
}

export async function listUsersDetailed(actor, database = raw, jobSeekers = false) {
  const db = database();
  if (actor && !actor.isSuperAdmin) {
    requirePlatformPermission(actor, 'profiles.edit');
    const [users, tags] = await Promise.all([
      paged(db, 'users', 'id,name,email,slug,tags,profile_type,job_seeker,profile_private,platform_permissions,approval_status,created_at,locked_until', q => q.order('created_at', { ascending: false })),
      run(db.from('profile_tags').select('key,permissions,platform_permissions')),
    ]);
    const protectedTags = new Set(tags.filter(tag => tag.platform_permissions?.length).map(tag => tag.key));
    return users.filter(person => isJobsProfileAccount(person, tags) === jobSeekers && !isSuperAdminEmail(person.email) && !person.platform_permissions?.length && !person.tags?.some(tag => protectedTags.has(tag)))
      .map(({ platform_permissions, ...person }) => ({ ...person, isAdmin: true, isSuperAdmin: false, isLocked: Boolean(person.locked_until && Date.parse(person.locked_until) > Date.now()) }));
  }
  const [users, codes, profiles, tags] = await Promise.all([
    paged(db, 'users', 'id,email,name,slug,tags,profile_private,profile_type,job_seeker,platform_permissions,approval_status,profile_created_by,created_at,invite_code_id,failed_attempts,locked_until', q => q.order('created_at', { ascending: false }).order('id', { ascending: false })),
    run(db.from('invite_codes').select('id,code,label')),
    run(db.from('profiles').select('owner_id,status,name,designation')).catch(() => []),
    run(db.from('profile_tags').select('key,permissions')),
  ]);
  const inviteMap = new Map((codes || []).map(c => [c.id, c]));
  const profileMap = new Map((profiles || []).map(p => [p.owner_id, p]));
  const now = new Date();

  return (users || []).filter(person => isJobsProfileAccount(person, tags) === jobSeekers).map(u => {
    const inv = u.invite_code_id ? inviteMap.get(u.invite_code_id) : null;
    const p = profileMap.get(u.id);
    const lockedUntil = u.locked_until ? new Date(u.locked_until) : null;
    const isLocked = Boolean(lockedUntil && lockedUntil > now);
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      slug: u.slug,
      created_at: u.created_at,
      failed_attempts: u.failed_attempts || 0,
      locked_until: u.locked_until,
      isLocked,
      invite_code: inv?.code || null,
      invite_label: inv?.label || null,
      profile_status: p?.status || 'none',
      designation: p?.designation || null,
      isAdmin: !isSuperAdminEmail(u.email),
      isSuperAdmin: isSuperAdminEmail(u.email),
      tags: u.tags || [], profile_private: u.profile_private, profileType: u.profile_type || null, platformPermissions:u.platform_permissions || [], approval_status:u.approval_status, profile_created_by:u.profile_created_by
    };
  });
}

export async function updateUser(targetUserId, { name, email, slug, tags, platformPermissions }, actor, database = raw) {
  const delegated = actor && !actor.isSuperAdmin;
  if (actor) requirePlatformPermission(actor, 'profiles.edit');
  if (delegated && platformPermissions !== undefined) throw new HttpError(403, 'Only Superadmin can change platform access.');
  const db = database();
  const user = await customerAccount(db, targetUserId);

  let delegatedTags;
  if (delegated) {
    delegatedTags = await run(db.from('profile_tags').select('key,label,visibility,platform_permissions'));
    const protectedTags = new Set(delegatedTags.filter(tag => tag.platform_permissions?.length).map(tag => tag.key));
    if (isSuperAdminEmail(user.email) || user.platform_permissions?.length || user.tags?.some(tag => protectedTags.has(tag)) || Array.isArray(tags) && tags.some(tag => protectedTags.has(tag))) throw new HttpError(403, 'Only Superadmin can edit platform staff or assign platform access tags.');
  }

  const updates = {};
  if (platformPermissions !== undefined) { try { updates.platform_permissions=normalizePlatformPermissions(platformPermissions); } catch(error) { throw new HttpError(400,error.message); } }
  if (tags !== undefined) {
    const definitions = delegatedTags || await createTagService(() => db).list(true);
    try { updates.tags = normalizeTags(tags, definitions); } catch (error) { throw new HttpError(400, error.message); }
  }
  if (name !== undefined) updates.name = String(name || '').trim().slice(0, 120) || null;
  if (email !== undefined) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 254) throw new HttpError(400, 'Invalid email address.');
    // SuperAdmin access is derived from the login email, so assigning a reserved owner email would promote the account.
    if (isSuperAdminEmail(cleanEmail)) throw new HttpError(403, 'This email is reserved for a platform owner and cannot be assigned to a customer.');
    if (cleanEmail !== user.email) {
      const existing = await run(db.from('users').select('id').eq('email', cleanEmail));
      if (existing.length) throw new HttpError(409, 'An account with that email already exists.');
      updates.email = cleanEmail;
    }
  }
  if (slug !== undefined) {
    const cleanSlug = (slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug) || cleanSlug.length < 3 || cleanSlug.length > 40) throw new HttpError(400, 'Use 3–40 lowercase letters, numbers or single hyphens for the username.');
    if (cleanSlug !== user.slug) {
      const existing = await run(db.from('users').select('id').eq('slug', cleanSlug));
      if (existing.length) throw new HttpError(409, 'A user with that username already exists.');
      updates.slug = cleanSlug;
    }
  }

  if (Object.keys(updates).length > 0) {
    if (delegated) {
      const { error } = await db.rpc('update_staff_profile', { p_actor: actor.id, p_target: targetUserId, p_expected_email: user.email, p_updates: updates });
      if (error) throw new HttpError(error.code === '23505' ? 409 : 403, error.code === '23505' ? 'This email or username is already in use.' : 'Profile editing access or the profile changed. Refresh and try again.');
    } else await run(db.from('users').update(updates).eq('id', targetUserId));
  }
  return { ok: true };
}

export async function setUserLock(targetUserId, locked, currentAdminId) {
  if (typeof locked !== 'boolean') throw new HttpError(400, 'Choose lock or unlock.');
  if (targetUserId === currentAdminId) throw new HttpError(403, 'You cannot lock or suspend your own account.');
  const db = raw();
  await customerAccount(db, targetUserId, 'id,email');
  const locked_until = locked ? new Date(Date.now() + 365 * 86400000).toISOString() : null;
  await run(db.from('users').update({
    locked_until,
    failed_attempts: locked ? 5 : 0
  }).eq('id', targetUserId));
  return { ok: true };
}

export async function resetUserPassword(targetUserId, newPassword) {
  if (typeof newPassword !== 'string' || newPassword.length < 8) throw new HttpError(400, 'Password must be at least 8 characters long.');
  if (Buffer.byteLength(newPassword) > 72) throw new HttpError(400, 'Password is too long (maximum 72 characters).');
  const db = raw();
  await customerAccount(db, targetUserId, 'id,email');
  const hash = bcrypt.hashSync(newPassword, 12);
  // The users trigger bumps session_version when password_hash changes, which signs the customer out everywhere.
  await run(db.from('users').update({
    password_hash: hash,
    failed_attempts: 0,
    locked_until: null
  }).eq('id', targetUserId));
  return { ok: true };
}

export async function deleteUser(targetUserId, currentAdminId) {
  if (targetUserId === currentAdminId) throw new HttpError(403, 'You cannot delete your own account.');
  const db = raw();
  await customerAccount(db, targetUserId, 'id,email');

  // Clean up storage files if any
  try {
    const files = await run(db.from('files').select('storage_path').eq('owner_id', targetUserId));
    const paths = (files || []).map(f => f.storage_path).filter(Boolean);
    if (paths.length) {
      await db.storage.from(BUCKET).remove(paths);
    }
  } catch (e) {
    console.error('Storage cleanup note:', e.message);
  }

  // Delete from users (PostgreSQL foreign keys on delete cascade will remove child records)
  await run(db.from('users').delete().eq('id', targetUserId));
  return { ok: true };
}

export { normCode };
