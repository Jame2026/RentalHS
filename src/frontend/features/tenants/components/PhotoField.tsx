import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  maxPhotoBytes,
  photoTypes,
} from "@/shared/schemas/tenant-registration.schema";
import { ArrowUpTrayIcon } from "@/frontend/lib/icons";
import { TenantPhoto } from "./TenantPhoto";

// The picture of a chosen file, for as long as it is shown.
export function usePreview(file: File | null) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be created and released together
    setPreview(url);
    return () => {
      setPreview(null);
      URL.revokeObjectURL(url);
    };
  }, [file]);
  return preview;
}

export function PhotoField({
  file,
  saved = null,
  onChange,
  onRemove,
}: {
  file: File | null;
  saved?: string | null;
  onChange: (file: File) => void;
  onRemove: () => void;
}) {
  const t = useTranslations();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const preview = usePreview(file);
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="flex items-center gap-5 rounded-t-xl border-b border-base-300 bg-gradient-to-r from-tint-primary to-transparent p-4 sm:px-8 sm:py-5">
      <TenantPhoto src={preview ?? saved} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-4">
          <label
            htmlFor={id}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-field font-medium text-primary-text khmer-safe has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <ArrowUpTrayIcon aria-hidden="true" className="size-5" />
            {t("regPhoto")}
            <input
              ref={input}
              id={id}
              type="file"
              accept={photoTypes.join(",")}
              aria-invalid={invalid}
              aria-describedby={id + "-hint"}
              className="sr-only"
              onChange={(event) => {
                const next = event.target.files?.[0];
                // Lets the same file be chosen again after removing it.
                event.target.value = "";
                if (!next) return;
                const valid =
                  photoTypes.includes(next.type) && next.size <= maxPhotoBytes;
                setInvalid(!valid);
                if (valid) onChange(next);
              }}
            />
          </label>
          {(file || saved) && (
            <button
              type="button"
              className="link min-h-11 text-sm"
              onClick={() => {
                setInvalid(false);
                onRemove();
                input.current?.focus();
              }}
            >
              {t("regPhotoRemove")}
            </button>
          )}
        </div>
        <p
          id={id + "-hint"}
          role={invalid ? "alert" : undefined}
          className={`text-sm khmer-safe ${invalid ? "text-error-text" : "text-secondary-text"}`}
        >
          {t(invalid ? "fieldPhoto" : "regPhotoHint")}
        </p>
      </div>
    </div>
  );
}
