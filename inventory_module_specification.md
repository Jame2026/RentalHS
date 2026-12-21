# Inventory Module — Complete Production Specification

The **Inventory** module tracks every physical asset, appliance, piece of furniture, key, and safety item inside a **Property** (shared/common areas or storage) or assigned to a specific **Room**. It connects directly to **Leases** for check-in/check-out inspections, deposit deductions, and maintenance history.

---

## 1. Core Tracking Strategy: Serialized vs. Bulk Items

In a real rental system, mixing single high-value appliances with bulk items inside a naive schema causes messy repair logs and inaccurate check-out counts. Enforce a `trackingMode` enum on every record:

* **`INDIVIDUAL` (Serialized / Unique Asset):** Used for AC units, refrigerators, TVs, washing machines, water heaters, and CCTV cameras.
  * `quantity` is **locked to `1`**.
  * Has its own `assetTag`, `serialNumber`, `warrantyExpiryDate`, and independent maintenance/transfer history.
* **`BULK` (Fungible / Grouped Quantity):** Used for keys, chairs, dining plates, curtains, light bulbs, and access cards.
  * `quantity` can be **`>= 1`** (and adjusted via stock in/out or split across rooms).
  * Deductions on move-out are calculated per missing/damaged unit (`missingCount * replacementCost`).

---

## 2. Categories & Sub-Items

| Category Enum | Examples | Typical Tracking Mode |
| :--- | :--- | :--- |
| `APPLIANCE` | Air conditioner (AC), refrigerator, water heater, fan, washing machine, TV, microwave, Wi-Fi router | `INDIVIDUAL` |
| `FURNITURE` | Bed frame, mattress, wardrobe, desk, chair, sofa, dining table, curtains, mirror | `INDIVIDUAL` or `BULK` |
| `ACCESS_SECURITY` | Room keys, main gate keys, access cards/fobs, AC/TV remotes, CCTV camera, fire extinguisher | `BULK` (keys) / `INDIVIDUAL` (CCTV) |
| `UTILITY_FITTING` | Light bulbs, shower head, bidet sprayer, faucet, water filter | `BULK` |
| `KITCHENWARE` | Plates, cups, utensils, cookware, gas stove | `BULK` / `INDIVIDUAL` |
| `OTHER` | Miscellaneous building or room items | Either |

---

## 3. Normalized Database Schema

### Table 1: `inventory_items` (Master Asset Record)

