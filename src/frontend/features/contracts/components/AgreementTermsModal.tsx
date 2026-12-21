"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type {
  AgreementTerms,
  ContractActionResult,
} from "@/shared/types/contract.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Modal } from "@/frontend/components/ui/Modal";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import { contractsApi } from "../api/contracts.api";
import { FormEnd } from "./ContractFormParts";

type Props = {
  // Names the server replaces in the text, such as {tenant}.
  fields: string;
  onClose: () => void;
  onSaved: (result: ContractActionResult) => void;
};
const queryKey = ["contract-terms"];

export function AgreementTermsModal(props: Props) {
  const t = useTranslations();
  const terms = useQuery({
    queryKey,
    queryFn: contractsApi.terms,
    staleTime: 0,
  });
  return (
    <Modal
      title={t("conTermsEdit")}
      onClose={props.onClose}
      className="max-w-3xl"
    >
      {terms.isFetching ? (
        <Skeleton className="h-96" />
      ) : terms.data ? (
        <TermsForm terms={terms.data} {...props} />
      ) : (
        <Alert>
          <span className="khmer-safe">{t("conLoadError")}</span>
          <Button className="btn-sm" onClick={() => void terms.refetch()}>
            {t("depRetry")}
          </Button>
        </Alert>
      )}
    </Modal>
  );
}

function TermsForm({
  terms,
  fields,
  onClose,
  onSaved,
}: Props & { terms: AgreementTerms }) {
  const t = useTranslations();
  const client = useQueryClient();
  const [form, setForm] = useState(terms);
  const [tried, setTried] = useState(false);
  const save = useMutation({
    mutationFn: () => contractsApi.saveTerms(form),
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey });
      onSaved(result);
    },
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (form.en.trim() && form.km.trim()) save.mutate();
      }}
    >
      <p className="text-sm text-secondary-text khmer-safe">
        {t("conTermsHelp", { fields })}
      </p>
      {(["km", "en"] as const).map((language) => (
        <FormField
          key={language}
          label={t(language === "km" ? "conTermsKm" : "conTermsEn")}
          error={tried && !form[language].trim() && t("conTermsRequired")}
        >
          {(field) => (
            <textarea
              required
              lang={language}
              className="textarea w-full khmer-safe"
              rows={9}
              maxLength={20_000}
              value={form[language]}
              onChange={(event) =>
                setForm({ ...form, [language]: event.target.value })
              }
              {...field}
            />
          )}
        </FormField>
      ))}
      <FormEnd
        error={save.error}
        pending={save.isPending}
        submitLabel={t("save")}
        onClose={onClose}
      />
    </form>
  );
}
