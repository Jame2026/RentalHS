"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/shared/constants/locales";
import type {
  AgreementEmailResult,
  ContractDetail,
} from "@/shared/types/contract.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { contractsApi } from "../api/contracts.api";
import { FormEnd } from "./ContractFormParts";

export function EmailAgreementModal({
  contract,
  recipient,
  onClose,
  onSent,
}: {
  contract: ContractDetail;
  recipient: string;
  onClose: () => void;
  onSent: (result: AgreementEmailResult) => void;
}) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  // A failed send is logged under its key, so the next try needs a new one.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [language, setLanguage] = useState<Locale>(locale);
  const [checked, setChecked] = useState(false);
  const send = useMutation({
    mutationFn: () =>
      contractsApi.email(contract.id, { recipient, language, requestKey }),
    onSuccess: (result) => {
      if (result.status === "failed") setRequestKey(crypto.randomUUID());
      else onSent(result);
    },
  });
  return (
    <Modal title={t("conEmail")} onClose={onClose} className="max-w-md">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate();
        }}
      >
        <p className="khmer-safe">
          {t("conEmailAsk", { tenant: contract.tenant })}
        </p>
        <FormField label={t("conEmailTo")}>
          {(field) => <Input readOnly value={recipient} {...field} />}
        </FormField>
        <FormField label={t("conEmailLanguage")}>
          {(field) => (
            <Select
              className="w-full"
              value={language}
              onChange={(event) => setLanguage(event.target.value as Locale)}
              {...field}
            >
              <option value="km" lang="km">
                ខ្មែរ
              </option>
              <option value="en" lang="en">
                English
              </option>
            </Select>
          )}
        </FormField>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
          />
          <span className="khmer-safe">{t("conEmailConfirm")}</span>
        </label>
        {send.data?.status === "failed" && <Alert>{t("conEmailFailed")}</Alert>}
        <FormEnd
          error={send.error}
          pending={send.isPending}
          disabled={!checked}
          submitLabel={t("conEmailSend")}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}
