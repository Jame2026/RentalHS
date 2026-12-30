"use client";
import { useChoices } from "./FieldOptions";
import { InventoryImage } from "./InventoryImage";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { currencies } from "@/shared/constants/currencies";
import {
  assetCategories,
  assetConditions,
  assetLocationTypes,
  assetTrackingModes,
  assetTrackingStatuses,
  assetCategoryLabel,
  type AssetCondition,
  type AssetLocationType,
  type AssetTrackingMode,
  type AssetTrackingStatus,
} from "@/shared/schemas/asset.schema";
import type { Currency } from "@/shared/types/currency.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { createAssetRecord } from "../api/asset.api";

export type AssetRoomOption = {
  id: string;
  unit: string;
  propertyId: string;
};

function addMonthsIso(dateStr: string, months: number) {
  if (!dateStr || !Number.isFinite(months) || months <= 0) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const date = new Date(Date.UTC(y, m - 1 + months, d));
  return date.toISOString().slice(0, 10);
}

export function AssetFormModal({
  properties,
  rooms,
  hidden = [],
  layout = "modal",
  onClose,
  onSaved,
}: {
  properties: { id: string; name: string; currency: Currency }[];
  rooms: AssetRoomOption[];
  hidden?: string[];
  layout?: "page" | "modal";
  onClose: () => void;
  onSaved: (noticeKey: string) => void;
}) {
  const t = useTranslations();
  const defaultProperty = properties[0];

  const [propertyId, setPropertyId] = useState(defaultProperty?.id ?? "");
  const [name, setName] = useState("");
  const [selection, setCategory] = useState("");
  const { data: lists, isLoading } = useChoices(propertyId);
  const categories = lists?.assetCategories ?? assetCategories;
  const category =
    categories.find((value) => value === selection) ?? categories[0];
  const modes = lists?.trackingModes ?? assetTrackingModes;
  const conditions = lists?.conditions ?? assetConditions;
  const statuses = lists?.trackingStatuses ?? assetTrackingStatuses;
  const [selectedMode, setTrackingMode] = useState<AssetTrackingMode>();
  const trackingMode = modes.find((v) => v === selectedMode) ?? modes[0];
  const [locationType, setLocationType] = useState<AssetLocationType>("ROOM");
  const [roomId, setRoomId] = useState(
    () => rooms.find((r) => r.propertyId === defaultProperty?.id)?.id ?? "",
  );
  const [locationDetail, setLocationDetail] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [selectedCondition, setCondition] = useState<AssetCondition>();
  const condition =
    conditions.find((v) => v === selectedCondition) ?? conditions[0];
  const [conditionNotes, setConditionNotes] = useState("");
  const [accessories, setAccessories] = useState("");
  const [selectedStatus, setTrackingStatus] = useState<AssetTrackingStatus>();
  const trackingStatus =
    condition === "LOST"
      ? "DISPOSED"
      : (statuses.find((v) => v === selectedStatus) ?? statuses[0]);
  const [currency, setCurrency] = useState<Currency>(
    defaultProperty?.currency ?? "USD",
  );
  const [image, setImage] = useState("");
  const [assetTag, setAssetTag] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [warrantyMonths, setWarrantyMonths] = useState("");
  const [warrantyExpiryDate, setWarrantyExpiryDate] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [replacementCost, setReplacementCost] = useState("");
  const [usefulLifeMonths, setUsefulLifeMonths] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [vendorContact, setVendorContact] = useState("");
  const [serviceIntervalDays, setServiceIntervalDays] = useState("");
  const [nextServiceDate, setNextServiceDate] = useState("");
  const [lastServiceDate, setLastServiceDate] = useState("");
  const [isTenantOwned, setIsTenantOwned] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const propertyRooms = rooms.filter((r) => r.propertyId === propertyId);

  function handlePropertyChange(nextId: string) {
    setPropertyId(nextId);
    setCategory("");
    setTrackingMode(undefined);
    setCondition(undefined);
    setTrackingStatus(undefined);
    const found = properties.find((p) => p.id === nextId);
    if (found) setCurrency(found.currency);
    const firstRoom = rooms.find((r) => r.propertyId === nextId);
    setRoomId(firstRoom?.id ?? "");
  }

  function handleTrackingModeChange(next: AssetTrackingMode) {
    setTrackingMode(next);
    if (next === "INDIVIDUAL") setQuantity("1");
  }

  function handlePurchaseDateChange(nextDate: string) {
    setPurchaseDate(nextDate);
    if (nextDate && warrantyMonths) {
      setWarrantyExpiryDate(addMonthsIso(nextDate, Number(warrantyMonths)));
    }
  }

  function handleWarrantyMonthsChange(nextMonths: string) {
    setWarrantyMonths(nextMonths);
    if (purchaseDate && nextMonths) {
      setWarrantyExpiryDate(addMonthsIso(purchaseDate, Number(nextMonths)));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const combinedNotes = [
        conditionNotes.trim()
          ? `${t("assetFieldConditionNotes")}: ${conditionNotes.trim()}`
          : "",
        accessories.trim()
          ? `${t("assetFieldAccessories")}: ${accessories.trim()}`
          : "",
        vendorContact.trim()
          ? `${t("assetFieldVendorContact")}: ${vendorContact.trim()}`
          : "",
        notes.trim(),
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1000);

      await createAssetRecord({
        propertyId,
        roomId: locationType === "ROOM" ? roomId || null : null,
        assetTag: assetTag.trim() || null,
        serialNumber: serialNumber.trim() || null,
        name: name.trim(),
        category,
        trackingMode,
        brand: brand.trim() || null,
        model: model.trim() || null,
        locationType,
        locationDetail:
          locationType === "ROOM" ? null : locationDetail.trim() || null,
        quantity: trackingMode === "INDIVIDUAL" ? 1 : Number(quantity || 1),
        condition,
        trackingStatus,
        currency,
        purchaseDate: purchaseDate || null,
        purchasePrice: purchasePrice.trim() || null,
        replacementCost: replacementCost.trim() || null,
        usefulLifeMonths: usefulLifeMonths ? Number(usefulLifeMonths) : null,
        warrantyExpiryDate: warrantyExpiryDate || null,
        supplierName: supplierName.trim() || null,
        serviceIntervalDays: serviceIntervalDays
          ? Number(serviceIntervalDays)
          : null,
        nextServiceDate: nextServiceDate || null,
        lastServiceDate: lastServiceDate || null,
        isTenantOwned,
        notes: combinedNotes || null,
        photoUrls: image ? [image] : [],
      });
      onSaved("assetSaved");
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "CONFLICT") setError(t("assetConflict"));
      else if (code === "INVALID_INPUT") setError(t("assetInvalid"));
      else if (code === "FORBIDDEN" || code === "NOT_FOUND")
        setError(t("invDenied"));
      else setError(t("invErrorFailed"));
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <form onSubmit={submit} className="grid gap-4">
      {(["locations", "suppliers", "brands"] as const).map((k) => (
        <datalist key={k} id={"asset-" + k}>
          {lists?.[k]?.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </datalist>
      ))}
      {error && <Alert>{error}</Alert>}
      {!hidden.includes("image") && (
        <>
          {" "}
          <InventoryImage value={image} onChange={setImage} />
        </>
      )}

      {properties.length > 1 && (
        <FormField label={t("invFieldProperty")}>
          {(props) => (
            <Select
              {...props}
              className="w-full"
              value={propertyId}
              required
              onChange={(e) => handlePropertyChange(e.target.value)}
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      )}

      <FormField label={t("assetFieldName")}>
        {(props) => (
          <Input
            {...props}
            value={name}
            maxLength={150}
            required
            placeholder={t("assetNamePlaceholder")}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("invFieldCategory")}>
          {(props) => (
            <Select
              {...props}
              className="w-full"
              value={category}
              disabled={isLoading}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((key) => (
                <option key={key} value={key}>
                  {assetCategoryLabel(key, t)}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <FormField label={t("assetFieldTrackingMode")}>
          {(props) => (
            <Select
              {...props}
              className="w-full"
              disabled={isLoading}
              value={trackingMode}
              onChange={(e) =>
                handleTrackingModeChange(e.target.value as AssetTrackingMode)
              }
            >
              {modes.map((key) => (
                <option key={key} value={key}>
                  {t("assetMode_" + key)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("assetFieldLocationType")}>
          {(props) => (
            <Select
              {...props}
              className="w-full"
              value={locationType}
              onChange={(e) =>
                setLocationType(e.target.value as AssetLocationType)
              }
            >
              {assetLocationTypes.map((key) => (
                <option key={key} value={key}>
                  {t("assetLocation_" + key)}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        {locationType === "ROOM" ? (
          <FormField label={t("invFieldRoom")}>
            {(props) =>
              propertyRooms.length ? (
                <Select
                  {...props}
                  className="w-full"
                  value={roomId}
                  required
                  onChange={(e) => setRoomId(e.target.value)}
                >
                  {propertyRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.unit}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  {...props}
                  disabled
                  value={t("invNoRooms")}
                  className="w-full"
                />
              )
            }
          </FormField>
        ) : (
          <FormField label={t("assetFieldLocationDetail")}>
            {(props) => (
              <Input
                {...props}
                list={
                  locationType === "STORAGE" ? "asset-locations" : undefined
                }
                value={locationDetail}
                maxLength={150}
                required
                placeholder={t("assetLocationDetailPlaceholder")}
                onChange={(e) => setLocationDetail(e.target.value)}
              />
            )}
          </FormField>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={t("invFieldQuantity")}>
          {(props) => (
            <Input
              {...props}
              type="number"
              min={trackingMode === "INDIVIDUAL" ? 1 : 0}
              max={trackingMode === "INDIVIDUAL" ? 1 : 100000}
              disabled={trackingMode === "INDIVIDUAL"}
              value={trackingMode === "INDIVIDUAL" ? "1" : quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          )}
        </FormField>

        <FormField label={t("assetFieldCondition")}>
          {(props) => (
            <Select
              {...props}
              className="w-full"
              disabled={isLoading}
              value={condition}
              onChange={(e) => setCondition(e.target.value as AssetCondition)}
            >
              {conditions.map((key) => (
                <option key={key} value={key}>
                  {t("assetCondition_" + key)}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <FormField label={t("assetFieldStatus")}>
          {(props) => (
            <Select
              {...props}
              className="w-full"
              disabled={condition === "LOST" || isLoading}
              value={trackingStatus}
              onChange={(e) =>
                setTrackingStatus(e.target.value as AssetTrackingStatus)
              }
            >
              {(condition === "LOST" ? ["DISPOSED"] : statuses).map((key) => (
                <option key={key} value={key}>
                  {t("assetStatus_" + key)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {!hidden.includes("conditionNotes") && (
          <>
            {" "}
            <FormField label={t("assetFieldConditionNotes")}>
              {(props) => (
                <Input
                  {...props}
                  value={conditionNotes}
                  maxLength={250}
                  placeholder={t("assetConditionNotesPlaceholder")}
                  onChange={(e) => setConditionNotes(e.target.value)}
                />
              )}
            </FormField>
          </>
        )}

        {!hidden.includes("accessories") && (
          <>
            {" "}
            <FormField label={t("assetFieldAccessories")}>
              {(props) => (
                <Input
                  {...props}
                  value={accessories}
                  maxLength={250}
                  placeholder={t("assetAccessoriesPlaceholder")}
                  onChange={(e) => setAccessories(e.target.value)}
                />
              )}
            </FormField>
          </>
        )}
      </div>

      <details className="rounded-lg border border-base-300 p-4">
        <summary className="cursor-pointer font-semibold khmer-safe">
          {t("assetDetailsOptional")}
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {!hidden.includes("assetTag") && (
            <>
              {" "}
              <FormField label={t("assetFieldTag")}>
                {(props) => (
                  <Input
                    {...props}
                    value={assetTag}
                    maxLength={50}
                    onChange={(e) => setAssetTag(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("serialNumber") && (
            <>
              {" "}
              <FormField label={t("assetFieldSerial")}>
                {(props) => (
                  <Input
                    {...props}
                    value={serialNumber}
                    maxLength={100}
                    onChange={(e) => setSerialNumber(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("brand") && (
            <>
              {" "}
              <FormField label={t("assetFieldBrand")}>
                {(props) => (
                  <Input
                    {...props}
                    list="asset-brands"
                    value={brand}
                    maxLength={80}
                    onChange={(e) => setBrand(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("model") && (
            <>
              {" "}
              <FormField label={t("assetFieldModel")}>
                {(props) => (
                  <Input
                    {...props}
                    value={model}
                    maxLength={80}
                    onChange={(e) => setModel(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          <FormField label={t("invFieldCurrency")}>
            {(props) => (
              <Select
                {...props}
                className="w-full"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
              >
                {currencies.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          {!hidden.includes("purchasePrice") && (
            <>
              {" "}
              <FormField label={t("assetFieldPurchasePrice")}>
                {(props) => (
                  <Input
                    {...props}
                    inputMode="decimal"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("replacementCost") && (
            <>
              {" "}
              <FormField label={t("assetFieldReplacementCost")}>
                {(props) => (
                  <Input
                    {...props}
                    inputMode="decimal"
                    value={replacementCost}
                    onChange={(e) => setReplacementCost(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("usefulLife") && (
            <>
              {" "}
              <FormField label={t("assetFieldUsefulLife")}>
                {(props) => (
                  <Input
                    {...props}
                    type="number"
                    min={1}
                    max={1200}
                    value={usefulLifeMonths}
                    onChange={(e) => setUsefulLifeMonths(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("purchaseDate") && (
            <>
              {" "}
              <FormField label={t("assetFieldPurchaseDate")}>
                {(props) => (
                  <DateSelect
                    id={props.id}
                    value={purchaseDate}
                    onChange={handlePurchaseDateChange}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("warranty") && (
            <>
              {" "}
              <FormField label={t("assetFieldWarrantyMonths")}>
                {(props) => (
                  <Input
                    {...props}
                    type="number"
                    min={1}
                    max={240}
                    placeholder="12"
                    value={warrantyMonths}
                    onChange={(e) => handleWarrantyMonthsChange(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label={t("assetFieldWarranty")}>
                {(props) => (
                  <DateSelect
                    id={props.id}
                    value={warrantyExpiryDate}
                    onChange={setWarrantyExpiryDate}
                    maxYear={new Date().getFullYear() + 15}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("serviceInterval") && (
            <>
              {" "}
              <FormField label={t("assetFieldServiceInterval")}>
                {(props) => (
                  <Input
                    {...props}
                    type="number"
                    min={1}
                    max={3650}
                    value={serviceIntervalDays}
                    onChange={(e) => setServiceIntervalDays(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("nextService") && (
            <>
              {" "}
              <FormField label={t("invServiceDue")}>
                {(props) => (
                  <DateSelect
                    id={props.id}
                    value={nextServiceDate}
                    onChange={setNextServiceDate}
                    maxYear={new Date().getFullYear() + 10}
                  />
                )}
              </FormField>
            </>
          )}
          {!hidden.includes("lastService") && (
            <>
              {" "}
              <FormField label={t("assetFieldLastService")}>
                {(props) => (
                  <DateSelect
                    id={props.id}
                    value={lastServiceDate}
                    onChange={setLastServiceDate}
                    maxYear={new Date().getFullYear()}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("supplier") && (
            <>
              {" "}
              <FormField label={t("invFieldSupplier")}>
                {(props) => (
                  <Input
                    {...props}
                    list="asset-suppliers"
                    value={supplierName}
                    maxLength={120}
                    onChange={(e) => setSupplierName(e.target.value)}
                  />
                )}
              </FormField>
            </>
          )}

          {!hidden.includes("contact") && (
            <>
              {" "}
              <div className="sm:col-span-2">
                <FormField label={t("assetFieldVendorContact")}>
                  {(props) => (
                    <Input
                      {...props}
                      value={vendorContact}
                      maxLength={160}
                      placeholder={t("assetVendorContactPlaceholder")}
                      onChange={(e) => setVendorContact(e.target.value)}
                    />
                  )}
                </FormField>
              </div>
            </>
          )}

          {!hidden.includes("tenantOwned") && (
            <>
              {" "}
              <label className="flex items-center gap-3 sm:col-span-2 khmer-safe">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={isTenantOwned}
                  onChange={(e) => setIsTenantOwned(e.target.checked)}
                />
                {t("assetFieldTenantOwned")}
              </label>
            </>
          )}

          {!hidden.includes("notes") && (
            <>
              {" "}
              <div className="sm:col-span-2">
                <FormField label={t("invFieldNotes")}>
                  {(props) => (
                    <textarea
                      {...props}
                      className="textarea textarea-bordered w-full"
                      rows={2}
                      maxLength={1000}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  )}
                </FormField>
              </div>
            </>
          )}
        </div>
      </details>

      <div className="flex justify-end gap-2 pt-2">
        <Button className="btn-ghost" onClick={onClose} disabled={busy}>
          {t("invCancel")}
        </Button>
        <Button
          type="submit"
          className="btn-primary"
          disabled={busy || isLoading}
        >
          {t(busy ? "invSaving" : "invSave")}
        </Button>
      </div>
    </form>
  );
  return layout === "page" ? (
    <div className="panel p-5">{form}</div>
  ) : (
    <Modal title={t("assetAdd")} onClose={onClose} className="max-w-2xl">
      {form}
    </Modal>
  );
}
