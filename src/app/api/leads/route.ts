import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedApiKey } from '@/lib/auth';
import { jsonError } from '@/lib/errors';
import { normalizeCanadianPhone } from '@/lib/phone';
import { getSupabaseAdminClient } from '@/lib/supabase';
import {
  createLeadSchema,
  decodeCursor,
  encodeCursor,
  listLeadsQuerySchema,
} from '@/lib/validation';

export async function POST(req: NextRequest) {
  if (!isAuthorizedApiKey(req.headers.get('x-api-key'))) {
    return jsonError(401, 'UNAUTHORIZED', 'Missing or invalid x-api-key header');
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'Request body must be valid JSON');
  }

  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid lead payload', parsed.error.flatten());
  }

  const phone = normalizeCanadianPhone(parsed.data.phone);
  if (!phone) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid Canadian phone number');
  }

  const normalizedEmail = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  const initialNotes = parsed.data.note ? [parsed.data.note] : [];

  const supabase = getSupabaseAdminClient();

  // Check duplicate by normalized phone
  const { data: existingByPhone, error: phoneLookupErr } = await supabase
    .from('leads')
    .select('id, status, phone_e164, email')
    .eq('phone_e164', phone.e164)
    .maybeSingle();

  if (phoneLookupErr) {
    return jsonError(500, 'INTERNAL_ERROR', 'Failed while checking existing leads');
  }

  if (existingByPhone) {
    return jsonError(
      409,
      'CONFLICT',
      'A lead with this phone number already exists',
      { existing_lead_id: existingByPhone.id, matched_by: 'phone' }
    );
  }

  // Check duplicate by normalized email when provided
  if (normalizedEmail) {
    const { data: existingByEmail, error: emailLookupErr } = await supabase
      .from('leads')
      .select('id, status, phone_e164, email')
      .ilike('email', normalizedEmail)
      .maybeSingle();

    if (emailLookupErr) {
      return jsonError(500, 'INTERNAL_ERROR', 'Failed while checking existing email');
    }

    if (existingByEmail) {
      return jsonError(
        409,
        'CONFLICT',
        'A lead with this email address already exists',
        { existing_lead_id: existingByEmail.id, matched_by: 'email' }
      );
    }
  }

  const { data: created, error: insertErr } = await supabase
    .from('leads')
    .insert({
      name: parsed.data.name,
      phone_raw: phone.raw,
      phone_e164: phone.e164,
      email: normalizedEmail,
      source: parsed.data.source,
      budget: parsed.data.budget ?? null,
      looking_for: parsed.data.looking_for ?? null,
      status: 'new',
      notes: initialNotes,
    })
    .select('*')
    .single();

  if (insertErr || !created) {
    if (insertErr?.code === '23505') {
      return jsonError(409, 'CONFLICT', 'Duplicate lead detected');
    }
    return jsonError(500, 'INTERNAL_ERROR', 'Failed to create lead');
  }

  return NextResponse.json({ data: created }, { status: 201 });
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedApiKey(req.headers.get('x-api-key'))) {
    return jsonError(401, 'UNAUTHORIZED', 'Missing or invalid x-api-key header');
  }

  const { searchParams } = new URL(req.url);
  const queryResult = listLeadsQuerySchema.safeParse({
    status: searchParams.get('status') ?? undefined,
    source: searchParams.get('source') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    cursor: searchParams.get('cursor') ?? undefined,
  });

  if (!queryResult.success) {
    return jsonError(
      400,
      'VALIDATION_ERROR',
      'Invalid query parameters',
      queryResult.error.flatten()
    );
  }

  const { status, source, limit, cursor } = queryResult.data;
  let decodedCursor = null;

  if (cursor !== undefined) {
    decodedCursor = decodeCursor(cursor);
    if (!decodedCursor) {
      return jsonError(400, 'VALIDATION_ERROR', 'Invalid pagination cursor');
    }
  }

  const supabase = getSupabaseAdminClient();
  let query = supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  if (status) {
    query = query.eq('status', status);
  }

  if (source) {
    query = query.eq('source', source);
  }

  if (decodedCursor) {
    query = query.or(
      `created_at.lt.${decodedCursor.created_at},and(created_at.eq.${decodedCursor.created_at},id.lt.${decodedCursor.id})`
    );
  }

  const { data: rows, error } = await query;
  if (error) {
    return jsonError(500, 'INTERNAL_ERROR', 'Failed to fetch leads');
  }

  const items = rows ?? [];
  const hasMore = items.length > limit;
  const pageItems = hasMore ? items.slice(0, limit) : items;
  const lastItem = pageItems[pageItems.length - 1];

  const nextCursor =
    hasMore && lastItem
      ? encodeCursor({ created_at: lastItem.created_at, id: lastItem.id })
      : null;

  return NextResponse.json(
    {
      data: pageItems,
      pagination: {
        limit,
        has_more: hasMore,
        next_cursor: nextCursor,
      },
    },
    { status: 200 }
  );
}