# Spec Delta

## MODIFIED Requirements

### Requirement: Student account editing
The system SHALL allow admin users to edit student personal information (name, email, phone, school, instructor, contact), training class, status (including `rejected`), blacklist flag, test-record flag, auth linkage, previous-student linkage, and no-show count from the Account Management page. Admin edits SHALL NOT change `students.id`.

#### Scenario: Edit student info
- **WHEN** an admin changes a student's name, email, or school information and saves
- **THEN** the student record is updated and changes reflect on the roster and dashboard

#### Scenario: Change student status
- **WHEN** an admin changes a student's status from pending to certified
- **THEN** the student's dashboard access is updated on next middleware check

#### Scenario: Archive student
- **WHEN** an admin changes a student's status to `archived`
- **THEN** the student can no longer access `/dashboard` and the historical row remains available to admins

#### Scenario: Manage test-record flag
- **WHEN** an admin marks or unmarks a student as a test record
- **THEN** the `is_test_record` value is updated without modifying the student's primary key or historical fields

#### Scenario: Student roster links to edit page
- **WHEN** an admin clicks a student name in the Daily Ops Student Roster
- **THEN** the browser navigates to `/admin/accounts?edit=<student-id>` with the student's edit form open

#### Scenario: Rejected status is editable
- **WHEN** an admin opens a student whose status is `rejected`
- **THEN** the status selector displays `rejected` as the selected option and the admin can change it

#### Scenario: Change student training class
- **WHEN** an admin selects a different training class for a student in the edit form and confirms the preview
- **THEN** the student's class and associated placement information are updated to match the selected class

## ADDED Requirements

### Requirement: Training class selector options
The student edit form SHALL provide a Training Class selector listing active training classes, always including the student's currently assigned class even when inactive or expired, plus a "No class / legacy" option. Each option SHALL show site, class name, lifecycle, and date window. Selecting a class SHALL display its site, instructor, class start date, and ride-time end date as read-only placement preview; class dates SHALL NOT be editable from the student form.

#### Scenario: List selectable classes
- **WHEN** an admin opens the edit form for a student
- **THEN** the Training Class selector lists active classes with site, class name, lifecycle, and date window

#### Scenario: Preserve current class when inactive
- **WHEN** the student's currently assigned class is inactive or expired
- **THEN** that class remains available and selected in the selector rather than disappearing

#### Scenario: Preview placement without date editing
- **WHEN** an admin selects a class in the selector
- **THEN** the form shows the class's site, instructor, class start date, and ride-time end date as read-only values with no per-student date inputs

#### Scenario: Legacy student without a class
- **WHEN** the student has no assigned training class
- **THEN** the selector displays the "No class / legacy" option and existing legacy fields remain available

### Requirement: Class change placement synchronization
Changing a student's training class SHALL show a confirmation preview of the previous and new class and placement fields before saving. Confirming SHALL synchronize the student's placement data from the selected class; cancelling SHALL leave the student unchanged.

#### Scenario: Confirm class change for certified student
- **WHEN** an admin changes a certified student's class and confirms the preview
- **THEN** the student's `training_class_id`, `training_site_id`, and `instructor_id` are set from the selected class, legacy `school_name`, `instructor_name`, and `instructor_contact` are derived from the class, and `access_until` is set from the class ride-time end date

#### Scenario: Confirm class change for pending student
- **WHEN** an admin changes a pending student's class and confirms the preview
- **THEN** the student's class, training site, instructor, and legacy contact fields are updated while `access_until` remains unchanged

#### Scenario: Cancel class change
- **WHEN** an admin dismisses the class-change confirmation preview
- **THEN** no student fields are changed

### Requirement: Schedule window warning for class change
Before saving a training class change, the system SHALL check the student's schedules for dates outside the selected class's date window and warn the admin when any exist. The warning SHALL identify how many schedules fall outside the window and SHALL NOT block saving or modify any schedules.

#### Scenario: Schedules outside new class window
- **WHEN** the selected class window excludes one or more of the student's existing schedules
- **THEN** the form displays a warning naming the outside-window count before save and saving leaves those schedules unchanged

#### Scenario: All schedules within new class window
- **WHEN** all of the student's existing schedules fall within the selected class window
- **THEN** no schedule window warning is displayed

### Requirement: Class change authorization and audit
Training class changes SHALL be saved through an admin-only server operation that validates the selected class and records an audit log entry with the student, previous class, new class, and acting admin. Non-admin requests SHALL be rejected with no data changes. A selected class SHALL be accepted only when it is active or is the student's current class.

#### Scenario: Authorized class change is audited
- **WHEN** an admin saves a valid training class change
- **THEN** the change succeeds and an audit log entry records the student, old class, new class, and admin identity

#### Scenario: Non-admin class change rejected
- **WHEN** a non-admin requests a student class change
- **THEN** the request is rejected and the student record is unchanged

#### Scenario: Invalid class rejected
- **WHEN** a request selects a class that is inactive and not the student's current class
- **THEN** the request is rejected with a validation error and the student record is unchanged
