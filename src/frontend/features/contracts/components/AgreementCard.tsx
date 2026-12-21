"use client";
import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  documentTypes,
  maxDocumentBytes,
} from "@/shared/schemas/contract.schema";
import type {
  ContractActionResult,
  ContractDetail,
  ContractDocument,
} from "@/shared/types/contract.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FileUpload } from "@/frontend/components/ui/FileUpload";
import { FormField } from "@/frontend/components/ui/FormField";
import { ArrowUpTrayIcon } from "@/frontend/lib/icons";
import { contractErrorKey, contractsApi } from "../api/contracts.api";
import { ContractCard } from "./ContractCard";

export function AgreementCard({
  contract,
  onSaved,
}: {
  contract: ContractDetail;
  onSaved: (result: ContractActionResult) => void;
}) {
  const t = useTranslations();
  const { documents, can, lastEmail } = contract;
  const current = documents.find((row) => row.current);
  const older = documents.filter((row) => !row.current);
  return (
    <ContractCard title={t("conSigned")}>
      <div className="grid gap-4 border-t border-base-300 p-4 sm:px-5">
        {current ? (
          <DocumentRow contractId={contract.id} document={current} />
        ) : (
          <p className="text-sm text-secondary-text khmer-safe">
            {t("conSignedEmpty")}
          </p>
        )}
        {can.manage && (
          // The key clears the picked file after each saved upload.
          <Upload
            key={current?.id ?? "none"}
            contractId={contract.id}
            replace={!!current}
            onSaved={onSaved}
          />
        )}
        {older.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm font-semibold khmer-safe">
              {t("conOlder", { count: String(older.length) })}
            </summary>
            <div className="mt-3 grid gap-3">
              {older.map((row) => (
                <DocumentRow
                  key={row.id}
                  contractId={contract.id}
                  document={row}
                />
              ))}
            </div>
          </details>
        )}
        {lastEmail && (
          <p className="break-words border-t border-base-300 pt-3 text-sm text-secondary-text khmer-safe">
            {t("conLastEmail_" + lastEmail.status, {
              recipient: lastEmail.recipient,
              date: formatDayMonthYear(lastEmail.at),
            })}
          </p>
        )}
      </div>
    </ContractCard>
  );
}

function DocumentRow({
  contractId,
  document,
}: {
  contractId: string;
  document: ContractDocument;
}) {
  const t = useTranslations();
  const { id, fileName, uploadedBy, uploadedAt } = document;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="break-all text-sm font-semibold khmer-safe">{fileName}</p>
        <p className="text-sm text-secondary-text khmer-safe">
          {uploadedBy ?? "—"} · {formatDayMonthYear(uploadedAt)}
        </p>
      </div>
      <div className="flex gap-1">
        <a
          className="btn btn-ghost btn-sm h-9"
          href={contractsApi.documentUrl(contractId, id)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${t("conView")}: ${fileName}`}
        >
          {t("conView")}
        </a>
        <a
          className="btn btn-ghost btn-sm h-9"
          href={contractsApi.documentUrl(contractId, id, true)}
          aria-label={`${t("conDownload")}: ${fileName}`}
        >
          {t("conDownload")}
        </a>
      </div>
    </div>
  );
}

function Upload({
  contractId,
  replace,
  onSaved,
}: {
  contractId: string;
  replace: boolean;
  onSaved: (result: ContractActionResult) => void;
}) {
  const t = useTranslations();
  const input = useRef<HTMLInputElement>(null);
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState("");
  const save = useMutation({
    mutationFn: (file: File) =>
      contractsApi.upload(contractId, file, requestKey),
    onSuccess: onSaved,
  });
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const file = input.current?.files?.[0];
        // A quick check only; the server reads the real type and size.
        let wrong = "";
        if (!file) wrong = "conFileRequired";
        else if (!documentTypes.includes(file.type)) wrong = "conFileType";
        else if (file.size > maxDocumentBytes) wrong = "conFileLarge";
        setProblem(wrong);
        if (file && !wrong) save.mutate(file);
      }}
    >
      <FormField
        label={t("conFile")}
        hint={t("conFileHint")}
        error={!!problem && t(problem)}
      >
        {(field) => (
          <FileUpload
            ref={input}
            className="w-full"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={() => {
              setProblem("");
              save.reset();
              // Another file is another upload.
              setRequestKey(crypto.randomUUID());
            }}
            {...field}
          />
        )}
      </FormField>
      {save.error && <Alert>{t(contractErrorKey(save.error))}</Alert>}
      <Button type="submit" className="btn-primary" disabled={save.isPending}>
        <ArrowUpTrayIcon aria-hidden="true" className="size-4" />
        {t(replace ? "conReplace" : "conUpload")}
      </Button>
    </form>
  );
}
