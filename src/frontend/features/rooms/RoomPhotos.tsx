import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  galleryUrls,
  isUploadedPhoto,
  type RoomInput,
} from "@/shared/schemas/room.schema";
import { ArrowUpTrayIcon, XMarkIcon } from "@/frontend/lib/icons";
import { shrinkImage } from "@/frontend/lib/shrink-image";
import { usePreview } from "../tenants/components/PhotoField";

// A chosen file, or the address of one uploaded earlier.
export type RoomPhoto = File | string;
export type RoomPhotoSet = { cover: RoomPhoto | null; gallery: RoomPhoto[] };

const isFile = (photo: RoomPhoto): photo is File => typeof photo !== "string";

// Uploaded photos show as pictures. Only links stay in the text fields.
export function splitPhotos(values: RoomInput): {
  values: RoomInput;
  photos: RoomPhotoSet;
} {
  const cover = values.coverImageUrl ?? "";
  const gallery = galleryUrls(values.galleryImages ?? "");
  return {
    values: {
      ...values,
      coverImageUrl: isUploadedPhoto(cover) ? "" : cover,
      galleryImages: gallery.filter((url) => !isUploadedPhoto(url)).join("\n"),
    },
    photos: {
      cover: isUploadedPhoto(cover) ? cover : null,
      gallery: gallery.filter(isUploadedPhoto),
    },
  };
}

export function joinPhotos(input: RoomInput, { cover, gallery }: RoomPhotoSet) {
  const links = galleryUrls(input.galleryImages ?? "");
  const files = gallery.filter(isFile);
  const values: RoomInput = {
    ...input,
    coverImageUrl:
      cover === null ? input.coverImageUrl : isFile(cover) ? "" : cover,
    galleryImages: [
      ...gallery.filter((photo) => !isFile(photo)),
      ...links,
    ].join("\n"),
  };
  return {
    values,
    files: { cover: cover && isFile(cover) ? cover : null, gallery: files },
    count: gallery.length + links.length,
  };
}

function Thumb({
  photo,
  label,
  onRemove,
}: {
  photo: RoomPhoto;
  label: string;
  onRemove: () => void;
}) {
  const preview = usePreview(isFile(photo) ? photo : null);
  const src = isFile(photo) ? preview : photo;
  return (
    <li className="relative size-20 overflow-hidden rounded-lg border border-base-300 bg-base-200">
      {src && (
        /* eslint-disable-next-line @next/next/no-img-element -- A local preview, or a private file the image optimizer cannot read. */
        <img src={src} alt="" className="size-full object-cover" />
      )}
      <button
        type="button"
        className="btn btn-xs btn-circle absolute top-1 right-1 border-base-300 bg-base-100 text-base-content"
        aria-label={label}
        title={label}
        onClick={onRemove}
      >
        <XMarkIcon aria-hidden="true" className="size-3.5" />
      </button>
    </li>
  );
}

export function RoomPhotoPicker({
  label,
  photos,
  multiple = false,
  onAdd,
  onRemove,
  children,
}: {
  label: string;
  photos: readonly RoomPhoto[];
  multiple?: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (photo: RoomPhoto) => void;
  /** The field for links, under the pictures. */
  children: ReactNode;
}) {
  const t = useTranslations();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);
  async function add(files: File[]) {
    setBusy(true);
    const results = await Promise.allSettled(
      files.map((file) => shrinkImage(file)),
    );
    setBusy(false);
    setInvalid(results.some((result) => result.status === "rejected"));
    const added = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    if (added.length) onAdd(added);
  }
  return (
    <div className="grid min-w-0 content-start gap-2">
      <label
        htmlFor={id}
        aria-disabled={busy}
        className="btn btn-sm w-fit cursor-pointer gap-2 border-base-300 bg-base-100 khmer-safe has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
      >
        {busy ? (
          <span className="loading loading-spinner loading-xs" />
        ) : (
          <ArrowUpTrayIcon aria-hidden="true" className="size-4" />
        )}
        {label}
        <input
          id={id}
          type="file"
          accept="image/*"
          multiple={multiple}
          disabled={busy}
          aria-describedby={id + "-hint"}
          className="sr-only"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // Lets the same file be chosen again after removing it.
            event.target.value = "";
            if (files.length) void add(files);
          }}
        />
      </label>
      <p
        id={id + "-hint"}
        role={invalid ? "alert" : undefined}
        className={`text-sm khmer-safe ${invalid ? "text-error-text" : "text-secondary-text"}`}
      >
        {t(invalid ? "roomPhotoInvalid" : "roomPhotoHint")}
      </p>
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {photos.map((photo, index) => (
            <Thumb
              key={isFile(photo) ? `${photo.name}-${index}` : photo}
              photo={photo}
              label={t("roomPhotoRemove", { number: index + 1 })}
              onRemove={() => onRemove(photo)}
            />
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}
