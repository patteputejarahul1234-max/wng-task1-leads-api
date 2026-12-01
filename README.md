# Leads API (`wng-task1-leads-api`)

Backend REST API built with **Next.js (App Router)**, **TypeScript**, **Zod**, and **Supabase (PostgreSQL)** for capturing, deduplicating, listing, retrieving, and advancing lead statuses.

## Architecture & Key Design Choices

- **Authentication**: All `/api/leads` and `/api/leads/:id` routes require an `x-api-key` header verified via Node's `crypto.timingSafeEqual` against `LEADS_API_KEY`.
- **Phone Normalization & Deduplication**: Canadian/NANP phone numbers are normalized to E.164 (`+1NXXNXXXXXX`) and enforced as unique via a unique index on `phone_e164`. Email addresses are normalized to lowercase and checked for duplicates as well.
- **Lead Status State Machine**: Valid lifecycle states are `new`, `contacted`, `qualified`, `closed_won`, and `closed_lost`. Invalid jumps or changes out of closed states without `allow_reopen: true` return `409 INVALID_TRANSITION`.
- **Keyset Cursor Pagination**: `GET /api/leads` uses base64url-encoded `(created_at, id)` cursors with `limit` (1–100, default 20), `has_more`, and `next_cursor`, avoiding offset drift as new leads arrive.
- **Database Security**: Row Level Security (RLS) is enabled on `public.leads` with a default-deny policy for anonymous/public roles; server route handlers use the server-side Supabase client with validated environment variables.

## Setup & Local Development

1. Install dependencies:
   ```bash
   npm install