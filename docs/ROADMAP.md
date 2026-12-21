# RHMS delivery roadmap

[Index](../AGENTS.md#document-index) · Related: [Goals](GOALS.md) · [Tasks](TASKS.md) · [Testing](TESTING.md) · [Changelog](CHANGELOG.md)

Use the exit checks below to decide when to advance. Build tests, access controls and audit events alongside each feature. Phase 12 verifies the combined release.

| Phase | Deliverable | Goals | Exit check |
|---|---|---|---|
| 01 | Foundation | G01 | Build from a clean checkout and migrate an empty test database. |
| 02 | Identity and property access | G02, G03 | Manager A cannot read, change or export a tenant from property B. |
| 03 | Bilingual interface | G04, G05 | Switch km to en on a tenant detail page. Keep the same record and preserve Khmer names. |
| 04 | Property inventory | G07, G08 | Reserve a room and confirm it leaves the available list. |
| 05 | Tenant records | G09 | Save សុខ ដារ៉ា and search by ដារ៉ា. Verify the phone retains its leading zero. |
| 06 | Leases and deposits | G10, G11 | Collect 100 USD, deduct 15 and refund 85. Balance is zero and rent is unchanged. |
| 07 | Meter readings | G12 | Compute 150 kWh and 12 m³ from the reference readings. Reject an unexplained decrease. |
| 08 | Monthly billing | G13 | Run the same billing period twice. Exactly one regular invoice exists per contract. |
| 09 | Collections and receipts | G14, G15 | Two installments produce two receipts. Reprints keep the same numbers. |
| 10 | Dashboard and reporting | G06, G16, G17 | Reconcile report totals with source entries by currency, excluding deposits from rent. |
| 11 | Administration and recovery | G23, G24, G25 | Change the default tariff and confirm an issued invoice reprints unchanged. |
| 12 | MVP release | G26, G27 | Rehearse release and rollback on staging and verify the previous build still reads its data. |
| 13 | Repairs | G18 | Close a repair with one linked expense. Reopening it creates no duplicate expense. |
| 14 | Messaging and KHQR | G19, G20, G21 | Unlink the recipient before dispatch. No message is sent. |
| 15 | Tenant self-service | G22 | Tenant A cannot retrieve tenant B’s receipt by changing its identifier. |

After phase 12, schedule separate releases for phases 13–15. Repeat applicable release checks before each launch. KHQR needs provider sandbox access. The portal depends on verified tenant-to-account links.
