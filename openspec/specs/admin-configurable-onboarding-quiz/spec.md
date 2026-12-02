# admin-configurable-onboarding-quiz

## Purpose

Allow training staff to manage the onboarding compliance quiz (rules, question types, answer options, correct answers, and active state) from the Admin Command Center without code changes or redeploys.

## Requirements

### Requirement: Intentional quiz configuration changes
The quiz configuration interface SHALL require an explicit create or edit action before presenting editable question or answer fields. It SHALL keep a complete question edit local until an explicit save persists the question, answers, order, and publication state together. Cancel SHALL restore the stored question without persisting edited content.

#### Scenario: Administrator views quiz configuration
- **WHEN** an administrator selects an existing quiz rule or answer option
- **THEN** its stored configuration is not immediately editable

#### Scenario: Administrator saves quiz configuration
- **WHEN** an administrator explicitly edits valid quiz configuration and saves it
- **THEN** the complete question and its answer configuration are persisted together and apply to future onboarding quiz sessions according to its publication state

#### Scenario: Administrator cancels editing
- **WHEN** an administrator cancels a question edit and confirms discarding any unsaved changes
- **THEN** the stored question and answers remain unchanged

### Requirement: Admin-managed quiz rules
The system SHALL allow admins to create, edit, duplicate, reorder, publish, hide, and delete onboarding questions. Each question SHALL use `photo_grid` or `text_choice`. The interface SHALL call these questions and manage numeric sort order automatically. Accessible up/down controls SHALL stage question reordering until the admin explicitly saves or discards the order.

#### Scenario: Create quiz rule
- **WHEN** an admin creates a question with a title, teaching content, question wording, format, and answers
- **THEN** the admin can save the complete question as a draft or publish it when valid without first saving a parent record
- **AND** the new question's sort_order is set to the maximum existing sort_order plus 10

#### Scenario: Reorder quiz rule up
- **WHEN** an admin clicks the move-up control on a question
- **THEN** it swaps position with the question above it in the local library
- **AND** saving the order assigns unique clean multiples of 10

#### Scenario: Deactivate quiz rule
- **WHEN** an admin explicitly hides a published question and the save succeeds
- **THEN** the question becomes a draft and is hidden from future student onboarding quiz sessions

#### Scenario: Duplicate question
- **WHEN** an admin duplicates a question
- **THEN** a new unsaved editor contains a copy of its teaching content, format, answers, explanations, and correct selections
- **AND** Save draft creates a draft with new question and answer identities without changing the source

#### Scenario: Delete question
- **WHEN** an admin confirms deletion of a question
- **THEN** the question and its answers are removed and the library refreshes

### Requirement: Admin-managed quiz photos
The system SHALL allow admins to manage answer options inside the complete-question editor. Photo-grid questions SHALL have 4–6 active photos with labels, image URLs, correct/non-compliant flags, explanations, order, and active state when published. Text-choice questions SHALL have at least two active text answers with correct flags, explanations, order, and active state, without requiring images. Accessible up/down controls SHALL stage answer order within the parent question until the question is saved.

#### Scenario: Add photo answer
- **WHEN** an admin adds a photo answer and marks whether students should select it
- **THEN** its image, label, explanation, and correct-selection flag are edited together in an answer card
- **AND** the answer is appended within its parent question and becomes student-visible only when saved as active under a published question

#### Scenario: Add text answer
- **WHEN** an admin adds a text answer and marks whether it is correct
- **THEN** answer text and explanation are edited together without an image requirement
- **AND** the answer is appended within its parent question and becomes student-visible only when saved as active under a published question

#### Scenario: Reorder photo within rule
- **WHEN** an admin moves an answer up or down
- **THEN** only that question's local answer order changes
- **AND** saving the question assigns its answers clean multiples of 10

#### Scenario: Invalid active rule content
- **WHEN** an admin attempts to publish or save a published photo-grid question with fewer than 4 active photos, more than 6 active photos, zero correct/non-compliant photos, or an active photo without an image URL
- **THEN** saving is prevented with guidance in the relevant editor section
- **AND** the previously published question remains unchanged

#### Scenario: Invalid active text-choice rule content
- **WHEN** an admin attempts to publish or save a published text-choice question with fewer than 2 active text answers, zero correct answers, or an active answer without text
- **THEN** saving is prevented with guidance in the relevant editor section
- **AND** the previously published question remains unchanged

