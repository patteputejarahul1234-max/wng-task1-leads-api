import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedApiKey } from '@/lib/auth';
import { jsonError } from '@/lib/errors';
import { isValidStatusTransition, LeadStatus } from '@/lib/status';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { patchLeadSchema, uuidSchema } from '@/lib/validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  if (!isAuthorizedApiKey(req.headers.get('x-api-key'))) {
    return jsonError(401, 'UNAUTHORIZED', 'Missing or invalid x-api-key header');
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid lead ID format');
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    return jsonError(500, 'INTERNAL_ERROR', 'Failed to fetch lead');
  }

  if (!data) {
    return jsonError(404, 'NOT_FOUND', 'Lead not found');
  }

  return NextResponse.json({ data }, { status: 200 });
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  if (!isAuthorizedApiKey(req.headers.get('x-api-key'))) {
    return jsonError(401, 'UNAUTHORIZED', 'Missing or invalid x-api-key header');
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid lead ID format');
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'Request body must be valid JSON');
  }

  const parsed = patchLeadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid update payload', parsed.error.flatten());
  }

  const supabase = getSupabaseAdminClient();

  const { data: existing, error: fetchErr } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) {
    return jsonError(500, 'INTERNAL_ERROR', 'Failed to fetch existing lead');
  }

  if (!existing) {
    return jsonError(404, 'NOT_FOUND', 'Lead not found');
  }

  const currentStatus = existing.status as LeadStatus;
  const nextStatus = (parsed.data.status ?? currentStatus) as LeadStatus;
  const allowReopen = parsed.data.allow_reopen ?? false;

  if (!isValidStatusTransition(currentStatus, nextStatus, allowReopen)) {
    return jsonError(
      409,
      'INVALID_TRANSITION',
      `Cannot transition lead status from '${currentStatus}' to '${nextStatus}'`
    );
  }

  const existingNotes: string[] = Array.isArray(existing.notes) ? existing.notes : [];
  const updatedNotes = parsed.data.note
    ? [...existingNotes, `[${new Date().toISOString()}] ${parsed.data.note}`]
    : existingNotes;

  const { data: updated, error: updateErr } = await supabase
    .from('leads')
    .update({
      status: nextStatus,
      notes: updatedNotes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single();

  if (updateErr || !updated) {
    return jsonError(500, 'INTERNAL_ERROR', 'Failed to update lead');
  }

  return NextResponse.json({ data: updated }, { status: 200 });
}