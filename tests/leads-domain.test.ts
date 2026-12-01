import { describe, expect, it } from 'vitest';
import { normalizeCanadianPhone } from '@/lib/phone';
import { isValidStatusTransition } from '@/lib/status';
import {
  createLeadSchema,
  decodeCursor,
  encodeCursor,
  patchLeadSchema,
} from '@/lib/validation';

describe('Canadian phone normalization', () => {
  it('normalizes formatted 10-digit and +1 numbers to E.164', () => {
    expect(normalizeCanadianPhone('(905) 555-0192')?.e164).toBe('+19055550192');
    expect(normalizeCanadianPhone('+1-416-555-0148')?.e164).toBe('+14165550148');
    expect(normalizeCanadianPhone('1 647 555 0111')?.e164).toBe('+16475550111');
  });

  it('rejects invalid phone numbers', () => {
    expect(normalizeCanadianPhone('12345')).toBeNull();
    expect(normalizeCanadianPhone('(005) 555-0192')).toBeNull();
    expect(normalizeCanadianPhone('905-555-0192 ext 44')).toBeNull();
  });
});

describe('Lead status transitions', () => {
  it('allows valid forward transitions', () => {
    expect(isValidStatusTransition('new', 'contacted')).toBe(true);
    expect(isValidStatusTransition('contacted', 'qualified')).toBe(true);
    expect(isValidStatusTransition('qualified', 'closed_won')).toBe(true);
  });

  it('blocks invalid jumps and reopening closed leads without allow_reopen', () => {
    expect(isValidStatusTransition('new', 'closed_won')).toBe(false);
    expect(isValidStatusTransition('closed_won', 'contacted', false)).toBe(false);
    expect(isValidStatusTransition('closed_won', 'contacted', true)).toBe(true);
  });
});

describe('Payload validation & cursor encoding', () => {
  it('accepts valid lead creation payload and rejects bad source', () => {
    const valid = createLeadSchema.safeParse({
      name: 'Aarav Sharma',
      phone: '905-555-0177',
      email: 'AARAV@EXAMPLE.COM',
      source: 'instagram',
      budget: 850000,
      looking_for: '3-bed detached in Brampton',
    });
    expect(valid.success).toBe(true);

    const invalidSource = createLeadSchema.safeParse({
      name: 'Aarav Sharma',
      phone: '905-555-0177',
      source: 'tiktok',
    });
    expect(invalidSource.success).toBe(false);
  });

  it('requires at least status or note in PATCH payload', () => {
    expect(patchLeadSchema.safeParse({}).success).toBe(false);
    expect(patchLeadSchema.safeParse({ note: 'Called client' }).success).toBe(true);
  });

  it('round-trips cursor encoding and decoding', () => {
    const payload = {
      created_at: '2026-12-01T10:00:00.000Z',
      id: '11111111-2222-4333-8444-555555555555',
    };
    const encoded = encodeCursor(payload);
    expect(decodeCursor(encoded)).toEqual(payload);
    expect(decodeCursor('not-a-valid-cursor')).toBeNull();
  });
});