| Field | Type | Constraints / Default | Purpose & Validation Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, auto-generated | Primary identifier. |
| `propertyId` | `UUID` | FK → `properties.id`, NOT NULL | Owning building. Immutable after creation (use a transfer workflow for cross-property moves). |
| `roomId` | `UUID` | FK → `rooms.id`, NULLABLE | Required when `locationType = 'ROOM'`; **must be `NULL`** when `COMMON_AREA` or `STORAGE`. |
| `assetTag` | `VARCHAR(50)` | UNIQUE per `propertyId`, NULLABLE | Printed barcode/QR label (e.g., `SR-AC-001`). Auto-generate if omitted for `INDIVIDUAL` items. |
| `serialNumber` | `VARCHAR(100)` | NULLABLE | Manufacturer serial number for warranty claims. |
| `name` | `VARCHAR(150)` | NOT NULL | Descriptive label (e.g., *"Samsung Inverter AC 1.5HP"*). |
| `category` | `ENUM` | NOT NULL | `APPLIANCE`, `FURNITURE`, `ACCESS_SECURITY`, `UTILITY_FITTING`, `KITCHENWARE`, `OTHER`. |
| `trackingMode` | `ENUM` | NOT NULL, default `INDIVIDUAL` | `INDIVIDUAL` (forces `quantity = 1`) or `BULK`. |
| `brand` | `VARCHAR(80)` | NULLABLE | Manufacturer brand (e.g., `Panasonic`). |
| `model` | `VARCHAR(80)` | NULLABLE | Exact model number (e.g., `CS-PU12`). |
| `locationType` | `ENUM` | NOT NULL | `ROOM`, `COMMON_AREA`, `STORAGE`. |
| `locationDetail` | `VARCHAR(150)` | NULLABLE | Required if `locationType = 'COMMON_AREA'` or `'STORAGE'` (e.g., *"3F Hallway East"*, *"Shelf B2"*). |
| `quantity` | `INT` | NOT NULL, default `1`, `CHECK >= 0` | Locked to `1` if `trackingMode = 'INDIVIDUAL'`. |
| `condition` | `ENUM` | NOT NULL, default `NEW` | `NEW`, `GOOD`, `FAIR`, `DAMAGED`, `BROKEN`, `LOST`. |
| `trackingStatus` | `ENUM` | NOT NULL, default `IN_USE` | `IN_USE`, `IN_STORAGE`, `UNDER_REPAIR`, `DISPOSED`. |
| `currency` | `CHAR(3)` | NOT NULL | ISO code (`USD`, `KHR`). Defaults to `properties.currency`. |
| `purchaseDate` | `DATE` | NULLABLE | Must be `<= CURRENT_DATE`. |
| `purchasePrice` | `DECIMAL(10,2)` | NULLABLE, `CHECK >= 0` | Original purchase cost for asset valuation. |
| `replacementCost` | `DECIMAL(10,2)` | NULLABLE, `CHECK >= 0` | Per-unit charge billed to tenant if lost/destroyed (e.g., `$5.00` per key). |
| `usefulLifeMonths` | `INT` | NULLABLE, `CHECK > 0` | Optional lifespan (e.g., `60` for AC) for straight-line depreciation on deposit claims. |
| `warrantyExpiryDate` | `DATE` | NULLABLE | Must be `>= purchaseDate` if both are set. |
| `supplierName` | `VARCHAR(120)` | NULLABLE | Vendor/store name. |
| `receiptUrl` | `TEXT` | NULLABLE | Uploaded invoice/receipt photo or PDF. |
| `serviceIntervalDays` | `INT` | NULLABLE, `CHECK > 0` | E.g., `180` for AC cleaning every 6 months. |
| `lastServiceDate` | `DATE` | NULLABLE | Updated automatically when a `maintenance_log` is marked `COMPLETED`. |
| `nextServiceDate` | `DATE` | NULLABLE | Auto-computed as `lastServiceDate + serviceIntervalDays` unless overridden. |
| `photoUrls` | `JSONB` | default `[]` | Array of baseline photo URLs (`string[]`). |
| `notes` | `TEXT` | NULLABLE | Permanent notes (e.g., *"Minor dent on lower-left panel"*). |
| `createdBy` | `UUID` | FK → `users.id`, NOT NULL | Audit creator. |
| `createdAt` / `updatedAt` | `TIMESTAMPTZ` | NOT NULL | Auto-managed timestamps. |
| `deletedAt` | `TIMESTAMPTZ` | NULLABLE | Soft delete only—never hard-delete items referenced by inspections. |

**Recommended Indexes:**
* `(propertyId, roomId, deletedAt)` — fast room check-in sheet lookup.
* `(propertyId, trackingStatus, nextServiceDate)` — maintenance reminder dashboard.
* `(propertyId, assetTag)` — unique partial index `WHERE deletedAt IS NULL`.

---

### Table 2: `inventory_inspections` & `inventory_inspection_items` (Check-In / Check-Out Snapshots)

Never overwrite `inventory_items` directly to represent a lease's move-in state. Store immutable snapshots:

* **`inventory_inspections`**
  * `id` (`UUID`, PK)
  * `leaseId` (`UUID`, FK → `leases.id`, NOT NULL)
  * `roomId` (`UUID`, FK → `rooms.id`, NOT NULL)
  * `type` (`ENUM`: `CHECK_IN`, `CHECK_OUT`, `ROUTINE_AUDIT`)
  * `inspectedAt` (`TIMESTAMPTZ`, NOT NULL)
  * `inspectedBy` (`UUID`, FK → `users.id`, NOT NULL)
  * `tenantConfirmed` (`BOOLEAN`, default `false`) & `tenantSignedAt` (`TIMESTAMPTZ`, NULLABLE)
  * `status` (`ENUM`: `DRAFT`, `FINALIZED`) — once `FINALIZED`, rows are **read-only**.
  * `totalDeductionAmount` (`DECIMAL(10,2)`, default `0`) — populated on `CHECK_OUT`.
  * `summaryNotes` (`TEXT`, NULLABLE)

