import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/frontend/components/ui/ConfirmDialog";
import { Alert } from "@/frontend/components/ui/Alert";
import { useUpdateTenant } from "../hooks/useUpdateTenant";
import type { TenantAssignment } from "../types/tenant.types";
export function TenantDeleteDialog({
  row,
  onCancel,
  onDone,
}: {
  row: TenantAssignment;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations();
  const update = useUpdateTenant(row);
  return (
    <ConfirmDialog
      title={t("remove")}
      confirm={t("remove")}
      busy={update.isPending}
      onClose={() => {
        if (!update.isPending) onCancel();
      }}
      onConfirm={() => update.mutate("", { onSuccess: onDone })}
    >
      <p>{t("confirm", { tenant: row.tenant, unit: row.unit })}</p>
      {update.isError && <Alert>{t("failed")}</Alert>}
    </ConfirmDialog>
  );
}
