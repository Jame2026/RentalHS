"use client";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { XMarkIcon } from "../../lib/icons";
import { Sidebar } from "./Sidebar";

// A modal dialog keeps focus inside the drawer and closes on Escape.
export function MobileDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={t("mainNavigation")}
      className="m-0 h-full max-h-none w-72 max-w-[85vw] bg-transparent p-0 backdrop:bg-black/40 lg:hidden"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative h-full">
        <Sidebar onNavigate={onClose} />
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square absolute right-2 top-3.5 text-sidebar-text hover:bg-sidebar-hover"
          aria-label={t("closeMenu")}
          onClick={onClose}
        >
          <XMarkIcon aria-hidden="true" className="size-5" />
        </button>
      </div>
    </dialog>
  );
}
