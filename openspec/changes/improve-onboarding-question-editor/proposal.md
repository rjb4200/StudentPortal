# Proposal

## Why

Adding or editing an onboarding question currently requires coordinating separate rule and answer forms, repeated saves, and activation errors, making routine content updates confusing. Administrators need a focused editor that treats the teaching content, question, answers, and feedback as one complete unit and lets them preview the result before saving.

## What Changes

- Replace the split rule/photo configuration workflow with a question library and a focused complete-question editor for both new and existing questions.
- Edit teaching content, question wording, answer cards, correct selections, explanations, and answer order in one local edit session with a single transactional save.
- Save new questions as drafts or publish them when valid; save existing published questions as complete updates without first deactivating them.
- Show accurate per-question answer counts, format, publication state, and readiness guidance; provide explicit edit, duplicate, hide, delete, and save-order actions.
- Use consistent question/answer terminology, upload-first image controls, inline validation, accessible reorder controls, and unsaved-change protection.
- Preview unsaved teaching content, student answer selection, and feedback without recording student activity.
- Read student quiz configuration from a consistent snapshot so a concurrent save cannot combine old question content with new answers.

## Capabilities

### New Capabilities

None. This extends the existing onboarding quiz management capability.

### Modified Capabilities

- `admin-configurable-onboarding-quiz`: Complete-question authoring, transactional persistence, draft/published actions, library summaries, local preview, and consistent student configuration loading.

## Impact

- Primary UI: `src/components/admin/quiz-config.tsx`, new focused quiz editor/library/preview components, and the quiz section of `/admin/setup`.
- Shared quiz presentation, draft validation, and content mapping; `src/components/onboarding/knowledge-gate.tsx` and existing quiz presentation components.
- Additive database migration introducing transactional quiz save and snapshot-read RPCs over existing `quiz_rules` and `quiz_photos`; existing identifiers, flags, ordering, content, and active-state semantics remain compatible.
- Supabase project `ejjsahtohaydoogtilgp`: migration application and generated database types are implementation prerequisites for deploying the new client workflow.
- Verification includes targeted authoring and persistence tests, authorization and rollback checks, browser walkthroughs, and `npm run build`.
