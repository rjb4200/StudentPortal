# Design

## Context

See `proposal.md` for motivation. `QuizConfig` currently holds separate selected-question, rule-edit, and answer-edit states and writes each row independently. Its answer query is scoped to the selected rule, but the library uses that query to calculate every rule's counts. Selection changes do not reset the independent answer editor. The student `KnowledgeGate` also reads questions and answers in two separate requests.

Existing storage is suitable: `quiz_rules` holds teaching content, instruction, format, order, and `is_active`; `quiz_photos` holds both photo and text answers, including correct flags, explanations, order, and `is_active`. Existing inactive answers must survive edits. Photo answers require image content; text answers use `option_text`. Student quiz flags reference existing rule identities. Shared-configuration specs require explicit edit, save, discard, and order-save actions.

## Goals / Non-Goals

**Goals:**
- Make the question plus its complete answer collection the unit of editing and persistence.
- Keep local editor state independent of library selection and asynchronous loads.
- Reuse student presentation and grading in a side-effect-free preview.
- Preserve existing question identities, active-state behavior, multi-select grading, and rule-before-question flow.

**Non-Goals:**
- A version history or separately persisted unpublished revision of a published question.
- New question formats, single-choice grading, scoring changes, or a general form-builder framework.
- Redesigning registration, legal documents, resources, or messaging.
- Migrating existing table names or adding rich-text editing dependencies.

## Decisions

### 1. Library plus one focused editor within the setup quiz section

Keep `/admin/setup` as the entry point. The quiz section initially displays a compact library; explicit Add question or Edit replaces its body with a full-width editor and a back-to-library action. Other setup sections remain on the page. On small screens answer cards stack; on wide screens the form remains spacious rather than sharing space with a permanently visible library. Preview is a separate local view of the same edit session.

Use small library, editor, answer-card, and preview components coordinated by `QuizConfig`. Use existing UI primitives and styling. Maintain keyboard focus when opening the editor, adding/removing answers, displaying errors, and returning from preview. Provide labeled move-up/down controls; numeric sort-order fields are removed from this workflow.

Alternative: retain a split pane or add nested modals. Rejected because the current page already has several settings sections, and nested editing increases scrolling and context ambiguity. A new route is unnecessary for the initial redesign.

### 2. A single complete-question draft model

Use one editor model containing a stable question identity (or new-question marker), question fields, publication state, and ordered answer drafts. Each answer retains its database ID where present and has a stable local key for newly added entries. Keep a persisted baseline to determine dirty state. Tie async loads and uploads to the editor session and answer key; ignore responses from obsolete sessions. Do not replace a dirty editor when library data refreshes.

Answer changes, additions, explicit removals, included/excluded state, and ordering remain local. Expose answer inclusion as a secondary card control with a clear Excluded from question badge. Existing inactive answers remain present. Marking Correct selection means the student must select that answer; photo guidance explicitly associates this with a policy violation. Explanations use multiline inputs.

Changing format retains common question fields but requires an explicit discard decision if incompatible answer content would be lost; replace the incompatible answer collection locally rather than persisting a half-converted question. Cancel restores the saved format and answers.

Alternative: multiple form booleans and independent CRUD handlers. Rejected because that permits editor context to drift and cannot support one coherent save.

### 3. Draft/published is the existing active state

Map `is_active = false` to Draft and `true` to Published. New and duplicated questions offer Save draft and Save & publish. Editing a draft can publish it; editing published content offers Save changes. Hide from students is an explicit persisted library action that changes the question to a draft. Hide/delete actions cannot run against an unrelated question while an unsaved editor is open.

Draft saving requires a nonblank title and complete structural content for any retained answer: photo label and image, or text-answer content. Drafts can lack teaching content, question wording, answer counts, correct selections, or explanations; empty answer cards must be completed or removed. Publication additionally requires teaching content, wording, explanations, 4–6 included photo answers or at least two included text answers, and at least one included correct selection. Preserve existing constraints rather than adding an arbitrary text-answer maximum.

Readiness guidance is shown continuously, with field errors on attempted saves. Save buttons remain discoverable; clicking an invalid action focuses the first relevant error. Pending uploads and save requests block submission. Saving a published question replaces the published content as one valid unit, without first hiding it.

Alternative: persist a separate pending revision for published content. Deferred because it introduces versioning and publish/revert workflows beyond the requested authoring improvement. Closing an unsaved published edit requires save or discard.

### 4. Transactional complete-question save RPC

Introduce a database function taking the question fields, desired publication state, and complete ordered answer payload. Use `SECURITY INVOKER`, an explicit protected `app_metadata.role = 'admin'` check, schema-qualified objects and controlled search path. Revoke execute from PUBLIC and anon on this function and grant it to authenticated callers; existing admin RLS remains the database authorization boundary. No service-role key is needed in the browser.

