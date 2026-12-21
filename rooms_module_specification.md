# Rooms Module — Complete Production Specification

The **Rooms** module represents individual rentable units belonging to a specific **Property**. It is the operational core of a rental house management system, connecting properties to leases, tenants, monthly invoices, utility meters, inventory items, and maintenance tickets.

---

## Hierarchy & Relationships

```
Property (1) ──< Rooms (Many)
Room (1) ──< Lease Agreements (Many; max 1 ACTIVE at a time)
Room (1) ──< Invoices & Payments (Many)
Room (1) ──< Meter Reading Logs (Many)
Room (1) ──< Inventory Items (Many)
Room (1) ──< Maintenance Tickets (Many)
```

| Related Entity | Relationship | Purpose |
| :--- | :--- | :--- |
| `property` | `Many-to-1` | Parent building providing address, default utility rates, and rules. |
| `leases[]` | `1-to-Many` | Historical and current tenant contracts (enforce at most one `ACTIVE` lease per room). |
| `invoices[]` | `1-to-Many` | Monthly rent, utility charges, and payment status tracking. |
| `meterReadings[]` | `1-to-Many` | Chronological log of electricity and water readings with optional photos. |
| `inventoryItems[]` | `1-to-Many` | Physical furniture, appliances, and keys assigned to the room for check-in/check-out inspection. |
| `maintenanceTickets[]` | `1-to-Many` | Repair requests, technician notes, and room-level maintenance costs. |

---

## 1. Basic Identification & Hierarchy

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | Yes | Auto-generated | Unique primary identifier for the room. |
| `propertyId` | `UUID` (FK) | Yes | Must exist in `Properties` | Links the room to its parent property. |
| `roomNumber` | `String(32)` | Yes | Unique per `propertyId` | Display number or code (e.g., `101`, `202`, `A1`). |
| `floor` | `SmallInt` | Yes | `0 <= floor <= property.totalFloors` | Floor level (`0` = Ground Floor). |
| `roomType` | `Enum` | Yes | Default: `STANDARD` | `STANDARD`, `AC_ROOM`, `STUDIO`, `FAMILY`, `VIP`, `SHOPHOUSE`. |
| `description` | `Text` | No | — | Internal notes or listing highlights (e.g., *"Corner room, morning sunlight, quiet side"*). |

---

## 2. Physical Specifications

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `areaSqm` | `Decimal(6, 2)` | No | `> 0` | Floor area in square meters ($m^2$). |
| `maxOccupants` | `SmallInt` | Yes | `>= 1`, default `2` | Maximum allowed occupants (also used for `FLAT_PER_PERSON` water billing). |
| `bedCount` | `SmallInt` | No | `>= 0`, default `1` | Number of beds included/supported. |
| `bathroomCount` | `SmallInt` | No | `>= 0`, default `1` | Number of private bathrooms inside the room. |
| `hasBalcony` | `Boolean` | No | Default: `false` | Whether the room includes a private balcony. |
| `hasKitchen` | `Boolean` | No | Default: `false` | Whether the room includes a kitchen or cooking area. |
| `furnishingStatus` | `Enum` | No | Default: `UNFURNISHED` | `UNFURNISHED`, `SEMI_FURNISHED`, `FULLY_FURNISHED`. |

---

## 3. Pricing & Utility Overrides

Rooms inherit default currency and utility rates from their parent `Property`. Setting an override field on the room replaces the property default for this specific unit only.

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `currency` | `Char(3)` | Yes | Default: `property.currency` | ISO 4217 code (e.g., `USD`, `KHR`). |
| `monthlyRent` | `Decimal(10, 2)` | Yes | `>= 0` | Base monthly rent rate. |
| `defaultDeposit` | `Decimal(10, 2)` | Yes | `>= 0` | Standard deposit (typically pre-filled as `monthlyRent * property.defaultDepositMonths`). |
| `electricityRateOverride` | `Decimal(10, 4)` | No | `null` or `>= 0` | Overrides `property.electricityRatePerKwh` if set. |
| `waterRateOverride` | `Decimal(10, 4)` | No | `null` or `>= 0` | Overrides `property.waterRate` if set. |
| `trashFeeOverride` | `Decimal(10, 2)` | No | `null` or `>= 0` | Overrides `property.trashFee` if set. |
| `wifiFeeOverride` | `Decimal(10, 2)` | No | `null` or `>= 0` | Overrides `property.wifiFee` if set. |

