"use client";

import { useState, useSyncExternalStore } from "react";

// Same storage the homepage cards use, so a saved room shows there too.
const STORAGE_KEY = "summit-rentals-saved-ids";
const SAVED_EVENT = "summit-rentals-saved-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SAVED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SAVED_EVENT, onChange);
  };
}

function snapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function readIds(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

const button =
  "inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-base-300 bg-base-100 px-3.5 text-sm font-medium hover:bg-base-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function ListingActions({
  roomId,
  title,
  locale,
}: {
  roomId: string;
  title: string;
  locale: string;
}) {
  const km = locale === "km";
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const saved = readIds(raw).includes(roomId);
  const [shared, setShared] = useState(false);

  function toggleSave() {
    const ids = new Set(readIds(raw));
    if (!ids.delete(roomId)) ids.add(roomId);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
      window.dispatchEvent(new Event(SAVED_EVENT));
    } catch {
      // Storage can be off in private browsing. The room is just not saved.
    }
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShared(true);
      window.setTimeout(() => setShared(false), 2000);
    } catch {
      // The visitor closed the share sheet. Nothing to report.
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={toggleSave}
        aria-pressed={saved}
        className={button}
      >
        <span aria-hidden="true" className={saved ? "text-error" : ""}>
          {saved ? "♥" : "♡"}
        </span>
        {saved
          ? km
            ? "បានរក្សាទុក"
            : "Saved"
          : km
            ? "រក្សាទុក"
            : "Save"}
      </button>
      <button type="button" onClick={share} className={button}>
        <span aria-hidden="true">↗</span>
        {shared ? (km ? "បានចម្លងតំណ" : "Link copied") : km ? "ចែករំលែក" : "Share"}
      </button>
    </div>
  );
}
