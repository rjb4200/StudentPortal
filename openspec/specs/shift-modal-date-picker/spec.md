# shift-modal-date-picker Specification

## Purpose
Native date input in the shift request modal with class window constraints, and removal of duplicate "Schedule a Shift" button from the dashboard toolbar.

## Requirements

### Requirement: Shift modal includes date picker
The shift request modal SHALL include a native `<input type="date">` element that allows students to select or change the shift date before submitting the request. The picker SHALL NOT allow today's date or any earlier date, and the modal SHALL state "Shifts may be scheduled for tomorrow or later."

#### Scenario: Date picker defaults to pre-selected date
- **WHEN** the shift modal opens with a pre-selected date
- **THEN** the date picker displays that date as its current value when it is tomorrow or later
- **AND** the modal title reads "Request Shift" without displaying the date inline

#### Scenario: Date picker constrained to class window
- **WHEN** the student has a defined class ride-time window (`classStartDate` to `rideTimeEndDate`)
- **THEN** the date picker's `min` attribute is set to the later of tomorrow and `classStartDate`
- **AND** the date picker's `max` attribute is set to `rideTimeEndDate`
- **AND** today's date and dates outside this range are not selectable

#### Scenario: No class window constraint
- **WHEN** the student has no defined class ride-time window
- **THEN** the date picker's `min` attribute is set to tomorrow
- **AND** the date picker has no `max` constraint
- **AND** any date from tomorrow onward is selectable

#### Scenario: Date change syncs to parent
- **WHEN** the student selects a different eligible date in the picker
- **THEN** the parent dashboard's `selectedDate` state updates via the `onDateChange` callback
- **AND** the submit handler uses the updated date when confirming the request

#### Scenario: Guidance is visible while choosing a date
- **WHEN** the shift modal is open
- **THEN** the modal displays "Shifts may be scheduled for tomorrow or later."
- **AND** the guidance remains visible when the student changes the selected date

#### Scenario: Ineligible date cannot be submitted
- **WHEN** the selected date is today or earlier, including a pre-selected date that became ineligible while the modal was open
- **THEN** the Confirm Request control is disabled and no request is submitted

### Requirement: Schedule toolbar does not duplicate CTA
The dashboard SHALL present exactly one control that starts a new shift request. That control SHALL live in the hero command bar. The schedule section toolbar SHALL contain only view toggles, and the schedule section SHALL NOT render its own scheduling button. Calendar date selection SHALL remain an additional way to choose a date for the same request flow.

#### Scenario: Toolbar shows only view toggles
- **WHEN** a certified student navigates to the Schedule tab
- **THEN** the section toolbar displays Calendar/List toggle buttons only
- **AND** no "Schedule a Shift" button appears in the toolbar

#### Scenario: Empty schedule section has no duplicate button
- **WHEN** a certified student with no scheduled shifts opens the Schedule section
- **THEN** the section communicates that scheduling starts from the primary dashboard action
- **AND** the section does not render a second scheduling button
