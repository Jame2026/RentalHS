"use client";
import { useEffect, useRef, useId, type ReactNode } from "react";

export type ModalProps = {
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
};
export function Modal({
  title,
  children,
  onClose,
  className = "",
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className="modal"
      aria-labelledby={id}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className={"modal-box grid gap-5 " + className}>
        <h2 className="text-xl" id={id}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
