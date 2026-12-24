"use client";
import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type {
  ContractActionResult,
  ContractDepositView,
  ContractDetail,
} from "@/shared/types/contract.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { Button } from "@/frontend/components/ui/Button";
import { Modal } from "@/frontend/components/ui/Modal";
import { DepositStatusBadge } from "@/frontend/features/deposits/components/DepositStatusBadge";
import { contractsApi } from "../api/contracts.api";
import { ContractCard, Facts } from "./ContractCard";
import { FormEnd } from "./ContractFormParts";
import type { DepositSplit } from "@/shared/utils/deposit-split";
import {
  emptySettlement,
  readSettlement,
  settlementInput,
  totalDue,
  type SettlementForm,
} from "./settlement";
import { SettlementFields, SettlementPreview } from "./SettlementFields";

type Props = {
  contract: ContractDetail;
  onSaved: (result: ContractActionResult) => void;
};

export function DepositCard({ contract, onSaved }: Props) {
  const t = useTranslations();
  const { deposit, currency, renewedBy, state, can } = contract;
  const money = (minor: string) => formatLedgerMoney(minor, currency);
  if (!deposit) {
    // On a renewal the deposit follows the tenant to the running contract.
    let text = "conNoDeposit";
    if (state === "scheduled") text = "conDepositLater";
    else if ((state === "renewed" || state === "transferred") && renewedBy)
      text = "conDepositMoved";
    return (
      <ContractCard title={t("conDeposit")}>
        <p className="border-t border-base-300 p-4 text-sm text-secondary-text khmer-safe sm:px-5">
          {t(text)}
        </p>
      </ContractCard>
    );
  }
  const method = deposit.method ? t("ledgerMethod_" + deposit.method) : "—";
  return (
    <ContractCard
      title={t("conDeposit")}
      subtitle={
        deposit.count > 1
          ? t("conDepositCount", { count: String(deposit.count) })
          : undefined
      }
      actions={<DepositStatusBadge status={deposit.status} />}
    >
      <div className="grid gap-4 border-t border-base-300 p-4 sm:px-5">
        <Facts
          rows={[
            [t("conReceived"), formatLedgerDate(deposit.receivedOn)],
            [
              t("conMethod"),
              <span
                key="method"
                className="inline-block first-letter:uppercase"
              >
                {method}
                {deposit.reference && ` · ${deposit.reference}`}
              </span>,
            ],
            [t("depColAmount"), money(deposit.amountMinor)],
            [t("conApplied"), money(deposit.appliedMinor)],
            [t("conRefunded"), money(deposit.refundedMinor)],
            [t("conForfeited"), money(deposit.forfeitedMinor)],
            [
              t("conHeld"),
              <span key="held" className="text-lg">
                {money(deposit.heldMinor)}
              </span>,
            ],
          ]}
        />
        {can.settle && BigInt(deposit.heldMinor) > 0n && (
          // A changed balance starts the form again.
          <SettleForm
            key={deposit.heldMinor + contract.invoices.length}
            contract={contract}
            deposit={deposit}
            onSaved={onSaved}
          />
        )}
      </div>
    </ContractCard>
  );
}

function SettleForm({
  contract,
  deposit,
  onSaved,
}: Props & { deposit: ContractDepositView }) {
  const t = useTranslations();
  const { currency, invoices } = contract;
  const [form, setForm] = useState<SettlementForm>(emptySettlement);
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const held = BigInt(deposit.heldMinor);
  const owed = totalDue(invoices);
  const { split, problem } = readSettlement(
    form,
    held,
    owed,
    currency,
    deposit.receivedOn,
  );
  const preview = (
    <SettlementPreview
      split={split}
      invoices={invoices}
      owed={owed}
      currency={currency}
    />
  );
  return (
    <>
      <form
        noValidate
        className="grid gap-4 border-t border-base-300 pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          setConfirming(!problem);
        }}
      >
        <SettlementFields
          form={form}
          onChange={setForm}
          split={split}
          problem={tried ? problem : null}
          held={held}
          owed={owed}
          currency={currency}
          receivedOn={deposit.receivedOn}
        />
        {problem !== "split" && problem !== "owed" && preview}
        <Button type="submit" className="btn-primary">
          {t("conSettle")}
        </Button>
      </form>
      {confirming && (
        <ConfirmSettlement
          contract={contract}
          form={form}
          text={t("conSettleAsk", {
            held: formatLedgerMoney(held, currency),
            tenant: contract.tenant,
          })}
          split={split}
          onClose={() => setConfirming(false)}
          onSaved={(result) => {
            setConfirming(false);
            onSaved(result);
          }}
        >
          {preview}
        </ConfirmSettlement>
      )}
    </>
  );
}

function ConfirmSettlement({
  contract,
  form,
  text,
  split,
  children,
  onClose,
  onSaved,
}: Props & {
  form: SettlementForm;
  text: string;
  split: DepositSplit;
  children: ReactNode;
  onClose: () => void;
}) {
  const t = useTranslations();
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useMutation({
    mutationFn: () =>
      contractsApi.settle(contract.id, {
        ...settlementInput(form),
        expected: {
          applied: split.applied.toString(),
          refunded: split.refunded.toString(),
          forfeited: split.forfeited.toString(),
        },
        requestKey,
      }),
    onSuccess: onSaved,
  });
  return (
    <Modal title={t("conSettle")} onClose={onClose} className="max-w-md">
      <p className="khmer-safe">{text}</p>
      {children}
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <FormEnd
          error={save.error}
          pending={save.isPending}
          submitLabel={t("conSettleConfirm")}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}
