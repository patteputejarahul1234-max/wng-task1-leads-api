import { z } from 'zod';
import { LEAD_SOURCES, LEAD_STATUSES } from './status';
import { normalizeCanadianPhone } from './phone';

export const uuidSchema = z.string().uuid('Invalid lead ID format (must be UUID)');

export const createLeadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(120, 'Name must be 120 characters or fewer'),
  phone: z
    .string()
    .trim()
    .min(1, 'Phone is required')
    .refine((val) => normalizeCanadianPhone(val) !== null, {
      message: 'Phone must be a valid Canadian phone number (10 or 11 digits with +1)',
    }),
  email: z
    .string()
    .trim()
    .email('Email must be a valid email address')
    .max(180)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  source: z.enum(LEAD_SOURCES, {
    error: `Source must be one of: ${LEAD_SOURCES.join(', ')}`,
  }),
  budget: z
    .number()
    .finite('Budget must be a valid number')
    .nonnegative('Budget cannot be negative')
    .max(100_000_000, 'Budget exceeds maximum allowed value')
    .nullable()
    .optional(),
  looking_for: z
    .string()
    .trim()
    .max(500, 'looking_for must be 500 characters or fewer')
    .nullable()
    .optional(),
  note: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .optional(),
});

export const patchLeadSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    note: z
      .string()
      .trim()
      .min(1, 'Note cannot be empty')
      .max(1000, 'Note must be 1000 characters or fewer')
      .optional(),
    allow_reopen: z.boolean().optional(),
  })
  .refine((data) => data.status !== undefined || data.note !== undefined, {
    message: 'Provide at least one of status or note to update',
  });

export const listLeadsQuerySchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  source: z.enum(LEAD_SOURCES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export interface LeadCursor {
  created_at: string;
  id: string;
}

export function encodeCursor(cursor: LeadCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeCursor(rawCursor: string): LeadCursor | null {
  try {
    const decoded = Buffer.from(rawCursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as Partial<LeadCursor>;
    if (
      typeof parsed.created_at === 'string' &&
      parsed.created_at.length > 0 &&
      typeof parsed.id === 'string' &&
      uuidSchema.safeParse(parsed.id).success
    ) {
      return { created_at: parsed.created_at, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}