### Requirement: Student quiz uses active database configuration
The onboarding knowledge gate SHALL load published questions and their active answers as one consistent configuration snapshot ordered by admin-defined sort order. Answers SHALL remain scoped to their parent question and interpreted using its question type. A quiz already loaded SHALL continue using its loaded configuration during subsequent administrative edits.

#### Scenario: Student starts quiz
- **WHEN** a student reaches the knowledge gate
- **THEN** the system displays published questions in configured order
- **AND** active answers are loaded and ordered within their parent question's scope
- **AND** each question is rendered according to its configured question type

#### Scenario: Inactive content hidden
- **WHEN** a question or answer is inactive
- **THEN** it is not shown to students in the onboarding quiz

#### Scenario: Student loads during question save
- **WHEN** a student loads quiz configuration while an administrator saves a question and its answers
- **THEN** the student receives either the complete previous configuration or the complete saved configuration
- **AND** old question content is not combined with newly saved answers

#### Scenario: Administrator edits during an existing quiz
- **WHEN** an administrator saves an edit after a student has loaded the quiz
- **THEN** that student's current quiz continues using the configuration it loaded

### Requirement: Rule-before-question retry flow
The student quiz SHALL show each rule before its question, require students to select the correct answer options for the configured question type, and display a persistent feedback panel with per-option results after any failed answer. For `photo_grid` rules, labels and reasons SHALL remain hidden during selection. The student must manually choose to review the rule or retry the question.

#### Scenario: Correct photo selection
- **WHEN** a student selects exactly all non-compliant photos for a photo-grid rule
- **THEN** the system displays a brief "Correct!" success confirmation for approximately 1.5 seconds
- **AND** the system advances to the next rule or completes the quiz if no rules remain

#### Scenario: Correct text-choice selection
- **WHEN** a student selects exactly all correct/non-compliant text options for a text-choice rule
- **THEN** the system displays a brief "Correct!" success confirmation for approximately 1.5 seconds
- **AND** the system advances to the next rule or completes the quiz if no rules remain

#### Scenario: Incorrect photo selection
- **WHEN** a student submits an incorrect photo selection
- **THEN** the system displays a persistent feedback panel showing missed, correctly identified, and incorrectly selected photos with their labels and reasons
- **AND** the panel remains visible until the student clicks "Review Rule" to re-read the rule or "Retry" to re-attempt the question

#### Scenario: Incorrect text-choice selection
- **WHEN** a student submits an incorrect text-choice selection
- **THEN** the system displays a persistent feedback panel showing missed, correctly identified, and incorrectly selected text options with their explanations
- **AND** the panel remains visible until the student clicks "Review Rule" to re-read the rule or "Retry" to re-attempt the question

### Requirement: Quiz configuration security
The system SHALL restrict quiz configuration writes to admin users and allow onboarding users to read only active quiz rules and active answer options.

#### Scenario: Anonymous onboarding read
- **WHEN** an unauthenticated student accesses the knowledge gate
- **THEN** the student can read active quiz rules and active answer options only

#### Scenario: Non-admin write blocked
- **WHEN** a non-admin user attempts to create, update, or delete quiz configuration
- **THEN** the database rejects the operation

### Requirement: Focused complete-question editor
The interface SHALL provide one focused editor for creating and editing a question, including its title, teaching content, wording, format, all answers, correct selections, and explanations. Existing question edits SHALL preload stored values and preserve answer identities. Editors SHALL remain bound to their question throughout loading, editing, and saving.

#### Scenario: Edit an existing question
- **WHEN** an administrator selects Edit for an existing question
- **THEN** its complete saved content and answers populate the editor
- **AND** wording, answers, images, explanations, correct selections, and answer order can be changed before one Save changes action

#### Scenario: Edit an existing published question
- **WHEN** an administrator edits a published question
- **THEN** the saved version remains available to new student sessions until the complete valid edit is saved successfully
- **AND** the administrator does not need to deactivate it before editing answers

#### Scenario: Preserve inactive answers
- **WHEN** an administrator edits a question containing inactive answers
- **THEN** those answers are visible with their included/excluded state and are preserved unless explicitly changed or removed

### Requirement: Question library summaries
The quiz library SHALL show each question's title, format, Draft or Published state, active answer count, correct active answer count, and publication readiness. Counts SHALL reflect each question's own saved answers regardless of the selected question. The interface SHALL offer explicit Add question and Edit actions.

#### Scenario: Browse multiple questions
- **WHEN** an administrator opens the library or selects a different question
- **THEN** every library row shows accurate saved counts for its own answers

