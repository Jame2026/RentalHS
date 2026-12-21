# RHMS operating and development workflows

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Database](DATABASE.md) · [Design](DESIGN.md) · [Testing](TESTING.md) · [Changelog](CHANGELOG.md)

## Move-in

1. Confirm property access, room availability and dates. Register every occupant and identify the primary contact.
2. Agree on rent, currency, due date, deposit and tariff. Record initial readings and generate the agreement for review.
3. Commit the signed contract after rechecking availability. Record any deposit separately and complete check-in.

## Month-end billing

1. Select the property and billing month. Flag missing readings and unexpected decreases for review. For a replacement, close the old meter and record the new starting value.
2. Multiply each usage difference by the applicable rate. Add rent and approved adjustments. Hold drafts with missing conversions or unapproved split periods.
3. Review the draft, issue it once and print the selected language. Show previous unpaid balances separately to avoid charging them twice.
4. Record each confirmed installment and issue its receipt. A positive balance past the due date is overdue even after a partial payment.
5. Reconcile receipts less reversals by currency against collections. Compare operating cash collected less paid expenses with the cash report. Keep deposits separate.

## Move-out

Take final readings, settle approved final charges and record deductions with evidence. Refund the remaining deposit and close the contract. Retain outstanding debt on the tenant ledger. Release the room after inspection or place it in maintenance.

## Development cycle

Choose a pending goal from [TASKS.md](TASKS.md). Reproduce its acceptance case, implement the smallest complete change, run tests and review both locales. Record evidence and update the change history. For a failed release, pause jobs, restore the compatible application version and reconcile any writes before resuming billing.