### Billing Precedence Rule
When generating monthly invoices, resolve each utility/fee in this order:
1. **Lease Override** *(if agreed in a specific tenant contract)*
2. **Room Override** *(if non-null on the room)*
3. **Property Default** *(from the parent property)*
4. **`0`** *(fallback if none are configured)*

---

## 4. Utility Meters

| Field | Type | Required | Validation / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `electricMeterNumber` | `String(50)` | No | Unique per `propertyId` if set | Physical electric meter serial/ID number. |
| `lastElectricReading` | `Decimal(10, 2)` | No | `>= 0`, default `0` | Latest recorded electricity reading (kWh). |
| `waterMeterNumber` | `String(50)` | No | Unique per `propertyId` if set | Physical water meter serial/ID number. |
| `lastWaterReading` | `Decimal(10, 2)` | No | `>= 0`, default `0` | Latest recorded water reading ($m^3$). |
| `lastMeterReadingDate` | `Date` | No | — | Date the latest meter readings were captured. |

### Production Edge Cases for Meters
* **Snapshot on Invoices:** Always copy `previousReading`, `currentReading`, `usage`, and `rateUsed` into the `InvoiceLineItem` table. Updating `lastElectricReading` must never modify historical invoices.
* **Meter Replacement / Rollover:** Never blindly block a reading that is lower than the previous reading without supporting a meter-reset/replacement flag in your `MeterReading` log.

---

## 5. Status & Lifecycle Management

| Status | Meaning | Allowed Next Transitions |
| :--- | :--- | :--- |
| `AVAILABLE` | Vacant, clean, and ready for new tenants. | `RESERVED`, `OCCUPIED`, `MAINTENANCE` |
| `RESERVED` | Booking deposit paid; awaiting move-in date. | `OCCUPIED` (move-in), `AVAILABLE` (cancelled) |
| `OCCUPIED` | Active lease exists and tenant is residing in the unit. | `MAINTENANCE` (post check-out), `AVAILABLE` |
| `MAINTENANCE` | Under repair, renovation, or deep cleaning; blocked from new leases. | `AVAILABLE` |

> **Data Integrity Rule:** A room's `status` should automatically update to `OCCUPIED` when a lease becomes `ACTIVE`, and transition to `AVAILABLE` (or `MAINTENANCE`) when the lease is terminated or checked out.

---

## 6. Media & System Audit Fields

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `coverImageUrl` | `String(500)` | No | Primary room photo for listings and cards. |
| `galleryImages` | `Array<String>` | No | Additional photos (interior, bathroom, balcony). |
| `createdBy` | `UUID` | Yes | Server-assigned user ID who created the room. |
| `createdAt` | `DateTime` | Yes | Server-assigned creation timestamp. |
| `updatedAt` | `DateTime` | Yes | Server-assigned last-modified timestamp. |
| `isArchived` | `Boolean` | No | Default `false`. Soft-delete flag to preserve lease and invoice history. |
| `deletedAt` | `DateTime` | No | Timestamp when archived (`null` if active). |

---

## 7. Create Room Form Blueprint

1. **Required Fields (Always Visible):**
   * `propertyId` (pre-selected if created from inside a Property page)
   * `roomNumber`, `floor`, `roomType`, `maxOccupants`
   * `monthlyRent`, `defaultDeposit` *(auto-suggest from `property.defaultDepositMonths`)*
   * `status` *(default: `AVAILABLE`)*
2. **Optional / Collapsible Sections:**
   * *Physical Details:* `areaSqm`, `bedCount`, `bathroomCount`, `hasBalcony`, `hasKitchen`, `furnishingStatus`, `description`.
   * *Utility Meters:* `electricMeterNumber`, `lastElectricReading`, `waterMeterNumber`, `lastWaterReading`, `lastMeterReadingDate`.
   * *Rate Overrides:* `electricityRateOverride`, `waterRateOverride`, `trashFeeOverride`, `wifiFeeOverride` *(show property defaults as placeholder text)*.
   * *Media:* `coverImageUrl`, `galleryImages`.
3. **Excluded from Form:**
   * `id`, `createdBy`, `createdAt`, `updatedAt`, `isArchived`, `deletedAt` (server-managed).
   * Computed counts such as `property.totalRooms`.