import { useState } from "react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/frontend/components/ui/Drawer";
import { Button } from "@/frontend/components/ui/Button";
import { TenantCard } from "./TenantCard";
import { TenantForm } from "./TenantForm";
import { TenantDeleteDialog } from "./TenantDeleteDialog";
import { useTenant } from "../hooks/useTenant";
export function TenantDetails({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const row = useTenant(id);
  const t = useTranslations();
  const [mode, setMode] = useState("view");
  if (!row) return null;
  if (mode === "remove")
    return (
      <TenantDeleteDialog
        row={row}
        onCancel={() => setMode("view")}
        onDone={onClose}
      />
    );
  return (
    <Drawer title={row.unit} onClose={onClose}>
      <TenantCard row={row} />
      {mode === "edit" ? (
        <TenantForm row={row} onClose={onClose} />
      ) : (
        <>
          <Button className="btn-primary" onClick={() => setMode("edit")}>
            {t(row.tenant ? "edit" : "assign")}
          </Button>
          {row.tenant && (
            <Button
              className="btn-outline btn-error"
              onClick={() => setMode("remove")}
            >
              {t("remove")}
            </Button>
          )}
        </>
      )}
      <Button onClick={onClose}>{t("close")}</Button>
    </Drawer>
  );
}
