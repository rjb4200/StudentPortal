# admin-activity-reporting

## Purpose

Scheduled administrative reporting that summarizes student ride activity, hours by training class, registry counts, and upcoming coverage, and delivers the summary by email to opted-in administrators.

## Requirements

### Requirement: Report scheduling and period selection
The system SHALL evaluate the Eastern calendar date during the existing daily sweep and send the weekly report on Sundays and the monthly report on the first day of each month. The weekly report SHALL cover the seven Eastern calendar days ending on the send date plus the next seven days. The monthly report SHALL cover the previous Eastern calendar month plus the coming week. When both reports are due on the same day, the system SHALL send the monthly report and skip the weekly report.

#### Scenario: Weekly report on Sunday
- **WHEN** the Eastern calendar date is a Sunday and the monthly report is not due
- **THEN** the system sends the weekly report covering the seven days ending that Sunday and the next seven days

#### Scenario: Monthly report on the first
- **WHEN** the Eastern calendar date is the first day of a month
- **THEN** the system sends the monthly report covering the previous Eastern calendar month

#### Scenario: Monthly report supersedes weekly
- **WHEN** the first day of a month falls on a Sunday
- **THEN** the system sends only the monthly report for that date

#### Scenario: No duplicate send on re-run
- **WHEN** the daily sweep runs more than once for the same Eastern calendar date
- **THEN** at most one report is sent for each report period

### Requirement: Weekly report content
The weekly report SHALL include recap totals for the recap period — distinct students with approved shifts, total scheduled hours, days with at least one approved shift, and cancelled shift count — an hours-by-class table, a class-windows summary, and a day-by-day lookahead for the next seven Eastern calendar days.

#### Scenario: Weekly recap totals
- **WHEN** the weekly report is generated
- **THEN** it shows distinct students, total scheduled hours, days with coverage, and cancelled shifts for the recap period

#### Scenario: Weekly hours by class
- **WHEN** the weekly report is generated
- **THEN** it includes the aggregate hours-by-class table for the recap period

#### Scenario: Weekly class windows
- **WHEN** the weekly report is generated
- **THEN** it includes classes active in the period, opening within the soon window, and closing within the soon window

#### Scenario: Weekly lookahead
- **WHEN** the weekly report is generated
- **THEN** it includes coverage for each of the next seven Eastern calendar days

### Requirement: Monthly report content
The monthly report SHALL include activity totals for the previous Eastern calendar month, a roster snapshot of certified, pending, and expired students, a registry snapshot of active training sites and instructors plus classes active in the report period, evaluation count with average rating and flagged count, an hours-by-class table, a class-windows summary, and a next-week lookahead.

#### Scenario: Monthly activity and roster snapshot
- **WHEN** the monthly report is generated
- **THEN** it shows the previous month's activity totals and current certified, pending, and expired student counts

#### Scenario: Monthly registry and class snapshot
- **WHEN** the monthly report is generated
- **THEN** it shows active training site and instructor counts and the count of classes whose ride-time window overlaps the report period

#### Scenario: Monthly evaluation summary
- **WHEN** the monthly report is generated
- **THEN** it shows the previous month's evaluation count, average overall rating, and flagged evaluation count

#### Scenario: Monthly class windows
- **WHEN** the monthly report is generated
- **THEN** it includes classes active in the period, opening within the soon window, and closing within the soon window

#### Scenario: Monthly lookahead
- **WHEN** the monthly report is generated
- **THEN** it includes coverage for the coming seven Eastern calendar days

### Requirement: Hours-by-class aggregation
The system SHALL aggregate approved shifts by the student's training class and report, per class, the class name, instructor, count of distinct students with approved shifts in the period, total hours, shift count, and distinct day count. Classes SHALL be ordered by total hours descending. Students without a training class SHALL be reported in an "Unassigned" row. Report emails SHALL NOT contain student names.

#### Scenario: Aggregate by class
- **WHEN** approved shifts exist for students in two training classes during the period
- **THEN** the report shows one aggregate row per class with distinct student count, hours, shifts, and days

#### Scenario: Unassigned students
- **WHEN** a student with approved shifts has no training class
- **THEN** that student's hours appear in an "Unassigned" row

#### Scenario: No student names in reports
- **WHEN** any weekly or monthly report email is generated
- **THEN** it contains no individual student names

#### Scenario: Only approved shifts count
- **WHEN** a schedule in the period has a status other than approved
- **THEN** it is excluded from hours, student counts, shift counts, and day counts

### Requirement: Class ride-time window reporting
The system SHALL determine class activity from each class's ride-time window rather than its registry status. A class SHALL be active in a report when its ride-time window overlaps the report period. The report SHALL list classes whose window opens within the next 14 days and classes whose window closes within the next 14 days. Archived and rejected classes SHALL be excluded.

#### Scenario: Active class by window overlap
- **WHEN** a class ride-time window overlaps the report period
- **THEN** the class counts as active even if its registry status is not `active`

