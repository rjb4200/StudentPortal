# Spec Delta

## MODIFIED Requirements

### Requirement: Configurable onboarding welcome message
The system SHALL allow admin users to configure a welcome message shown on the dashboard to students whose account status is `pending`. The message SHALL NOT be shown to certified students. The message SHALL be shown only when an active welcome template exists.

#### Scenario: Configure welcome message
- **WHEN** an admin sets a welcome message title and body text
- **THEN** the message is displayed on the dashboard of pending students
- **AND** the message is not displayed on the dashboard of certified students

#### Scenario: Certified student does not see the welcome message
- **WHEN** a certified student opens the dashboard and an active welcome message exists
- **THEN** the onboarding welcome banner is not rendered
- **AND** the student lands on the normal operational dashboard

#### Scenario: Pending student sees the welcome message
- **WHEN** a pending student opens the dashboard and an active welcome message exists
- **THEN** the onboarding welcome banner is rendered with the configured title and body

#### Scenario: Deactivate welcome message
- **WHEN** an admin deactivates the welcome message
- **THEN** no welcome message is shown to any student
