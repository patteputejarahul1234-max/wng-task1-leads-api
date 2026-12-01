export const LEAD_SOURCES = [
  'website',
  'instagram',
  'facebook',
  'phone',
  'referral',
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'closed_won',
  'closed_lost',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

const ALLOWED_TRANSITIONS: Record<LeadStatus, ReadonlySet<LeadStatus>> = {
  new: new Set(['contacted', 'qualified', 'closed_lost']),
  contacted: new Set(['qualified', 'closed_won', 'closed_lost']),
  qualified: new Set(['closed_won', 'closed_lost']),
  // Terminal states by default; require explicit reopen flag if ever changed
  closed_won: new Set([]),
  closed_lost: new Set([]),
};

export function isValidStatusTransition(
  currentStatus: LeadStatus,
  nextStatus: LeadStatus,
  allowReopen = false
): boolean {
  if (currentStatus === nextStatus) {
    return true;
  }
  if (allowReopen && (currentStatus === 'closed_won' || currentStatus === 'closed_lost')) {
    return nextStatus === 'contacted' || nextStatus === 'qualified';
  }
  return ALLOWED_TRANSITIONS[currentStatus].has(nextStatus);
}