* **`inventory_inspection_items`** *(one row per asset verified)*
  * `id` (`UUID`, PK)
  * `inspectionId` (`UUID`, FK → `inventory_inspections.id`, NOT NULL)
  * `inventoryItemId` (`UUID`, FK → `inventory_items.id`, NOT NULL)
  * `itemNameSnapshot` (`VARCHAR(150)`, NOT NULL) — protects history if the item is renamed later.
  * `expectedQuantity` (`INT`, NOT NULL) — copied from `inventory_items.quantity` (or `CHECK_IN` snapshot).
  * `actualQuantity` (`INT`, NOT NULL)
  * `condition` (`ENUM`: `NEW`, `GOOD`, `FAIR`, `DAMAGED`, `BROKEN`, `LOST`)
  * `damageClassification` (`ENUM`, NULLABLE): `NONE`, `NORMAL_WEAR_AND_TEAR`, `TENANT_FAULT`, `MISSING`.
  * `chargeAmount` (`DECIMAL(10,2)`, default `0`) — approved deduction for this line item.
  * `chargeNote` (`TEXT`, NULLABLE)
  * `photoUrls` (`JSONB`, default `[]`) — timestamped evidence photos.

---

### Table 3: `inventory_maintenance_logs` (Repairs & Scheduled Servicing)

* `id` (`UUID`, PK)
* `inventoryItemId` (`UUID`, FK → `inventory_items.id`, NOT NULL)
* `maintenanceTicketId` (`UUID`, FK → `maintenance_tickets.id`, NULLABLE) — links to tenant repair request if applicable.
* `serviceType` (`ENUM`: `PREVENTIVE_CLEANING`, `REPAIR`, `PART_REPLACEMENT`, `WARRANTY_CLAIM`, `INSPECTION`)
* `status` (`ENUM`: `SCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`)
* `serviceDate` (`DATE`, NOT NULL)
* `issueDescription` (`TEXT`, NOT NULL)
* `resolutionNotes` (`TEXT`, NULLABLE)
* `cost` (`DECIMAL(10,2)`, default `0`)
* `paidBy` (`ENUM`: `LANDLORD`, `TENANT`, `WARRANTY`)
* `technicianName` / `technicianPhone` (`VARCHAR`, NULLABLE)
* `receiptUrl` (`TEXT`, NULLABLE)
* `expenseId` (`UUID`, FK → `expenses.id`, NULLABLE) — auto-creates a building expense record when `paidBy = 'LANDLORD'` and `cost > 0`.

---

### Table 4: `inventory_transfer_logs` (Immutable Movement History)

* `id` (`UUID`, PK)
* `inventoryItemId` (`UUID`, FK → `inventory_items.id`, NOT NULL)
* `quantityMoved` (`INT`, NOT NULL, default `1`)
* `fromLocationType` / `toLocationType` (`ENUM`: `ROOM`, `COMMON_AREA`, `STORAGE`)
* `fromRoomId` / `toRoomId` (`UUID`, NULLABLE)
* `fromLocationDetail` / `toLocationDetail` (`VARCHAR(150)`, NULLABLE)
* `reason` (`ENUM`: `NEW_DEPLOYMENT`, `ROOM_SWAP`, `TENANT_REQUEST`, `REPAIR_OUT`, `REPAIR_RETURN`, `RETIRED`, `OTHER`)
* `notes` (`TEXT`, NULLABLE)
* `movedBy` (`UUID`, FK → `users.id`, NOT NULL)
* `movedAt` (`TIMESTAMPTZ`, NOT NULL, default `now()`)

---

## 4. State Transitions & Cross-Field Validation Rules

### Cross-Field Constraints (Enforce in API + DB)
1. **Location Consistency:**
   * If `locationType === 'ROOM'` → `roomId` must be non-null, and that room must belong to `propertyId`.
   * If `locationType !== 'ROOM'` → `roomId` must be `null`.
2. **Quantity & Tracking Mode:**
   * If `trackingMode === 'INDIVIDUAL'` → reject any create/update where `quantity !== 1`.
3. **Status vs. Location:**
   * `trackingStatus === 'IN_STORAGE'` typically requires `locationType === 'STORAGE'`.
   * `trackingStatus === 'DISPOSED'` locks the item from being assigned to new inspections or transfers.
4. **Condition vs. Tracking Status:**
   * Setting `condition = 'LOST'` should prompt/auto-update `trackingStatus = 'DISPOSED'` (or require a write-off reason).
   * Setting `trackingStatus = 'UNDER_REPAIR'` should keep `roomId` null (moved out) or clearly flag the room's item as temporarily unavailable.

