import { useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import type {
  PropertyActionResult,
  PropertyDetail,
} from "@/shared/types/property.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Modal } from "@/frontend/components/ui/Modal";
import { propertiesApi, propertyErrorKey } from "../api/properties.api";

export function DeletePropertyDialog({
  property,
  onClose,
  onDeleted,
}: {
  property: PropertyDetail;
  onClose: () => void;
  onDeleted: (result: PropertyActionResult) => void;
}) {
  const t = useTranslations();
  const { id, name } = property;
  const remove = useMutation({
    mutationFn: () => propertiesApi.remove(id),
    onSuccess: (result) => onDeleted(result),
  });
  const close = () => {
    if (!remove.isPending) onClose();
  };
  return (
    <Modal title={t("propDeleteTitle", { name })} onClose={close}>
      <p className="khmer-safe">{t("propDeleteText")}</p>
      {remove.error && (
        <Alert>{t(propertyErrorKey(remove.error, "propDeleteConflict"))}</Alert>
      )}
      <div className="flex justify-end gap-3">
        <Button disabled={remove.isPending} onClick={close}>
          {t("cancel")}
        </Button>
        <Button
          className="btn-error"
          disabled={remove.isPending || remove.isSuccess}
          onClick={() => remove.mutate()}
        >
          {t("propDelete")}
        </Button>
      </div>
    </Modal>
  );
}
