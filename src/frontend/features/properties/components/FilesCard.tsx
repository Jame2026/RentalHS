import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import { maxDocumentBytes } from "@/shared/schemas/contract.schema";
import {
  fileTypes,
  propertyFileKinds,
  type PropertyFileKind,
} from "@/shared/schemas/property.schema";
import type {
  PropertyDetail,
  PropertyFileView,
} from "@/shared/types/property.types";
import { formatLedgerDate } from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FileUpload } from "@/frontend/components/ui/FileUpload";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { DocumentTextIcon, XMarkIcon } from "@/frontend/lib/icons";
import { ContractCard } from "../../contracts/components/ContractCard";
import { propertiesApi, propertyErrorKey } from "../api/properties.api";

// Photos, floor plans, legal papers and the payment QR code.
export function FilesCard({
  property,
  onSaved,
}: {
  property: PropertyDetail;
  onSaved: (message: string) => void;
}) {
  const t = useTranslations();
  const { can, files } = property;
  const kinds = propertyFileKinds.filter(
    (kind) => kind !== "payment_qr" || can.billing,
  );
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<PropertyFileKind>("cover");
  const [title, setTitle] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [problem, setProblem] = useState<"file" | "title" | null>(null);
  const [removing, setRemoving] = useState<PropertyFileView | null>(null);
  const upload = useMutation({
    mutationFn: (file: File) =>
      propertiesApi.upload(property.id, {
        kind,
        title: title.trim(),
        expiresOn: kind === "legal" ? expiresOn : "",
        file,
      }),
    onSuccess: () => {
      if (input.current) input.current.value = "";
      setTitle("");
      setExpiresOn("");
      onSaved("propFileSaved");
    },
  });
  const remove = useMutation({
    mutationFn: (file: PropertyFileView) =>
      propertiesApi.removeFile(property.id, file.id),
    onSuccess: () => {
      setRemoving(null);
      onSaved("propFileRemoved");
    },
  });
  function submit() {
    const file = input.current?.files?.[0];
    if (kind === "legal" && !title.trim()) return setProblem("title");
    // The server checks the content again.
    if (
      !file ||
      file.size > maxDocumentBytes ||
      !fileTypes(kind).includes(file.type)
    )
      return setProblem("file");
    setProblem(null);
    upload.mutate(file);
  }
  const name = (file: PropertyFileView) => file.title || file.fileName;
  const documents = fileTypes(kind).includes("application/pdf");
  return (
    <ContractCard title={t("propFiles")}>
      <div className="grid gap-5 border-t border-base-300 p-4 sm:px-5">
        {!files.length && (
          <p className="text-sm text-secondary-text khmer-safe">
            {t("propNoFiles")}
          </p>
        )}
        {propertyFileKinds.map((group) => {
          const rows = files.filter((file) => file.kind === group);
          return (
            rows.length > 0 && (
              <section key={group} aria-label={t("propFileKind_" + group)}>
                <h3 className="mb-2 text-sm font-semibold khmer-safe">
                  {t("propFileKind_" + group)}
                </h3>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {rows.map((file) => (
                    <li
                      key={file.id}
                      className="flex items-start gap-3 rounded-lg border border-base-300 p-3"
                    >
                      {file.image ? (
                        // Private file behind an access check, so not optimized.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={propertiesApi.fileUrl(property.id, file.id)}
                          alt=""
                          loading="lazy"
                          className="size-16 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <DocumentTextIcon
                          aria-hidden="true"
                          className="size-8 shrink-0 text-secondary-text"
                        />
                      )}
                      <div className="min-w-0 flex-1 text-sm">
                        <a
                          className="link link-primary break-words text-primary-text khmer-safe"
                          href={propertiesApi.fileUrl(property.id, file.id)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {name(file)}
                        </a>
                        {file.expiresOn && (
                          <p
                            className={
                              file.expired
                                ? "font-semibold text-error-text"
                                : "text-secondary-text"
                            }
                          >
                            {t(
                              file.expired
                                ? "propFileExpired"
                                : "propFileExpires",
                              {
                                date: formatLedgerDate(file.expiresOn),
                              },
                            )}
                          </p>
                        )}
                      </div>
                      {can.edit && kinds.includes(file.kind) && (
                        <Button
                          className="btn-ghost btn-square btn-sm"
                          aria-label={t("propFileRemoveLabel", {
                            name: name(file),
                          })}
                          onClick={() => {
                            remove.reset();
                            setRemoving(file);
                          }}
                        >
                          <XMarkIcon aria-hidden="true" className="size-4" />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )
          );
        })}
        {can.edit && (
          <div
            role="group"
            aria-label={t("propFileAdd")}
            className="grid items-start gap-4 border-t border-base-300 pt-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <FormField
              label={t("propFileKind")}
              hint={
                kind === "cover" || kind === "payment_qr"
                  ? t("propFileReplaces")
                  : undefined
              }
            >
              {(field) => (
                <Select
                  className="w-full"
                  {...field}
                  value={kind}
                  onChange={(event) => {
                    setKind(event.target.value as PropertyFileKind);
                    setProblem(null);
                  }}
                >
                  {kinds.map((key) => (
                    <option key={key} value={key}>
                      {t("propFileKind_" + key)}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField
              label={t("propFileTitle")}
              error={problem === "title" && t("fieldRequired")}
            >
              {(field) => (
                <Input
                  maxLength={120}
                  autoComplete="off"
                  required={kind === "legal"}
                  {...field}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              )}
            </FormField>
            {kind === "legal" && (
              <FormField label={t("propFileExpiry")}>
                {(field) => (
                  <DateSelect
                    id={field.id}
                    value={expiresOn}
                    onChange={setExpiresOn}
                    maxYear={new Date().getFullYear() + 20}
                  />
                )}
              </FormField>
            )}
            <FormField
              label={t("propFile")}
              hint={t(documents ? "propFileHint" : "propPhotoHint")}
              error={
                problem === "file" &&
                t(documents ? "fieldFile" : "fieldFilePhoto")
              }
            >
              {(field) => (
                <FileUpload
                  ref={input}
                  className="w-full"
                  accept={fileTypes(kind).join(",")}
                  {...field}
                  onChange={() => {
                    setProblem(null);
                    upload.reset();
                  }}
                />
              )}
            </FormField>
            <Button
              className="border-base-300 bg-base-100 justify-self-start sm:mt-7"
              disabled={upload.isPending}
              onClick={submit}
            >
              {t("propFileAdd")}
            </Button>
          </div>
        )}
        {upload.error && (
          <Alert>{t(propertyErrorKey(upload.error, "propFileConflict"))}</Alert>
        )}
      </div>
      {removing && (
        <Modal
          title={t("propFileRemoveTitle", { name: name(removing) })}
          onClose={() => !remove.isPending && setRemoving(null)}
        >
          <p className="khmer-safe">{t("propFileRemoveText")}</p>
          {remove.error && (
            <Alert>
              {t(propertyErrorKey(remove.error, "propFileConflict"))}
            </Alert>
          )}
          <div className="flex justify-end gap-3">
            <Button
              disabled={remove.isPending}
              onClick={() => setRemoving(null)}
            >
              {t("cancel")}
            </Button>
            <Button
              className="border-error bg-base-100 text-error-text"
              disabled={remove.isPending}
              onClick={() => remove.mutate(removing)}
            >
              {t("propFileRemove")}
            </Button>
          </div>
        </Modal>
      )}
    </ContractCard>
  );
}
