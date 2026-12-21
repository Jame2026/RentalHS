# Properties Module — Complete Specification

The **Properties** module is the top-level entity in a rental house management system. It represents the physical buildings or locations you own or manage and establishes the default rules, utility rates, billing terms, and policies inherited by every **Room** and **Inventory** item inside it.

---

## Hierarchy & Relationships

```text
Property (1) ──< Rooms (Many) ──< Inventory Items (Many)
Property (1) ──< Shared Inventory Items / Storage (Many)
Property (1) ──< Building Expenses (Many)
```

| Related Entity | Relationship | Purpose |
| :--- | :--- | :--- |
| `rooms[]` | `1-to-Many` | Individual rentable units belonging to this property. |
| `inventoryItems[]` | `1-to-Many` | Common-area items (CCTV, hallways, gates) or warehouse stock assigned to this property. |
| `expenses[]` | `1-to-Many` | Building-level expenses (repairs, caretaker salaries, master utility bills). |

---

## 1. Basic Identification & Structure

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID / String` | Yes | Auto-generated | Unique primary identifier for the property. |
| `propertyCode` | `String(32)` | No | Unique, uppercase | Short internal code (e.g., `PROP-A`, `SR-01`). |
| `name` | `String(150)` | Yes | Min 2 chars | Display name of the building/house (e.g., *"Sunrise Rental House"*). |
| `propertyType` | `Enum` | Yes | Default: `ROOM_RENTAL` | `ROOM_RENTAL`, `APARTMENT`, `HOUSE`, `VILLA`, `CONDO`, `MIXED`. |
| `description` | `Text` | No | — | Overview, nearby landmarks, or internal notes. |
| `totalFloors` | `SmallInt` | Yes | `>= 1`, default `1` | Total number of floors in the building. |
| `totalRooms` | `Integer` | Computed | Read-only | Auto-calculated count from the `Rooms` table. Never store as a manual input to avoid data drift. |
| `status` | `Enum` | Yes | Default: `ACTIVE` | `ACTIVE`, `INACTIVE`, `UNDER_CONSTRUCTION`, `MAINTENANCE`. |

---

## 2. Location & Address

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `streetAddress` | `String(255)` | Yes | — | House/building number and street name. |
| `communeOrWard` | `String(100)` | No | — | Sangkat / Ward / Neighborhood. |
| `district` | `String(100)` | Yes | — | Khan / District / City area. |
| `provinceOrCity` | `String(100)` | Yes | — | Province or city name. |
| `postalCode` | `String(20)` | No | — | ZIP or postal code if applicable. |
| `country` | `String(100)` | Yes | ISO 3166-1 / Name | Country name or ISO code. |
| `latitude` | `Decimal(9, 6)` | No | `-90` to `90` | GPS latitude for map pins. |
| `longitude` | `Decimal(9, 6)` | No | `-180` to `180` | GPS longitude for map pins. |
| `googleMapsUrl` | `String(500)` | No | Valid URL | Direct map link for sharing with prospective tenants. |

---

## 3. Owner & Management Contact

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ownerName` | `String(150)` | Yes | — | Legal owner's full name. |
| `ownerPhone` | `String(30)` | Yes | Phone format | Primary contact number for the owner. |
| `ownerEmail` | `String(150)` | No | Valid email | Owner email for monthly reports or notices. |
| `managerName` | `String(150)` | No | — | On-site caretaker or property manager. |
| `managerPhone` | `String(30)` | No | Phone format | Manager's phone / Telegram / WhatsApp number. |
| `emergencyContact` | `String(30)` | No | Phone format | Maintenance or after-hours emergency contact number. |

---

## 4. Default Utility Rates & Standard Fees

Property-level defaults used when generating monthly invoices for rooms. Individual rooms or leases can override these values.

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `currency` | `Char(3)` | Yes | ISO 4217 (`USD`, `KHR`) | Default billing currency for this property. |
| `electricityRatePerKwh` | `Decimal(10, 4)` | Yes | `>= 0` | Price per unit/kWh of electricity. Use `Decimal` (never `Float`) to prevent rounding errors. |
| `waterBillingType` | `Enum` | Yes | `PER_M3` | `PER_M3` (metered), `FLAT_PER_PERSON`, or `FLAT_PER_ROOM`. |
| `waterRate` | `Decimal(10, 4)` | Yes | `>= 0` | Price per m³, per occupant, or flat monthly fee. |
| `trashFee` | `Decimal(10, 2)` | No | `>= 0`, default `0` | Default monthly garbage collection fee. |
| `wifiFee` | `Decimal(10, 2)` | No | `>= 0`, default `0` | Default monthly internet fee (`0` if free). |
| `parkingFeeMotorbike` | `Decimal(10, 2)` | No | `>= 0`, default `0` | Monthly motorbike parking fee per vehicle. |
| `parkingFeeCar` | `Decimal(10, 2)` | No | `>= 0`, default `0` | Monthly car parking fee per vehicle. |
| `securityOrCommonFee` | `Decimal(10, 2)` | No | `>= 0`, default `0` | Maintenance/service fee for shared areas. |

### Billing Formulas & Precedence
* **Override Precedence:** `Lease / Room Override` → `Property Default` → `0`
* **Water Calculation:**
  * `PER_M3`: `(currentMeter - previousMeter) * waterRate`
  * `FLAT_PER_PERSON`: `lease.occupantCount * waterRate`
  * `FLAT_PER_ROOM`: `waterRate`
