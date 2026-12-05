# Repository Instructions

- Remote: `https://github.com/rjb4200/StudentPortal.git`.
- Do not invent build, test, lint, framework, or package-manager commands until manifests/configs are added.
- When project files are added, update this file from executable sources first: manifests, lockfiles, CI, task runner config, and existing repo instructions.

## Stack

- **Next.js 15** (App Router) with React 18, Tailwind CSS 3
- **Supabase** project: `ejjsahtohaydoogtilgp` (NOT the old `dewuhmdgmoewoqmsflcw`)
- Deployed on **Vercel** with a daily cron: `GET /api/cron/sweep`
- `npm run build` is the verification command.
- `npm run test` runs **Vitest** unit tests.
- `npm run email:test -- you@example.com` sends one real email through the app's Resend pipeline and prints the provider message id plus delivery status. Use it to verify outbound email without touching Supabase or any student record. (Mirrors `RosterGenerator`'s `email:test`.)

## Environment Variables

All in `.env.local`:
```
NEXT_PUBLIC_SUPABASE_URL          # Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY     # public anon key
NEXT_PUBLIC_SITE_URL              # canonical public app URL, e.g. https://student-portal-chi-woad.vercel.app
SUPABASE_SERVICE_ROLE_KEY         # secret — server-only, used by admin client
RESEND_API_KEY                    # email (Resend)
FIRST_DUE_SYNC_ENABLED            # kill switch; First Due writes only when truthy
FIRST_DUE_WRITES_ENABLED          # second gate; dry-run unless truthy
FIRST_DUE_SESSION                 # optional bootstrap cookie; runtime login is used when absent/expired
FIRST_DUE_EMAIL                   # First Due login username for runtime authentication
FIRST_DUE_PASSWORD                # secret — First Due login password (server-only)
FIRST_DUE_EVENT_TYPE_ID           # event type for student rides (default 11126 = Administrative Note)
FIRST_DUE_WRITE_PATH              # shadow | documented (default shadow)
FIRST_DUE_VERIFY_PATH             # shadow | documented (default shadow)
FIRST_DUE_WINDOW_DAYS             # days ahead to project, including today (default 5)
FIRST_DUE_ALERT_EMAIL             # operator address for AUTH/DRIFT/SUMMARY alerts
PUSHOVER_TOKEN                    # optional push alerts; PUSHOVER_APP_TOKEN also accepted
PUSHOVER_USER                     # optional push alerts; PUSHOVER_USER_KEY also accepted
```

## Auth URLs

- Canonical production app URL: `https://student-portal-chi-woad.vercel.app`
- Supported auth/account routes: `/login`, `/reset-password`, `/auth/callback`, `/onboarding`, `/dashboard`
- Supabase Auth URL Configuration for project `ejjsahtohaydoogtilgp` should use:
  - Site URL: `https://student-portal-chi-woad.vercel.app`
  - Redirect URLs: `https://student-portal-chi-woad.vercel.app/reset-password`, `https://student-portal-chi-woad.vercel.app/auth/callback`
  - Local development: `http://localhost:3000/**` when testing auth redirects locally

## Supabase

Migrations live in `supabase/migrations/` (numbered `.sql` files). **Every migration must also be applied live** via the Supabase dashboard SQL editor. Migrations are DDL + seed data combined — they run against the live Supabase project at `ejjsahtohaydoogtilgp`.

After any DDL change:
1. Apply the migration in the Supabase dashboard SQL editor
2. Run `supabase_generate_typescript_types` (if available) or manually update `src/lib/supabase/database.types.ts`

## Supabase Clients (three patterns)

| File | Client | Key | Use |
|---|---|---|---|
| `src/lib/supabase/client.ts` | `createBrowserClient` | Anon | Client components, onboarding |
| `src/lib/supabase/server.ts` | `createServerClient` (cookies) | Anon | Server Components, API routes |
| `src/lib/supabase/admin.ts` | `createClient` (vanilla) | Service role | Server-only: auth admin, approveStudent |

## Auth & Access Control

- **Onboarding**: Anonymous access via `/onboarding`. Registration uses the `register_onboarding_student` RPC (SECURITY DEFINER, allows upsert of incomplete pending entries by email).
- **Student auth**: Students exist as `students` rows first (status `pending`). Admin approval calls `approveStudent()` in `src/lib/auth.ts` — creates a Supabase Auth user via admin client, sets `students.id = auth.users.id`.
- **Admin role**: Checked via protected Supabase Auth `app_metadata.role = 'admin'` in RLS policies and middleware. Do not use user-editable `user_metadata` for authorization. Admin auth user: `rjb4200@gmail.com`.
- **Middleware** (`src/middleware.ts`): Protects `/admin` (admin role) and `/dashboard` (certified + not blacklisted + not expired). `/onboarding` is publicly accessible.

## RLS

All tables have RLS enabled. Admin policies use protected `app_metadata.role = 'admin'`. Public reads are restricted to `is_active = true` rows for onboarding content. After role metadata changes, affected admins/preceptors should sign out and back in so JWT claims refresh.

## Onboarding Flow (fixed 4 steps)

Register → Legal → Resources → Quiz

All four steps are now database-driven (not hard-coded). Admin configuration is in Maintenance & Archive:
- **Quiz**: `quiz_rules` + `quiz_photos` (rule-before-question, retry on failure)
- **Registration fields**: `registration_fields` + `student_field_values`
- **Legal documents**: `legal_documents`
- **Resource library**: `resource_categories` + `resource_documents`
- **Messaging**: broadcasts in Daily Ops; fixed welcome/completion messages use `message_templates`

## OpenSpec (Spec-Driven Development)

- Install OpenSpec globally with `npm install -g @fission-ai/openspec@latest`.
- After installing or upgrading, run `openspec update` in the project to refresh the generated skills under `.agents/skills/`.
- Project slash commands under `.opencode/commands/` invoke those skills.
- In OpenCode, use `/openspec-propose`, `/openspec-apply-change`, and `/openspec-archive-change` to plan, implement, and archive a change.
- Run `openspec validate --all` before archiving.
- `openspec/specs/` — living specs organized by capability
- `openspec/changes/` — per-change proposals, specs, design, and tasks

## Tailwind

Custom `wfd-*` color palette: `wfd-crimson` (#B61C20), `wfd-charcoal` (#1C1C1E), `wfd-gold` (#D4AF37). UI components in `src/components/ui/` (Button, Card, Input, Badge, Modal).