#### Scenario: Opening soon
- **WHEN** a class ride-time window starts within the next 14 days
- **THEN** the report lists it under classes opening soon

#### Scenario: Closing soon
- **WHEN** a class ride-time window ends within the next 14 days
- **THEN** the report lists it under classes closing soon

#### Scenario: Archived and rejected classes excluded
- **WHEN** a class is archived or rejected
- **THEN** it does not appear in the active, opening-soon, or closing-soon lists

### Requirement: Hour computation from explicit times
The system SHALL compute a shift's hours from `start_time` and `end_time` when both are present. An end time earlier than the start time SHALL be treated as crossing midnight; equal start and end times SHALL contribute zero hours.

#### Scenario: Explicit times take precedence
- **WHEN** an approved shift has both start and end times
- **THEN** its hours are computed from those times even if a standard window exists

#### Scenario: Overnight shift
- **WHEN** an approved shift ends earlier than its start time
- **THEN** its duration is treated as crossing midnight

#### Scenario: Equal start and end times
- **WHEN** an approved shift has identical start and end times
- **THEN** it contributes zero hours rather than a 24-hour rotation

### Requirement: Standard shift fallback
Students SHALL NOT be assumed to work 24-hour rotations. When either time is missing, a `full`, `day`, or `night` shift SHALL contribute 12 hours. A `custom` shift without times SHALL be excluded from hours and counted as excluded. Student shifts are normally 12 hours and SHALL NOT exceed the 07:00–22:00 window.

#### Scenario: Standard shift fallback is 12 hours
- **WHEN** an approved `full`, `day`, or `night` shift has no times
- **THEN** it contributes 12 hours and never 24 hours

#### Scenario: Custom shift without times is excluded
- **WHEN** an approved `custom` shift has no times
- **THEN** it contributes no hours and the report counts it as excluded

#### Scenario: Maximum student window
- **WHEN** an approved shift runs from 07:00 to 22:00
- **THEN** it contributes 15 hours

### Requirement: Lookahead coverage
The lookahead SHALL list each of the next seven Eastern calendar days with the count of approved students and the count of preceptors on duty for that date's rotation shift. It SHALL indicate blocked days, flag days whose approved student count exceeds the on-duty preceptor count, report pending shift requests separately from approved coverage, and note classes whose ride-time window ends during the lookahead.

#### Scenario: Daily approved and preceptor counts
- **WHEN** the lookahead is generated
- **THEN** each day shows approved student count and on-duty preceptor count

#### Scenario: Preceptor over-capacity flag
- **WHEN** a lookahead day has more approved students than on-duty preceptors
- **THEN** that day is flagged as over the preceptor pool

#### Scenario: Blocked day shown
- **WHEN** a lookahead day is blocked
- **THEN** it is marked as blocked rather than shown as an uncovered day

#### Scenario: Pending requests are not coverage
- **WHEN** a lookahead day has pending but not approved shift requests
- **THEN** those requests are reported separately and do not count as approved coverage

#### Scenario: Class window ending
- **WHEN** a training class ride-time window ends within the lookahead
- **THEN** the report notes the class and end date

### Requirement: Recipient opt-in and delivery
The system SHALL send each report individually to every active admin account whose matching report preference is enabled, and SHALL exclude inactive accounts and accounts with the preference disabled. If no account is enabled, the system SHALL record the run as skipped without sending email.

#### Scenario: Only opted-in active admins receive reports
- **WHEN** a report is sent
- **THEN** each active admin with the matching preference enabled receives an individual copy, and other accounts do not

#### Scenario: No enabled recipients
- **WHEN** no active admin has the matching report preference enabled
- **THEN** the system records the run as skipped and sends no email

### Requirement: Idempotent delivery and history
The system SHALL record a delivery entry for each report period and recipient with a delivery status and any error, and SHALL NOT send a second copy for a period already recorded as sent to that recipient. A retry for a partially failed period SHALL send only to recipients without a successful delivery for that period. The daily sweep SHALL record the report outcome in durable job history.

#### Scenario: Duplicate delivery prevented
- **WHEN** a report period already has a successful delivery for a recipient
- **THEN** a later run does not send that recipient another copy

#### Scenario: Failure recorded
- **WHEN** email delivery fails for a recipient
- **THEN** the failure and error are recorded for that period and recipient

#### Scenario: Retry targets failed recipients only
- **WHEN** a period has both successful and failed deliveries and the system retries
- **THEN** only recipients without a successful delivery receive another copy

### Requirement: Report email presentation
Each report email SHALL use the WFD-branded email shell, identify the report type and period in the subject and body, and state that hours are scheduled hours rather than verified attendance.

#### Scenario: Branded report email
- **WHEN** a report email is generated
- **THEN** it uses the branded shell and names the report type and period

#### Scenario: Scheduled-hours disclaimer
- **WHEN** a report email includes hours
- **THEN** it states that hours are scheduled hours and may not reflect verified attendance
