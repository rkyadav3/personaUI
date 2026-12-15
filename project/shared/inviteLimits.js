// Invite link limits by role. Platform owners (SuperAdmins) may create large or non-expiring links; every other
// admin gets a small link that always expires. server/invites.js enforces the same values when a link is created;
// keep the two in step. The Studio assistant and its tips read them from here so they work in the browser too.
export const INVITE_LIMITS = Object.freeze({
  owner: Object.freeze({ maxUses: 1000, minDays: 0, maxDays: 365 }),
  admin: Object.freeze({ maxUses: 25, minDays: 1, maxDays: 30 }),
});

export const inviteLimitsFor = user => user?.isSuperAdmin ? INVITE_LIMITS.owner : INVITE_LIMITS.admin;

/** A short, user-facing description such as "1–25 uses and an expiry of 1–30 days". */
export const describeInviteLimits = user => {
  const { maxUses, minDays, maxDays } = inviteLimitsFor(user);
  return `1–${maxUses} uses and an expiry of ${minDays}–${maxDays} days${minDays === 0 ? ' (0 means it never expires)' : ''}`;
};

/** Returns an error message, or '' when maxUses and days fit the user's role. */
export function inviteLimitProblem(user, maxUses, days) {
  const { maxUses: most, minDays, maxDays } = inviteLimitsFor(user);
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > most || !Number.isInteger(days) || days < minDays || days > maxDays)
    return `Your invite links can have ${describeInviteLimits(user)}.`;
  return '';
}
