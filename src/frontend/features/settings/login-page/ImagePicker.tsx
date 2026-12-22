"use client";
import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  loginImageTypes,
  maxLoginImageBytes,
} from "@/shared/schemas/login-page.schema";
import { PhotoIcon } from "@/frontend/lib/icons";

/**
 * Drop area and file button. Hands back browser-only blob: addresses, which
 * the preview can show at once; saving uploads them.
 */
export function ImagePicker({
  label,
  multiple = false,
  onPick,
  children,
}: {
  label: string;
  multiple?: boolean;
  onPick: (images: string[]) => void;
  children?: ReactNode;
}) {
  const t = useTranslations();
  const id = useId();
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState(false);
  function pick(list: FileList | null) {
    const files = [...(list ?? [])].slice(0, multiple ? undefined : 1);
    const usable = files.filter(
      (file) =>
        loginImageTypes.includes(file.type) && file.size <= maxLoginImageBytes,
    );
    setRefused(usable.length < files.length);
    if (usable.length) onPick(usable.map((file) => URL.createObjectURL(file)));
  }
  return (
    <div className="grid content-start gap-1">
      <label
        htmlFor={id}
        className={`relative grid min-h-24 cursor-pointer place-items-center overflow-hidden rounded-lg border-2 border-dashed p-2 text-center text-sm font-normal transition-colors focus-within:outline-2 focus-within:outline-primary hover:border-primary ${over ? "border-primary bg-tint-primary" : "border-base-300"}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          pick(event.dataTransfer.files);
        }}
      >
        {children}
        <span className="flex items-center gap-2 khmer-safe">
          <PhotoIcon aria-hidden="true" className="size-5 shrink-0" />
          {label}
        </span>
        <input
          id={id}
          type="file"
          multiple={multiple}
          accept={loginImageTypes.join(",")}
          className="sr-only"
          onChange={(event) => {
            pick(event.target.files);
            // Lets the same file be chosen again.
            event.target.value = "";
          }}
        />
      </label>
      {refused && (
        <p role="alert" className="text-sm text-error-text khmer-safe">
          {t("lpImageRefused")}
        </p>
      )}
    </div>
  );
}