Validate the full payload in the database, including format, title, draft/publication requirements, duplicate answer IDs, and ownership of retained IDs. For updates lock the parent before reconciliation, reject missing parents, update retained answers without replacing their IDs, insert new answers with server-generated IDs, and remove only explicitly omitted answers belonging to that parent. Normalize answer order to multiples of 10. New questions append after the existing maximum rule order; protect concurrent new-question allocation inside the function. Updates preserve the rule's library order, which is managed separately. Any error rolls back the entire call. Return the saved aggregate and identities to establish the new baseline.

All hide/publish changes from the new UI use this persistence boundary. Existing question deletion retains its explicit confirmation. Duplicate creates a local draft with cleared database identities; images can share immutable source URLs until replaced.

Alternative: sequential browser writes or `Promise.all`. Rejected because neither gives a transaction across rule and answer updates. An API route that only chains those same writes would have the same limitation.

### 5. Snapshot loading and accurate library data

Add a stable invoker read RPC that aggregates questions and nested answers in one SQL statement/snapshot, preserving current RLS. Anonymous readers receive only published questions and included answers; admins receive all configuration. Return stable ordering by sort order and a deterministic identity tie-breaker. Use this aggregate for library counts and editor hydration, and for student quiz startup.

This reader is necessary in addition to transactional saving: the current student's two separate queries could straddle a commit. Load once into `KnowledgeGate` as today; do not refetch mid-attempt. Retain existing rendering eligibility and error handling, and preserve feedback, retry, flagging, and completion behavior.

Alternative: calculate counts from only the selected question or fetch each row separately. Rejected for incorrect summaries and avoidable request complexity. A single aggregate read also prevents mixed-version student configuration.

### 6. Preview shares presentation and evaluation, not student orchestration

Extract reusable pure rendering/mapping and answer-evaluation pieces from the student flow where necessary. Feed the current local draft into a preview controller with teaching, question, feedback, and success states. Reuse photo cards and feedback layout. Photo labels and explanations remain hidden in selection mode, matching students. Provide Restart preview and Back to editing; reset preview selection when the draft changes.

Preview never mounts student completion/flagging orchestration, never calls student APIs, and never increments stored attempts. Require renderable content before entering preview and show missing-content guidance otherwise. Verify preview isolation with assertions that relevant requests are absent.

Alternative: instantiate `KnowledgeGate` with a fake student. Rejected because its loading, flagging, and onboarding completion side effects are coupled to a real student session.

### 7. Unsaved changes and image lifecycle

Use a shared dirty-session decision for cancel/back, question switching, Add/Duplicate, and in-app navigation that would leave the editor. Offer Keep editing or Discard changes. Register `beforeunload` while dirty for browser-managed warnings. Guard pending library order before actions that refresh the library. Library order remains explicitly saved/discarded; answer order saves with the question.

Upload into new object paths using the existing quiz upload helper. Replacing an image updates only the local answer's URL; never overwrite or delete the previous stored object during editing. Track pending/error state per answer and keep the prior image if a replacement fails. URLs remain available as an advanced alternative. Cancel can leave an unreferenced uploaded object; do not introduce automatic deletion that could remove an image referenced by a duplicate or another question.

## Risks / Trade-offs

- [UI and database validation can diverge] → Share documented validation cases and test matching draft/publication boundaries against the actual RPC.
- [Simultaneous admins can edit the same question] → Serialize each aggregate write to prevent interleaving; last successful complete save wins in this iteration. Version-conflict merging is outside this change.
- [Legacy direct writes remain possible under admin RLS] → Route all new editor writes through the aggregate save; deployment must remove the old split-form handlers. Audit current constraints/policies before implementing the migration.
- [Photo replacement uploads precede question save] → Use immutable new paths and preserve existing references; accept orphaned uploads rather than deleting shared assets automatically.
- [Preview drifts from student UI] → Share presentation/evaluation pieces and verify both formats through correct and incorrect submissions.
- [Browser unload dialogs are platform-controlled] → Use explicit in-app discard decisions and native unload warnings where supported.

## Migration Plan

1. During implementation inspect the live schema, policies, grants, and existing functions in project `ejjsahtohaydoogtilgp`; confirm MCP scope before any remote operation. Consult current database-function documentation. Do not alter the database during proposal generation.
2. Create an additive migration for the save and snapshot-read RPCs. Keep existing tables, data, identities, flags, and RLS compatible. Verify transactional rollback and non-admin rejection on local/disposable fixtures before live rollout.
3. Apply the reviewed migration to the correct live project using the repository's required SQL-editor workflow; regenerate or update `src/lib/supabase/database.types.ts`. Run applicable advisors after DDL.
4. Deploy the new library/editor and snapshot-based student loader only after RPC availability is verified. Keep all previously published content published and all drafts inactive.
5. Run browser walkthroughs for both formats, draft/publish/edit/hide/duplicate/delete, uploads, unsaved switching, answer ordering, library ordering, and preview isolation. Run targeted tests and `npm run build`.
6. Rollback by redeploying the previous application while leaving additive functions in place. Existing content remains readable by the previous code. Do not reverse data edits or remove functions while a deployed client depends on them.
