"use client";

import { useState } from "react";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";

type Props = {
  roomId: string;
  locale: string;
};

export function InquiryForm({ roomId, locale }: Props) {
  const km = locale === "km";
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
      if (!response.ok) {
        setError(
          km
            ? "មិនអាចផ្ញើសំណើបានទេ។ សូមពិនិត្យឈ្មោះ លេខទូរស័ព្ទ និង Telegram។"
            : "Could not send inquiry. Please check your name, phone number and Telegram.",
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
        km
          ? "មានបញ្ហាក្នុងការតភ្ជាប់។ សូមព្យាយាមម្តងទៀត។"
          : "Connection error. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-xl border border-success/40 bg-success/10 p-5 text-sm">
        <p className="font-semibold">
          {km ? "បានផ្ញើសំណើរួចរាល់" : "Inquiry sent"}
        </p>
        <p className="mt-1 text-secondary-text">
          {km
            ? "ម្ចាស់ផ្ទះ ឬអ្នកគ្រប់គ្រងនឹងទាក់ទងទៅអ្នកតាមលេខទូរស័ព្ទឆាប់ៗនេះ។"
            : "The owner or manager will contact you using your phone number soon."}
        </p>
        <button
          type="button"
          className="btn btn-sm btn-ghost mt-3"
          onClick={() => setSent(false)}
        >
          {km ? "ផ្ញើសំណើមួយទៀត" : "Send another inquiry"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <FormField label={km ? "ឈ្មោះរបស់អ្នក" : "Your name"}>
        {({ id }) => (
          <Input
            id={id}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={km ? "ឧ. សុខ ដារ៉ា" : "e.g. Sok Dara"}
          />
        )}
      </FormField>
      <FormField label={km ? "លេខទូរស័ព្ទ" : "Phone"}>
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
      <FormField label={km ? "Telegram (ជម្រើស)" : "Telegram (optional)"}>
        {({ id }) => (
          <Input
            id={id}
            maxLength={64}
            value={telegram}
            onChange={(e) => setTelegram(e.target.value)}
            placeholder={km ? "@username ឬ ID" : "@username or ID"}
          />
        )}
      </FormField>
      <FormField
        label={
          km ? "ថ្ងៃចូលនៅដែលចង់បាន (ជម្រើស)" : "Preferred move-in (optional)"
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
      <FormField label={km ? "សារ (ជម្រើស)" : "Message (optional)"}>
        {({ id }) => (
          <textarea
            id={id}
            rows={3}
            className="textarea textarea-bordered w-full"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              km
                ? "សួរព័ត៌មានបន្ថែម ឬកំណត់ម៉ោងមើលបន្ទប់..."
                : "Ask a question or request a viewing time..."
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
          ? km
            ? "កំពុងផ្ញើ..."
            : "Sending..."
          : km
            ? "ស្នើសុំជួល / មើលបន្ទប់"
            : "Request to rent / viewing"}
      </button>
    </form>
  );
}
