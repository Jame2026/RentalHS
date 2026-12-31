"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";

type Props = {
  roomId: string;
};

export function InquiryForm({ roomId }: Props) {
  const t = useTranslations();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [telegram, setTelegram] = useState("");
  const [preferredMoveIn, setPreferredMoveIn] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/v1/public/listings/${encodeURIComponent(roomId)}/inquiries`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            telegram: telegram.trim() || null,
            preferredMoveIn: preferredMoveIn || null,
            message: message.trim() || null,
          }),
        },
      );
      if (response.status === 429) {
        setError(
          t("inqFormTooMany"),
        );
        return;
      }
      if (!response.ok) {
        setError(
          t("inqFormFailed"),
        );
        return;
      }
      setSent(true);
      setName("");
      setPhone("");
      setTelegram("");
      setPreferredMoveIn("");
      setMessage("");
    } catch {
      setError(
        t("inqFormConnection"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-xl border border-success/40 bg-success/10 p-5 text-sm">
        <p className="font-semibold">
          {t("inqFormSentTitle")}
        </p>
        <p className="mt-1 text-secondary-text">
          {t("inqFormSentBody")}
        </p>
        <button
          type="button"
          className="btn btn-sm btn-ghost mt-3"
          onClick={() => setSent(false)}
        >
          {t("inqFormAnother")}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <FormField label={t("inqFormName")}>
        {({ id }) => (
          <Input
            id={id}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("inqFormNamePlaceholder")}
          />
        )}
      </FormField>
      <FormField label={t("inqFormPhone")}>
        {({ id }) => (
          <Input
            id={id}
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="012 345 678"
          />
        )}
      </FormField>
      <FormField label={t("inqFormTelegram")}>
        {({ id }) => (
          <Input
            id={id}
            maxLength={64}
            value={telegram}
            onChange={(e) => setTelegram(e.target.value)}
            placeholder={t("inqFormTelegramPlaceholder")}
          />
        )}
      </FormField>
      <FormField
        label={
          t("inqFormMoveIn")
        }
      >
        {({ id }) => (
          <Input
            id={id}
            type="date"
            value={preferredMoveIn}
            onChange={(e) => setPreferredMoveIn(e.target.value)}
          />
        )}
      </FormField>
      <FormField label={t("inqFormMessage")}>
        {({ id }) => (
          <textarea
            id={id}
            rows={3}
            className="textarea textarea-bordered w-full"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              t("inqFormMessagePlaceholder")
            }
          />
        )}
      </FormField>
      {error && (
        <p role="alert" className="text-sm text-error-text">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={submitting}>
        {submitting
          ? t("inqFormSending")
          : t("inqFormSubmit")}
      </button>
    </form>
  );
}
