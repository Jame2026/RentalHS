"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";

type Props = {
  roomId: string;
  locale: string;
  initialListed: boolean;
  initialTitle: string | null;
  initialDescription: string | null;
};

export function RoomListingCard({
  roomId,
  locale,
  initialListed,
  initialTitle,
  initialDescription,
}: Props) {
  const km = locale === "km";
  const router = useRouter();
  const [isListed, setIsListed] = useState(initialListed);
  const [title, setTitle] = useState(initialTitle ?? "");
  const [description, setDescription] = useState(initialDescription ?? "");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(nextListed: boolean) {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/rooms/${encodeURIComponent(roomId)}/listing`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isListed: nextListed,
            listingTitle: title.trim() || null,
            listingDescription: description.trim() || null,
          }),
        },
      );
      if (!response.ok) {
        setError(
          km
            ? "មិនអាចរក្សាទុកការកំណត់ផ្សព្វផ្សាយបានទេ។"
            : "Could not save public listing settings.",
        );
        return;
      }
      setIsListed(nextListed);
      setNotice(
        nextListed
          ? km
            ? "បានផ្សព្វផ្សាយបន្ទប់លើគេហទំព័រ។"
            : "Room published to the public listings page."
          : km
            ? "បានបិទការផ្សព្វផ្សាយបន្ទប់។"
            : "Room removed from public listings.",
      );
      router.refresh();
    } catch {
      setError(
        km
          ? "មានបញ្ហាក្នុងការតភ្ជាប់។ សូមព្យាយាមម្តងទៀត។"
          : "Connection error. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">
            {km ? "ការផ្សព្វផ្សាយសាធារណៈ" : "Public Rental Listing"}
          </h2>
          <p className="text-sm text-secondary-text">
            {km
              ? "បង្ហាញបន្ទប់ទំនេរនេះនៅលើទំព័រស្វែងរកបន្ទប់ជួល។"
              : "Show this vacant room on the public rental search page."}
          </p>
        </div>
        <span
          className={`badge ${isListed ? "badge-success" : "badge-ghost"}`}
        >
          {isListed
            ? km
              ? "កំពុងផ្សព្វផ្សាយ"
              : "Published"
            : km
              ? "ឯកជន"
              : "Hidden"}
        </span>
      </div>

      <div className="grid gap-3">
        <FormField
          label={km ? "ចំណងជើងផ្សព្វផ្សាយ (ជម្រើស)" : "Listing title (optional)"}
        >
          {({ id }) => (
            <Input
              id={id}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                km
                  ? "ឧ. បន្ទប់ធំទូលាយ មានវេរ៉ង់ដា"
                  : "e.g. Spacious studio with balcony"
              }
            />
          )}
        </FormField>
        <FormField
          label={km ? "ការពិពណ៌នា (ជម្រើស)" : "Listing description (optional)"}
        >
          {({ id }) => (
            <textarea
              id={id}
              rows={3}
              className="textarea textarea-bordered w-full"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                km
                  ? "បញ្ជាក់លក្ខណៈពិសេស ទីតាំងជិតៗ..."
                  : "Highlight amenities, nearby landmarks..."
              }
            />
          )}
        </FormField>
      </div>

      {notice && <p className="text-sm text-success-text">{notice}</p>}
      {error && (
        <p role="alert" className="text-sm text-error-text">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn ${isListed ? "btn-outline" : "btn-primary"}`}
          disabled={saving}
          onClick={() => save(!isListed)}
        >
          {saving
            ? km
              ? "កំពុងរក្សាទុក..."
              : "Saving..."
            : isListed
              ? km
                ? "បិទការផ្សព្វផ្សាយ"
                : "Unpublish"
              : km
                ? "ផ្សព្វផ្សាយលើគេហទំព័រ"
                : "Publish to website"}
        </button>
        {isListed && (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={saving}
              onClick={() => save(true)}
            >
              {km ? "រក្សាទុកព័ត៌មាន" : "Save details"}
            </button>
            <Link
              href={`/${locale}/listings/${roomId}`}
              className="btn btn-link text-primary-text"
              target="_blank"
            >
              {km ? "មើលទំព័រសាធារណៈ" : "View public listing"} ↗
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