* **Historical Integrity:** Always snapshot the exact rate applied inside each `InvoiceLineItem`. Updating a property's utility rate must never retroactively alter past invoices.

---

## 5. Billing & Payment Configuration

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `defaultDueDay` | `SmallInt` | Yes | `1` to `28` (recommended) | Day of the month rent is due. If allowing `29–31`, clamp to the last day of shorter months. |
| `gracePeriodDays` | `SmallInt` | No | `>= 0`, default `0` | Days allowed after `dueDate` before late fees trigger. |
| `lateFeeType` | `Enum` | No | Default: `NONE` | `NONE`, `FIXED_AMOUNT`, `PERCENTAGE`. |
| `lateFeeValue` | `Decimal(10, 2)` | No | `>= 0` (`0–100` if `%`) | Amount or percentage charged for overdue balances. |
| `defaultDepositMonths` | `Decimal(4, 2)` | No | `>= 0`, default `1` | Standard deposit requirement (supports half-months like `0.5`, `1.5`, `2`). |
| `paymentInstructions` | `Text / JSON` | No | — | Bank name, account number, account name, or QR image URL shown on invoices. |

### Structured `paymentInstructions` Example
```json
{
  "bankName": "ABA Bank",
  "accountName": "SUNRISE RENTAL HOUSE",
  "accountNumber": "000 123 456",
  "qrImageUrl": "https://cdn.example.com/payments/sr-01-qr.png",
  "note": "Include your room number in the transfer remark."
}
```

### Edge Cases
* **Due Date Clamping:** `Math.min(defaultDueDay, daysInMonth(year, month))` ensures a due day of `31` falls on February 28/29 instead of spilling into March.
* **Late Fee Frequency:** If your system needs both one-time and recurring penalties, add an optional `lateFeeFrequency` field (`ONCE` | `DAILY`).

---

## 6. Amenities, Rules & Policies

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `amenities` | `JSON / Array` | No | Default: `[]` | Building-wide features: `PARKING`, `ELEVATOR`, `CCTV`, `WIFI`, `LAUNDRY_AREA`, `SECURITY_GUARD`, `BACKUP_GENERATOR`, `SWIMMING_POOL`. |
| `curfewTime` | `String(10)` | No | `HH:mm` or `null` | Gate closing time (e.g., `"23:00"`). Leave empty for no curfew. |
| `petsAllowed` | `Boolean` | No | Default: `false` | Whether tenants are allowed to keep pets. |
| `smokingAllowed` | `Boolean` | No | Default: `false` | Whether smoking is allowed on the property. |
| `houseRules` | `Text` | No | — | Standard rules attached to lease agreements (noise, guests, trash disposal). |

---

## 7. Media & Documents

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `coverImageUrl` | `String(500)` | No | Main exterior photo of the property. |
| `galleryImages` | `Array<String>` | No | Additional photos (hallways, parking, common areas). |
| `floorPlanUrls` | `Array<String>` | No | Building layout or floor plan files/images. |
| `legalDocuments` | `Array<Object>` | No | Business license, property deed, fire safety certificate (`{ title, fileUrl, expiryDate }`). |

---

## 8. System / Audit Fields

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `createdBy` | `UUID` | Yes | ID of the user who created the record (auto-set by server). |
| `createdAt` | `DateTime` | Yes | Timestamp when created (auto-set by server). |
| `updatedAt` | `DateTime` | Yes | Timestamp of last modification (auto-set by server). |
| `isArchived` | `Boolean` | No | Default `false`. Soft-delete flag so historical leases and invoices remain intact. |
| `deletedAt` | `DateTime` | No | Timestamp when archived/soft-deleted (`null` if active). |

---

## Create Property Form Blueprint

To keep onboarding fast while supporting full configuration:

1. **Required Section (Always Visible):** `name`, `propertyType`, `totalFloors`, `status`, `streetAddress`, `district`, `provinceOrCity`, `country`, `ownerName`, `ownerPhone`, `currency`, `electricityRatePerKwh`, `waterBillingType`, `waterRate`, `defaultDueDay`.
2. **Optional Sections (Tabs / Collapsible Panels):**
   * *Extra Identification & Location:* `propertyCode`, `description`, `communeOrWard`, `postalCode`, `googleMapsUrl`, `latitude`, `longitude`.
   * *Management Contacts:* `ownerEmail`, `managerName`, `managerPhone`, `emergencyContact`.
   * *Standard Fees & Payment Terms:* `trashFee`, `wifiFee`, `parkingFeeMotorbike`, `parkingFeeCar`, `securityOrCommonFee`, `defaultDepositMonths`, `gracePeriodDays`, `lateFeeType`, `lateFeeValue`, `paymentInstructions`.
   * *Amenities & Rules:* `amenities`, `curfewTime`, `petsAllowed`, `smokingAllowed`, `houseRules`.
   * *Media & Documents:* `coverImageUrl`, `galleryImages`, `floorPlanUrls`, `legalDocuments`.
3. **Excluded from Form:** `id`, `createdBy`, `createdAt`, `updatedAt`, `isArchived`, `deletedAt` (server-managed), `totalRooms` (computed), and related records (`rooms[]`, `inventoryItems[]`, `expenses[]`).