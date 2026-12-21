# RHMS operating and development workflows

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Database](DATABASE.md) · [Design](DESIGN.md) · [Testing](TESTING.md) · [Changelog](CHANGELOG.md)

## Move-in

1. Confirm property access, room availability and dates. A room under maintenance, or in an archived property, cannot be rented. Register every occupant and identify the primary contact.
2. Agree on rent, currency, due date, deposit and tariff. Record initial readings and generate the agreement for review.
3. Commit the signed contract after rechecking availability. Record any deposit separately and complete check-in.

The [registration form](../src/frontend/features/tenants/components/TenantRegistrationForm.tsx) at /tenants/create records these steps together. The contract, readings and charges feed monthly billing. The deposit and advance post to the tenant ledger at once. Without a room it saves only the person, who can be given a room later from the Tenants page.

## Month-end billing

1. Select the property and billing month. Flag missing readings and unexpected decreases for review. For a replacement, close the old meter and record the new starting value.
2. Multiply each usage difference by the applicable rate. Add rent and approved adjustments. Hold drafts with missing conversions or unapproved split periods. Fees and rates come from the contract, then the room, then the property. Flat water uses the people living there at the end of the month, at least one.
3. Review the draft, issue it once and print the selected language. Show previous unpaid balances separately to avoid charging them twice.
4. Record each confirmed installment and issue its receipt. A positive balance past the due date is overdue even after a partial payment.
5. Reconcile receipts less reversals by currency against collections. Compare operating cash collected less paid expenses with the cash report. Keep deposits separate.

## Renewal

Renew from the contract page. The new contract waits as scheduled. On its start date the next person to open rentals, contracts or billing starts it: occupants and the deposit move over, and the old contract closes. The deposit can still pay the old contract's bills.

## Move-out

Use Checkout on the contract page. It takes final readings and damage charges, bills the last month by the day, uses the advance and then the deposit, closes every stay and frees the room. Unused advance stays as credit on the tenant ledger. Earlier months without an invoice are listed but not billed, so bill them first.

Without Checkout, do the steps by hand. Take final readings, settle approved final charges and record deductions with evidence. On [Security Deposits](../src/frontend/features/deposits/DepositsPage.tsx), apply the deposit to unpaid invoices, forfeit what covers damage and refund the rest. Close the contract. Retain outstanding debt on the tenant ledger. Release the room after inspection or place it in maintenance.

## Development cycle

Choose a pending goal from [TASKS.md](TASKS.md). Reproduce its acceptance case, implement the smallest complete change, run tests and review both locales. Record evidence and update the change history. For a failed release, pause jobs, restore the compatible application version and reconcile any writes before resuming billing.