#### Scenario: Empty library
- **WHEN** no questions exist
- **THEN** the library explains how to begin and provides an Add question action

### Requirement: Draft and publication readiness
The editor SHALL show format-specific requirements and field-level validation before publication. Drafts SHALL require a title and structurally valid retained answers but MAY omit teaching content, question wording, sufficient answer counts, or correct selections. Publishing and saving published content SHALL require complete teaching content, wording, answer content, explanations, and valid active answer counts and selections.

#### Scenario: Save an incomplete new question
- **WHEN** an administrator provides a title but no teaching content or answers and selects Save draft
- **THEN** the question is stored as a draft and the library identifies its missing publication requirements

#### Scenario: Publish a complete new question
- **WHEN** an administrator enters a valid complete question and selects Save & publish
- **THEN** the entire question is saved as published in one operation

#### Scenario: Invalid retained answer
- **WHEN** an administrator attempts to save a retained text answer without text or a retained photo answer without a label and image
- **THEN** the editor identifies that answer and requests completion or removal before saving

#### Scenario: Correct selection guidance
- **WHEN** an administrator edits either supported format
- **THEN** the editor explains that students must select every marked correct answer
- **AND** photo questions explain that correct selections identify policy violations

### Requirement: Transactional question saving
Saving a question SHALL commit its content, retained and removed answers, answer order, and publication state atomically. Failed validation or persistence SHALL preserve all previously stored content and retain the administrator's local edit for correction or retry. Save controls SHALL prevent duplicate submission while a save is in progress.

#### Scenario: Save fails partway through persistence
- **WHEN** any part of saving a question or one of its answers fails
- **THEN** no part of that edit becomes persisted
- **AND** the editor remains open with entered values and an actionable error

#### Scenario: Answer identity belongs to another question
- **WHEN** a save request includes an existing answer belonging to another question
- **THEN** the entire save is rejected without changing either question

#### Scenario: Unauthorized save
- **WHEN** an anonymous user or a user without the protected admin role submits a complete-question save
- **THEN** the system rejects the request without changing stored content

### Requirement: Unsaved question change protection
The interface SHALL track unsaved complete-question edits and pending library reorder changes. Switching questions, starting a different create/edit operation, or leaving the editor SHALL require an explicit discard decision when changes would be lost. A supported browser unload warning SHALL be registered while changes are unsaved.

#### Scenario: Keep editing instead of switching
- **WHEN** an administrator with unsaved edits attempts to open another question and chooses Keep editing
- **THEN** the current editor and all entered values remain attached to the original question

#### Scenario: Discard and switch
- **WHEN** an administrator confirms discarding changes to open another question
- **THEN** the new question opens with only its own saved content
- **AND** unsaved answers from the previous question do not carry over

#### Scenario: Protect pending library order
- **WHEN** an operation would reload the library while its order changes are unsaved
- **THEN** the administrator must save or explicitly discard that order before the reload

### Requirement: Upload-first photo answer editing
Photo answer cards SHALL offer image upload, visible image preview, replacement, label, correct-selection flag, and explanation together. An image URL SHALL remain available as a secondary input. Pending or failed uploads SHALL be apparent and SHALL prevent saving an answer that depends on that upload.

#### Scenario: Replace an answer image
- **WHEN** an administrator successfully uploads a replacement image
- **THEN** that answer card displays the replacement in the local edit
- **AND** the saved question continues referencing its previous image until the question is saved

#### Scenario: Upload fails
- **WHEN** a replacement image upload fails
- **THEN** the failure appears on the affected answer card and its previous image remains available

### Requirement: Unsaved student preview
Administrators SHALL be able to preview the current local question through teaching content, answer selection, and feedback using the same presentation and answer-evaluation behavior as the student quiz. Preview SHALL not save content, create quiz flags, send notifications, or complete onboarding. Returning to editing SHALL retain the local edit.

#### Scenario: Preview before saving
- **WHEN** an administrator previews a locally edited question
- **THEN** the preview uses the unsaved wording, images, answer order, correct selections, and explanations

#### Scenario: Try incorrect and correct selections
- **WHEN** an administrator submits selections in preview
- **THEN** the preview displays the corresponding feedback or success state locally
- **AND** no student activity or onboarding side effects are recorded

#### Scenario: Preview incomplete content
- **WHEN** an administrator requests a preview of content missing student-rendering requirements
- **THEN** the interface identifies the missing content and preserves the edit for completion
