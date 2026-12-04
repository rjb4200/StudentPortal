# Spec Delta

## ADDED Requirements

### Requirement: Single scheduling entry point
The dashboard SHALL present exactly one control that starts a new shift request for a certified student. The remaining scheduling affordances SHALL be calendar date selection for an eligible date and actions that open details for an existing shift. Actions that open an existing shift SHALL NOT be presented as new-request controls.

#### Scenario: Certified student sees one scheduling action
- **WHEN** a certified student opens the dashboard
- **THEN** exactly one control that starts a new shift request is displayed
- **AND** that control appears in the hero command bar

#### Scenario: Opening the schedule section adds no second control
- **WHEN** the certified student selects the Schedule section with no scheduled shifts
- **THEN** the section does not render another button that starts a new shift request
- **AND** the student can still start a request from the hero command bar or by selecting an eligible calendar date

#### Scenario: Today's existing shift opens details
- **WHEN** a certified student selects today's calendar date and a personal shift exists for that date
- **THEN** the dashboard opens that shift's details instead of starting a new request
