import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { Button } from "@/frontend/components/ui/Button";
import { Modal } from "@/frontend/components/ui/Modal";
import { Alert } from "@/frontend/components/ui/Alert";
import { propertyErrorKey } from "../api/properties.api";
import { settingsFields } from "@/shared/schemas/property-settings";
const issue = z.object({
  row: z.number(),
  cell: z.string(),
  key: z.string(),
  message: z.string(),
});
export function SettingsWorkbook({
  canCreate,
  onSaved,
}: {
  canCreate: boolean;
  onSaved: (message: string, sample: boolean) => void;
}) {
  const t = useTranslations();
  const fieldLabels = new Map(
    settingsFields.map((f) => [f.key, t(f.labelKey)]),
  );
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const save = useMutation({
    mutationFn: async (file: File) => {
      const data = new FormData();
      data.set("file", file);
      const res = await fetch("/api/properties/import", {
        method: "POST",
        body: data,
      });
      if (res.status === 422)
        return z.object({ errors: z.array(issue) }).parse(await res.json());
      if (!res.ok) throw new Error("HTTP " + res.status);
      const result = z.object({ sample: z.boolean() }).parse(await res.json());
      setFile(undefined);
      onSaved("propSaved", result.sample);
    },
  });
  function close() {
    if (!save.isPending) {
      save.reset();
      setFile(undefined);
    }
  }
  return (
    <>
      <a
        className="btn border-base-300 bg-base-100"
        download
        href="/api/properties/template"
      >
        {t("excelTemplate")}
      </a>
      {canCreate && (
        <>
          <input
            hidden
            type="file"
            accept=".xlsx"
            ref={ref}
            onChange={(e) => {
              setFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button onClick={() => ref.current?.click()}>
            {t("excelImport")}
          </Button>
          {file && (
            <Modal title={t("excelImport")} onClose={close}>
              <strong className="break-all">{file.name}</strong>
              <p>{t("propImportConfirm")}</p>
              {save.data && (
                <Alert>
                  <ul>
                    {save.data.errors.map((e, i) => (
                      <li key={i}>
                        Mapping {e.row} · {e.cell} ·{" "}
                        {fieldLabels.get(e.key) ?? e.key} —{" "}
                        {e.message === "Required"
                          ? t("fieldRequired")
                          : e.message.startsWith("Format as text")
                            ? t("excelPhone")
                            : e.message.includes("mapping")
                              ? t("excelInvalid")
                              : t("fieldInvalid")}
                      </li>
                    ))}
                  </ul>
                </Alert>
              )}
              {save.error && (
                <Alert>
                  {t(
                    save.error.message === "HTTP 400"
                      ? "excelInvalid"
                      : propertyErrorKey(save.error, "propConflict"),
                  )}
                </Alert>
              )}
              <div className="flex justify-end gap-2">
                <Button onClick={close} disabled={save.isPending}>
                  {t("cancel")}
                </Button>
                <Button
                  className="btn-primary"
                  disabled={save.isPending || !!save.data}
                  onClick={() => save.mutate(file)}
                >
                  {t("excelImport")}
                </Button>
              </div>
            </Modal>
          )}
        </>
      )}
    </>
  );
}
