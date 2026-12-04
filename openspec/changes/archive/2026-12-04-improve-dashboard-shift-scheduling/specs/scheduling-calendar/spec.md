# Spec Delta

## MODIFIED Requirements

### Requirement: One-click shift request
Clicking an eligible date cell for tomorrow or later SHALL open a minimal modal with shift type selection: Full Shift, Day, or Night. Selecting a shift type and confirming SHALL immediately create a schedule record with status `pending`. A globally blocked date is not eligible for the request flow, and today's date is not eligible for a new request.

#### Scenario: Request a Full Shift
- **WHEN** a student clicks an available date for tomorrow or later, selects "Full Shift" from the modal, and confirms
- **THEN** a schedule record is created with `shift_type = 'full'`, `status = 'pending'`, and the date cell updates to yellow/striped styling

#### Scenario: Request a Day Shift
- **WHEN** a student clicks an available date for tomorrow or later, selects "Day" from the modal, and confirms
- **THEN** a schedule record is created with `shift_type = 'day'`, `status = 'pending'`

#### Scenario: Request a Night Shift
- **WHEN** a student clicks an available date for tomorrow or later, selects "Night" from the modal, and confirms
- **THEN** a schedule record is created with `shift_type = 'night'`, `status = 'pending'`

#### Scenario: Cannot request today's date
- **WHEN** a student clicks today's date and no personal schedule exists for that date
- **THEN** no modal opens for a new request and the date cell is non-interactive for scheduling

#### Scenario: Cannot request past dates
- **WHEN** a student clicks a date before today
- **THEN** no modal opens and the date cell is non-interactive

#### Scenario: Cannot request a blocked date
- **WHEN** a student clicks a globally blocked date without an existing personal schedule
- **THEN** no modal opens and the date cell is non-interactive

#### Scenario: Block occurs while request modal is open
- **WHEN** a student submits a request after an admin has blocked the selected date
- **THEN** the request is rejected without creating a schedule and the dashboard displays an unavailable-date error

#### Scenario: Cancel shift request modal
- **WHEN** a student opens the shift type modal and clicks cancel or outside the modal
- **THEN** no schedule record is created and the date cell remains unchanged

## ADDED Requirements

### Requirement: Shift request lead-time enforcement
The system SHALL reject any new shift request whose date is earlier than tomorrow in the `America/New_York` calendar, regardless of whether the request originates from the dashboard or another caller. A rejected request SHALL create no schedule record. Existing schedules dated today SHALL remain readable, viewable, cancellable, and approvable.

#### Scenario: Same-day request bypasses the dashboard
- **WHEN** a caller submits a valid-looking shift request for today directly to the request API
- **THEN** the API rejects the request with an error stating that shifts may be scheduled for tomorrow or later
- **AND** no schedule record is created

#### Scenario: Direct database insert for today
- **WHEN** a schedule insertion is attempted with a date earlier than tomorrow in Eastern Time, including through a service-role writer
- **THEN** the database rejects the insertion

#### Scenario: Today's existing schedule stays usable
- **WHEN** a student has a pending or approved schedule dated today
- **THEN** the student can still open that schedule's details and request cancellation
- **AND** an admin can still approve or reject the pending schedule

#### Scenario: Eastern midnight boundary
- **WHEN** the UTC calendar date has advanced but the Eastern calendar date is still yesterday
- **THEN** the earliest requestable date is determined by the Eastern date, not the UTC date
