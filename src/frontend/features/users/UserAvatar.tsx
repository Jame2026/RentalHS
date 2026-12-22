import type { UserRow } from "@/shared/schemas/user-admin.schema";

// Theme tints, so initials stay readable in light and dark mode.
const tints = [
  "bg-tint-primary text-primary-text",
  "bg-tint-success text-success-text",
  "bg-tint-warning text-warning-text",
  "bg-tint-error text-error-text",
  "bg-base-200 text-secondary-text",
];

// Whole characters, so a Khmer consonant keeps its vowel signs.
function initials(name: string) {
  const first = (word: string) =>
    Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word),
    )[0]?.segment ?? "";
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (first(words[0] ?? "") + first(words[1] ?? "")).toUpperCase() || "?";
}

function tintOf(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return tints[hash % tints.length];
}

export function UserAvatar({
  user,
  size = "size-10",
}: {
  user: Pick<UserRow, "id" | "name" | "email" | "hasPhoto" | "updatedAt">;
  size?: string;
}) {
  if (user.hasPhoto)
    return (
      // A private photo behind access checks, so next/image cannot fetch it.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/v1/users/${user.id}/photo?v=${encodeURIComponent(user.updatedAt)}`}
        alt=""
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    );
  return (
    <span
      aria-hidden="true"
      className={`${size} ${tintOf(user.id)} grid shrink-0 place-items-center rounded-full text-sm font-semibold khmer-safe`}
    >
      {initials(user.name || user.email)}
    </span>
  );
}
