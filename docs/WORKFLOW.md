# RHMS operating and development workflows

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Database](DATABASE.md) · [Design](DESIGN.md) · [Testing](TESTING.md) · [Changelog](CHANGELOG.md)

## Property settings

Open **Settings → Property settings**. Use **Create form** or **Edit form** to name a template and choose optional fields. Enable or disable a form to control its availability in Settings. Deleting a form keeps all property data. Templates are personal to the signed-in owner. Demo templates last for the browser tab.

Choose **Use form** to start a blank property with that template; fields show placeholders until filled. Use the property selector to edit an existing one. The form selector lists enabled templates. Fill all 15 required fields and correct any highlighted values before saving. The payment day moves to the last day of a shorter month when necessary. Changed rates and fees apply to future invoices. Issued invoices retain their snapshots.

Choose a property from the selector or use **Add property**. **Reset** restores the last loaded values.

Open **Property records** for search, archive controls and Excel actions. Choose **Download template** for the [v4 workbook](templates/RHMS-Property-v4.xlsx). Fill the Property sheet, retain Mapping and Lists, and keep phone and account numbers as text. **Import XLSX** asks for confirmation before saving. An existing code updates its property. A blank or unused code creates one. Correct any reported cells before retrying. Restore archived properties before updating them.

## Room settings

Open **Settings → Room settings** to create, edit, enable, disable or delete room forms. **Use form** opens a full-page Add room editor with that form's optional fields hidden. Switch forms with the **Room form** selector, check the required counter, and use **Reset** or **Save**. After saving, the form clears for the next room. At least one property must exist first. **Room records** opens the rooms list. Deleting a form keeps all rooms.

## Edit or delete a room

On **Rooms**, use the pencil or bin beside a room. Only owners and managers see them.

- **Edit** changes everything except the property. While a contract is open, the currency and status are locked, and a new rate does not change the contract's rent. Correct a mistyped meter number here; record a replaced meter on **Meter Readings**.
- **Room photos**: choose a cover and up to 20 gallery photos, or paste links. They upload when you save. Uploaded photos are not part of Excel exports.
- **Delete** needs the contract ended and any equipment moved out first. A room with past contracts or other records is hidden, its history stays, and its number cannot be used again in that property. A room that was never used is removed and its number is free.

## Property and room Excel forms

On Properties, **Export XLSX** downloads the current Active or Archived list and a blank Property sheet. Fill in that sheet and choose **Import XLSX** beside **Add property** to review a new property. Changes to the list sheet are ignored.

Choose **Download template** from the export menu on the Properties or Rooms list. Fill column B for one property and one room. The Property sheet groups required fields at the top. Press Enter to move down the input column and use the dropdowns where available. A star marks a required field.

1. On Properties, select **Import XLSX**, review the values in Add property and save. Skip this step for an existing property.
2. Enter the exact saved property name on the Room sheet. In Add room, import the workbook and review the rent, deposit and overrides before saving. A blank deposit uses the property's deposit months. A blank override inherits the property rate, and zero waives the charge.
3. The Edit property form has no Excel actions. Use the export menu on the list instead. Complete any missing required fields before importing it again. Protect exported contact and payment details. Property attachments stay in the app.

Import replaces the open form only after validation. A workbook can be up to 2 MB. Save each record separately.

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

## Move in and transfer

Both are on **Room Assignments**. Moving in takes the tenant, dates, rent, deposit, first month's rent and starting readings, and makes the room Occupied. Only people who never had a contract can be picked; add a returning tenant as new.

A transfer takes final readings of the old room and starting readings of the new one. If the month is already billed, the new rent starts on the 1st of the next month. Otherwise each room is charged for its own days, and the transfer day belongs to the new room.

## Move-out

Use Move out on Room Assignments or Checkout on the contract page; both open one form. It takes final readings, damage charges, notes and the room's next status. It bills the last month by the day unless that month is already billed, uses the advance and then the deposit, closes every stay and frees the room. Unused advance stays as credit on the tenant ledger. Earlier months without an invoice are listed but not billed, so bill them first.

Without Checkout, do the steps by hand. Take final readings, settle approved final charges and record deductions with evidence. On [Security Deposits](../src/frontend/features/deposits/DepositsPage.tsx), apply the deposit to unpaid invoices, forfeit what covers damage and refund the rest. Close the contract. Retain outstanding debt on the tenant ledger. Release the room after inspection or place it in maintenance.

## Development cycle

Choose a pending goal from [TASKS.md](TASKS.md). Reproduce its acceptance case, implement the smallest complete change, run tests and review both locales. Record evidence and update the change history. For a failed release, pause jobs, restore the compatible application version and reconcile any writes before resuming billing.
