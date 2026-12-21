import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import type {
  PropertyActionResult,
  PropertyDetail,
} from "@/shared/types/property.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Modal } from "@/frontend/components/ui/Modal";
import { propertiesApi, propertyErrorKey } from "../api/properties.api";

// Archives or restores. Rooms with a contract are listed instead, because they
// have to be ended first.
export function ArchiveDialog({
  property,
  onClose,
  onSaved,
}: {
  property: PropertyDetail;
  onClose: () => void;
  onSaved: (result: PropertyActionResult) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { archived, blockers, id, name } = property;
  const save = useMutation({
    mutationFn: () =>
      archived ? propertiesApi.restore(id) : propertiesApi.archive(id),
    onSuccess: (result) => onSaved(result),
  });
  const close = () => {
    if (!save.isPending) onClose();
  };
  if (!archived && blockers.length)
    return (
      <Modal title={t("propArchiveBlocked")} onClose={close}>
        <p className="khmer-safe">{t("propArchiveBlockedText")}</p>
        <ul className="flex max-h-60 flex-wrap gap-2 overflow-y-auto">
          {blockers.map(({ roomId, unit }) => (
            <li key={roomId}>
              <Link
                className="btn btn-sm border-base-300 bg-base-100"
                href={`/${locale}/rooms/${encodeURIComponent(roomId)}`}
              >
                {unit}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <Button onClick={close}>{t("close")}</Button>
        </div>
      </Modal>
    );
  return (
    <Modal
      title={t(archived ? "propRestoreTitle" : "propArchiveTitle", { name })}
      onClose={close}
    >
      <p className="khmer-safe">
        {t(archived ? "propRestoreText" : "propArchiveText")}
      </p>
      {save.error && (
        <Alert>{t(propertyErrorKey(save.error, "propArchiveConflict"))}</Alert>
      )}
      <div className="flex justify-end gap-3">
        <Button disabled={save.isPending} onClick={close}>
          {t("cancel")}
        </Button>
        <Button
          className={archived ? "btn-primary" : "btn-error"}
          disabled={save.isPending || save.isSuccess}
          onClick={() => save.mutate()}
        >
          {t(archived ? "propRestore" : "propArchive")}
        </Button>
      </div>
    </Modal>
  );
}
