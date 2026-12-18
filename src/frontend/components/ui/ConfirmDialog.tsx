import { useTranslations } from "next-intl";
import { Modal, type ModalProps } from "./Modal";
import { Button } from "./Button";
export function ConfirmDialog({
  confirm,
  onConfirm,
  busy,
  ...props
}: ModalProps & { confirm: string; onConfirm: () => void; busy: boolean }) {
  const t = useTranslations();
  return (
    <Modal {...props}>
      {props.children}
      <div className="flex gap-2 justify-end">
        <Button disabled={busy} onClick={props.onClose}>
          {t("cancel")}
        </Button>
        <Button disabled={busy} className="btn-error" onClick={onConfirm}>
          {confirm}
        </Button>
      </div>
    </Modal>
  );
}
