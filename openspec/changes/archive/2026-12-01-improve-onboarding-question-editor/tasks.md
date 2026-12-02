# Tasks

## 1. Complete-question persistence and snapshot reads

- [x] 1.1 Inspect current quiz schema, grants, RLS, storage helper, and related functions; confirm the live project is `ejjsahtohaydoogtilgp` before remote operations and consult current RPC documentation. Verify findings against the design and record any implementation-relevant deviations.
- [x] 1.2 Create an additive migration for an admin-authorized invoker complete-question save RPC, including draft/publication validation, parent locking, retained-answer ownership checks, answer reconciliation, automatic ordering, and aggregate return values. Verify on local/disposable fixtures that creating and updating both formats preserve retained IDs and roll back entirely on an induced failure.
- [x] 1.3 Add a stable invoker aggregate-read RPC with deterministic nested ordering and explicit function grants. Verify admin reads include drafts/excluded answers, anonymous and non-admin reads exclude them, unauthorized saves fail, and snapshots do not mix parent/answer versions across a concurrent save.
- [x] 1.4 Apply the reviewed migration to the verified live project using the user-authorized Supabase MCP workflow, regenerate or update `src/lib/supabase/database.types.ts`, and run applicable advisors. Verify the RPC signatures and authorization through non-destructive live checks; document rollout and rollback prerequisites alongside the migration or existing operational documentation.

## 2. Draft model, validation, and student snapshot integration

- [x] 2.1 Add shared complete-question draft mapping, stable local answer identities, dirty-baseline comparison, draft/publication validation, and payload serialization. Verify focused unit tests cover title-only drafts, incomplete retained answers, included/excluded answers, photo count boundaries, text minimums, correct selections, and order/ID preservation.
- [x] 2.2 Replace the student's separate rule/answer queries with the aggregate snapshot reader while preserving load errors, invalid-content handling, and one-time quiz loading. Verify targeted tests cover mixed formats, published-only content, parent-scoped order, and unchanged loaded content after an admin save.
- [x] 2.3 Extract shared presentation/evaluation pieces needed by preview without moving flagging or completion side effects into them. Verify correct, missed, and incorrectly selected answer evaluation for both formats and confirm the existing student retry/flag/completion behavior remains intact.

## 3. Question library and complete-question editor

- [x] 3.1 Replace the split rule/photo UI with a compact question library containing title, format, Draft/Published badge, readiness, correct per-question counts, and Add/Edit actions. Verify multiple questions retain accurate counts regardless of selection and the empty state offers Add question.
- [x] 3.2 Build the full-width focused editor for title, teaching content, wording, format, and inline answer cards with explanations, correct-selection controls, inclusion state, and accessible local answer reordering. Verify existing edits hydrate all values, retain inactive answers and IDs, and format changes explicitly handle incompatible content.
- [x] 3.3 Wire Save draft, Save & publish, and published Save changes to the aggregate save RPC. Verify one action saves all local changes, invalid publication focuses relevant errors, submission is disabled while saving, and failures preserve the local edit and previous stored question.
- [x] 3.4 Implement duplicate-as-new-draft, explicit hide, confirmed deletion, and explicit library order save/discard. Verify duplication receives new identities, hide preserves answers, deletion targets the named question, and answer edits do not overwrite pending library ordering.
- [x] 3.5 Add dirty-session navigation decisions, browser unload warnings, and stale async-response protection. Verify Keep editing/Discard behavior on back, cancel, switching or creating questions, app navigation, and library reload; test that one question's answers never enter another editor.

## 4. Photo editing and student preview

- [x] 4.1 Add upload-first photo answer controls with per-answer progress/errors, visible previews, Replace image, and secondary URL input using immutable uploads. Verify failed replacement keeps the previous image, pending uploads block dependent saves, late upload responses cannot alter another session, and cancel does not change saved image references.
- [x] 4.2 Build a local preview controller using the shared student presentation and evaluation with teaching, selection, feedback, success, restart, and return-to-editing states. Verify both formats use unsaved content and answer order, photo selection hides labels/explanations, and leaving preview retains editor values.
- [x] 4.3 Add focused preview-isolation coverage asserting no save, quiz-flag, notification, or onboarding-completion requests occur during correct or repeated incorrect preview submissions. Verify incomplete preview content produces actionable editor guidance.

## 5. Integrated verification

- [x] 5.1 Run a desktop/mobile and keyboard browser walkthrough of create, draft, publish, edit published content, hide, duplicate, delete, ordering, upload recovery, unsaved-change decisions, and preview. Verify field labels, focus movement, errors, and save feedback match the delta scenarios and record results.
- [x] 5.2 Run `npm run test` and `npm run build`, fixing failures introduced by this change. Verify the complete existing test suite and production build pass and document any independently existing blockers.
- [x] 5.3 Verify rollout compatibility with existing saved quiz content and normal student onboarding through feedback, retry, flags, and completion using approved fixtures. Confirm migration/type changes are present, student read permissions remain restricted, and the previous app can still read the stored configuration for rollback.
