import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import type {
  RoomActionResult,
  RoomDetail,
} from "@/shared/types/property.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Modal } from "@/frontend/components/ui/Modal";
import { propertyErrorKey } from "../properties/api/properties.api";
import { roomsApi } from "./api/rooms.api";

export function DeleteRoomDialog({
  room,
  onClose,
  onDeleted,
}: {
  room: RoomDetail;
  onClose: () => void;
  onDeleted: (result: RoomActionResult) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const remove = useMutation({
    mutationFn: () => roomsApi.remove(room.id),
    onSuccess: (result) => onDeleted(result),
  });
  const close = () => {
    if (!remove.isPending) onClose();
  };
  // The contract has to end first.
  if (room.hasContract)
    return (
      <Modal title={t("roomDeleteBlocked")} onClose={close}>
        <p className="khmer-safe">
          {t("roomDeleteBlockedText", { unit: room.unit })}
        </p>
        <div className="flex justify-end gap-3">
          <Button onClick={close}>{t("close")}</Button>
          {room.contractId && (
            <Link
              className="btn btn-primary"
              href={`/${locale}/contracts/${encodeURIComponent(room.contractId)}`}
            >
              {t("conDetails")}
            </Link>
          )}
        </div>
      </Modal>
    );
  return (
    <Modal title={t("roomDeleteTitle", { unit: room.unit })} onClose={close}>
      <p className="khmer-safe">{t("roomDeleteText")}</p>
      {remove.error && (
        <Alert>{t(propertyErrorKey(remove.error, "roomDeleteConflict"))}</Alert>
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