### Allowed `trackingStatus` Transitions
* `IN_STORAGE` → `IN_USE`, `UNDER_REPAIR`, `DISPOSED`
* `IN_USE` → `IN_STORAGE`, `UNDER_REPAIR`, `DISPOSED`
* `UNDER_REPAIR` → `IN_USE`, `IN_STORAGE`, `DISPOSED`
* `DISPOSED` → *(terminal state; no further transitions except admin restore)*

---

## 5. Check-Out Deposit Deduction Logic

When computing `chargeAmount` on an `inventory_inspection_items` row:

1. **Missing Quantity (`actualQuantity < expectedQuantity`):**
   * `missingQty = expectedQuantity - actualQuantity`
   * If `damageClassification === 'MISSING'`: `chargeAmount = missingQty * item.replacementCost`
2. **Damaged or Broken (`condition` worsened from `CHECK_IN`):**
   * If `NORMAL_WEAR_AND_TEAR` → `chargeAmount = 0`.
   * If `TENANT_FAULT` & repairable → `chargeAmount = actualRepairQuote`.
   * If `TENANT_FAULT` & unrepairable → use either flat `replacementCost`, or **depreciated value**:
     $$\text{DepreciatedValue} = \text{purchasePrice} \times \max\left(0,\; 1 - \frac{\text{ageInMonths}}{\text{usefulLifeMonths}}\right)$$
3. **Roll-Up:**
   * `inventory_inspections.totalDeductionAmount = SUM(chargeAmount)`
   * Pass that total directly into the lease's **Deposit Refund Settlement** as a line item with links to the evidence photos.

---

## 6. Key Edge Cases

* **Room Swap Mid-Lease:** If a tenant moves from `Room 101` to `Room 202`, close or snapshot `101`'s inspection and open a fresh `CHECK_IN` inspection for `202`.
* **Splitting a Bulk Record:** If `Room 101` has `quantity = 4` chairs and 1 moves to `STORAGE`, decrement `Room 101`'s record to `3`, create or increment the matching `STORAGE` record by `1`, and write a single `inventory_transfer_logs` entry for `quantityMoved = 1`.
* **Disputed Damage:** Support storing `tenantSignedAt` and `photoUrls` on both `CHECK_IN` and `CHECK_OUT` snapshots so there is clear before-and-after proof.
* **Tenant-Owned Items:** Add an optional boolean `isTenantOwned` (or exclude them from `inventory_items` entirely) so managers don't accidentally charge a tenant for damage to their own desk or mini-fridge.
* **Preventing Orphaned Active Inspections:** Block soft-deleting an `inventory_item` if it appears in any `DRAFT` inspection or active `UNDER_REPAIR` log.

---

## 7. Recommended API Endpoints & Create Payload

* `GET /properties/:propertyId/inventory` — Filter by `roomId`, `category`, `locationType`, `condition`, `trackingStatus`, `assetTag`, or `dueForService=true`.
* `POST /inventory` — Create a new item (supports optional initial transfer log creation).
* `POST /inventory/:id/transfer` — Atomically update location/room (and split bulk quantity if partial) + insert `inventory_transfer_logs` row inside a DB transaction.
* `POST /inventory/:id/maintenance` — Log repair/cleaning, update `lastServiceDate` / `nextServiceDate`, and optionally create a building expense.
* `POST /leases/:leaseId/inspections` — Auto-populate `DRAFT` inspection from current `roomId` inventory (or previous `CHECK_IN` snapshot for `CHECK_OUT`).
* `POST /inspections/:id/finalize` — Lock inspection as read-only and optionally sync `condition`/`quantity` back to `inventory_items`.

### Example `POST /inventory` Request Body

```json
{
  "propertyId": "uuid-prop-01",
  "roomId": "uuid-room-102",
  "name": "Samsung Inverter AC 1.5HP",
  "category": "APPLIANCE",
  "trackingMode": "INDIVIDUAL",
  "brand": "Samsung",
  "model": "AR12TYHQASINSV",
  "serialNumber": "SN-992837465",
  "locationType": "ROOM",
  "quantity": 1,
  "condition": "NEW",
  "trackingStatus": "IN_USE",
  "currency": "USD",
  "purchaseDate": "2026-12-01",
  "purchasePrice": 420.00,
  "replacementCost": 420.00,
  "usefulLifeMonths": 60,
  "warrantyExpiryDate": "2028-12-01",
  "serviceIntervalDays": 180,
  "photoUrls": ["https://cdn.example.com/inv/sr-ac-102.jpg"],
  "notes": "Includes original remote and outdoor bracket."
}
```