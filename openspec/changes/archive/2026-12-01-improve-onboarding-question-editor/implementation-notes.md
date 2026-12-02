# Implementation notes

## Prerequisite inspection — 2026-11-19

- MCP project URL confirmed as `https://ejjsahtohaydoogtilgp.supabase.co`.
- Both quiz tables use admin write policies based on protected `app_metadata.role = 'admin'`. Public question reads require `is_active`; public answer reads require both an active answer and active parent.
- Current columns match the proposed mapping, including `question_type`, nullable `image_url`, and `option_text`. The answer-content check requires nonblank image content or nonblank text content.
- No existing public quiz RPC functions were found.
- Live uniqueness constraints exist on `quiz_rules(sort_order)` and `quiz_photos(rule_id, sort_order)`. Persistence must reconcile order without transient uniqueness collisions; independently updating swapped rows is insufficient. Inspect deferrability when implementing and use a collision-free transactional strategy.
- `uploadQuizPhoto` already uses new object paths with `upsert: false`, MIME validation, and a 5 MB limit. The editor can reuse it without overwriting existing assets.
- Current Supabase documentation confirms that multiple client calls do not share a transaction and recommends an RPC for multi-statement transactional logic. Changelog was reviewed; no relevant SDK migration is required for this change.

## Resolved prerequisites

- The browser dependency was missing and was installed successfully using the tool-recommended Playwright command.
- The user explicitly authorized Supabase MCP instead of the dashboard SQL-editor workflow. The additive migration was applied successfully to the verified project through MCP.
- The Supabase CLI is available through `npx`; the migration filename was generated with its migration command. Docker is unavailable. Disposable PostgreSQL verification uses PGlite 0.5.17 installed outside the repository instead.
- `verify-database.mjs` passes for both formats, identity preservation, draft/publication validation, invalid/foreign/duplicate answer IDs, exclusion/removal, collision-free ordering, unauthorized calls, RLS reads, and induced failures after writes. Fixtures never touch the live database. The stable single-statement read has one PostgreSQL statement snapshot; PGlite does not provide a multi-connection concurrency stress test.
- Live function metadata confirms all three RPCs are invoker functions with fixed empty search paths, and only the read RPC permits anonymous execution. Generated types were inspected and the three additive function signatures were added to the repository types.
- Security advisors reported no findings for the new functions. Existing unrelated findings include the First Due trigger search path, public registration definer functions, deliberately policy-free private tables, and leaked-password protection. Remediation references: https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable and https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.

## Deployment and rollback

- Apply `supabase/migrations/20261119135936_complete_question_editor.sql` before deploying the new UI (already applied to the verified project).
- The migration adds three invoker RPCs and leaves existing tables, content, identifiers and policies intact. Roll back the application deployment if necessary; leave the additive RPCs installed while any deployed client depends on them.
- Question saves and library reorder share an advisory transaction lock. Existing immediate order uniqueness is handled by moving retained rows into unused temporary values before assigning final order inside the transaction.
- Apply `supabase/migrations/20261119142008_qualify_quiz_reorder_validation.sql` as well (also applied live). An expanded disposable test caught ambiguous input-name resolution in the reorder membership check; the follow-up qualifies the correlated input and verifies that stale IDs produce the intended reload message.

## Verification results

- `npm run test`: **40 files, 248 tests passed**, including 14 new draft, validation, snapshot, ordering, and grading tests.
- `npm run build`: initial run compiled and type-checked but could not collect page data because this checkout lacks `SUPABASE_SERVICE_ROLE_KEY`. Repeated with a non-secret, process-local build-only placeholder; the complete production build passed, including 59 static pages. No `.env.local` values were changed and no production credentials were requested. This build verifies bundling/types/static generation, not credential-dependent server operations.
- Disposable database script: both migrations applied successfully and transactional/RLS/ordering checks pass. Live non-writing metadata checks confirm invoker execution and intended grants. Anonymous live snapshot returned 9 published questions and only included answers. No quiz content or student records were changed in production.
- Desktop (1280px), mobile (390px), and keyboard checks used the real admin and student components bundled with a fixture-only persistence boundary (`serve-browser-fixtures.mjs`). The fixture server never uses production APIs. No browser errors were present at the end of verification.
- Admin checks passed: complete edit hydration including excluded answers; title-only draft; publication errors; create/publish with ordered answers; answer/library reorder and pending-order guard; duplicate; hide; confirmed delete; failed-save recovery; keep/discard; in-app navigation guard; browser-back keep-editing; format conversion keep/discard; mobile horizontal-overflow checks; image upload progress, failure recovery, immutable replacement, cancel, and late-response isolation.
- Preview checks passed: unsaved text/images/order, feedback after repeated failures, success, keyboard photo selection, hidden selection labels/explanations, incomplete-content guidance, return-to-editor retention. Request counts did not change through four failed submissions and a correct submission; no flags, completion, notifications, or saves were issued. `verify-browser.js` retains the preview-isolation and late-upload regression checks.
- Student fixture checks passed: one snapshot read; a concurrent later admin save did not change the loaded quiz; three text failures followed by success sent exactly one quiz-flag request; photo selection advanced to completion; Finish Onboarding sent exactly one completion request and invoked the completion callback. Actual email delivery and student provisioning were mocked rather than exercised on production records.
- Security advisors have no findings for the new functions. Performance advisors still report existing schema findings, including unindexed quiz flag foreign keys; no unrelated schema changes were made. Reference: https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys.

## Repeating disposable checks

Install `@electric-sql/pglite@0.5.17` and `esbuild@0.28.2` in a temporary directory outside the repository. Set `PGLITE_MODULE` to that installation's `@electric-sql/pglite/dist/index.js` and run `node openspec/changes/improve-onboarding-question-editor/verify-database.mjs`.

Set `ESBUILD_MODULE` to the temporary installation's `esbuild/lib/main.js`, run `node openspec/changes/improve-onboarding-question-editor/serve-browser-fixtures.mjs`, then load `verify-browser.js` with Playwright's run-code tool. The harness serves on loopback port 9040 and uses the latest built `.next/static/css` for styling. Stop that fixture server after checking.
