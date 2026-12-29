# TaskFlow

Minimal task management built with Next.js 15 (App Router), TypeScript (strict), Mantine v7, Supabase (Postgres + Auth with `@supabase/ssr`), Zod, Vitest, and Playwright.

## Setup

### 1. Prerequisites
- Node.js 20+ and npm
- A Supabase project (cloud or local) with **email confirmation disabled** (`Authentication -> Providers -> Email -> Confirm email: off`)

### 2. Install dependencies
```bash
npm install
```

### 3. Apply the database migration
Run [`supabase/migrations/20261229000000_init_taskflow.sql`](supabase/migrations/20261229000000_init_taskflow.sql) in the Supabase SQL Editor (or via `supabase db push`). It is safe to run on a fresh project and idempotent for repeated runs.

### 4. Configure environment variables
Copy `.env.example` to `.env.local` and fill in your Supabase project values:

```bash
cp .env.example .env.local
```

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase publishable key (`sb_publishable_...` or anon key). Never use a `service_role`/secret key in the app. |
| `APP_ORIGIN` | No | Optional explicit origin for strict CSRF validation behind a reverse proxy. |
| `PLAYWRIGHT_BASE_URL` | No | Override base URL for Playwright tests (defaults to `http://127.0.0.1:3000`). |

### 5. Run the app
```bash
npm run dev       # development
npm run build     # production build
npm run start     # production server
```

## Routes

| Route | Access | Behavior |
|---|---|---|
| `/` | Public | Redirects to `/dashboard` when signed in, otherwise `/login`. |
| `/login` | Public | Email/password sign-in. Signed-in users redirect to `/dashboard`. |
| `/register` | Public | Full name, email, password (min 8 chars) and confirmation. Signed-in users redirect to `/dashboard`. |
| `/dashboard` | Protected | Task management UI with loading, error, and not-found states. Protected in `middleware.ts` and re-verified on the server with `getClaims()`. |

## API

All handlers run on the Node.js runtime (`export const runtime = 'nodejs'`), force dynamic evaluation, and send `Cache-Control: private, no-store, no-cache, max-age=0, must-revalidate`.

### Endpoints

| Method | Path | Description | Success |
|---|---|---|---|
| `GET` | `/api/tasks` | Lists only the signed-in user's tasks. Optional query params: `status` (`todo` \| `in_progress` \| `done`), `priority` (`low` \| `medium` \| `high`), `q` (case-insensitive title substring, ILIKE-escaped). | `200 { tasks: Task[] }` |
| `POST` | `/api/tasks` | Creates a task owned by `auth.uid()`. Requires `Content-Type: application/json`. | `201 { task: Task }` |
| `PATCH` | `/api/tasks/[id]` | Partial update (including status-only, priority-only, or `deadline: null`). Rejects empty object. Requires `Content-Type: application/json`. | `200 { task: Task }` |
| `DELETE` | `/api/tasks/[id]` | Deletes a task owned by the signed-in user. | `204 No Content` |

### Error response shape
Every error returns JSON with one consistent structure:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Invalid task data",
  "fieldErrors": {
    "title": ["Title is required"]
  }
}
```

### Status codes
- `400` — invalid input, malformed JSON, bad UUID, unknown fields (including `user_id`, `id`, timestamps), invalid calendar date (e.g. `2026-02-30`), empty `PATCH`, invalid/duplicate query parameters
- `401` — signed out or invalid/expired session
- `403` — cross-origin mutation (`Origin`, `Referer`, or `Sec-Fetch-Site: cross-site`)
- `404` — missing task or task belonging to another user
- `415` — missing or non-`application/json` `Content-Type` on `POST`/`PATCH`
- `500` — unexpected server/database error without internal details

## Database Schema

Defined in `supabase/migrations/20261229000000_init_taskflow.sql`:

### `public.users`
- `id uuid primary key references auth.users(id) on delete cascade`
- `email text not null unique` (check length 3..320 after trim)
- `full_name text not null` (check length 1..120 after trim)
- `created_at timestamptz not null default now()`
- Trigger `on_auth_user_created` populates rows from `auth.users` via `public.handle_new_user()` (`security definer`, `set search_path = ''`).

### `public.tasks`
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null default auth.uid() references public.users(id) on delete cascade`
- `title text not null` (check length 1..120 after trim)
- `description text` (nullable; check length <= 1000)
- `priority text not null default 'medium'` (`low` | `medium` | `high`)
- `status text not null default 'todo'` (`todo` | `in_progress` | `done`)
- `deadline date` (nullable)
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()` (auto-updated by `tasks_set_updated_at` trigger)
- Index: `tasks_user_id_idx` on `(user_id)`

## Security Decisions

1. **Identity verification with `getClaims()` only**: `middleware.ts`, Server Components (`/`, `/login`, `/register`, `/dashboard`), and all API handlers verify identity with `supabase.auth.getClaims()` rather than `getSession()`.
2. **Publishable key only**: No `service_role` or secret key exists anywhere in the codebase.
3. **Database RLS + least-privilege grants**: `anon` privileges are revoked on both tables. `authenticated` has `SELECT` on `public.users` (own row only) and separate `SELECT`, `INSERT`, `UPDATE`, `DELETE` policies on `public.tasks` scoped to `auth.uid()`, with `WITH CHECK` on `INSERT` and `UPDATE`.
4. **Defense-in-depth ownership enforcement**: API handlers omit `user_id` on insert (relying on `default auth.uid()` + RLS) and add `.eq('user_id', identity.userId)` on reads, updates, and deletes.
5. **Strict validation**: All Zod schemas use `.strict()` to reject unknown fields including `user_id`, `id`, `created_at`, and `updated_at`.
6. **CSRF & content-type checks**: Mutating handlers reject cross-origin requests (`403`), and `POST`/`PATCH` require `application/json` (`415`).
7. **No-cache & back-button safety**: Protected pages, auth redirects, and API routes return `Cache-Control: private, no-store, no-cache, max-age=0, must-revalidate`. Logout uses `window.location.replace('/login')`, and the dashboard clears state and reloads if restored via bfcache (`pageshow`).
8. **XSS safety**: All user text renders as plain React text nodes (no `dangerouslySetInnerHTML`), and SQL ILIKE wildcards are escaped in title search.
9. **Security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.

## Verification Commands

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript strict check
npm run build         # Next.js production build
npm test              # Vitest unit tests
npm run test:e2e      # Playwright E2E, API, and RLS isolation tests (requires .env.local + running Supabase)
```
