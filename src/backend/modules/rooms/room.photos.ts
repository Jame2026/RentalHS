import type { PrismaClient } from "@prisma/client";
import { imageTypes } from "../../../shared/schemas/property.schema.ts";
import {
  galleryUrls,
  isUploadedPhoto,
  maxGalleryPhotos,
  uploadedPhotoUrl,
} from "../../../shared/schemas/room.schema.ts";
import { maxPhotoBytes } from "../../../shared/schemas/tenant-registration.schema.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  deleteFile,
  readStoredFile,
  saveFile,
} from "../../integrations/storage/private-files.ts";
import { detectType } from "../contracts/contract.documents.ts";

export type NewPhotos = {
  cover: Uint8Array | null;
  gallery: readonly Uint8Array[];
};
export const noPhotos: NewPhotos = { cover: null, gallery: [] };

const folder = "rooms";
const keyOf = (url: string) => `${folder}/${url.split("/").at(-1)}`;

// Saves the new photos and returns the room's photo addresses. Every address
// saved is added to stored, so a failed save can remove it. An uploaded photo
// may only stay where it is: saved is what the room has now.
export async function storePhotos(
  roomId: string,
  input: { coverImageUrl?: string; galleryImages?: string },
  photos: NewPhotos,
  saved: readonly string[],
  stored: string[],
) {
  const links = galleryUrls(input.galleryImages ?? "");
  const cover = input.coverImageUrl ?? "";
  const files = [...(photos.cover ? [photos.cover] : []), ...photos.gallery];
  if (
    [cover, ...links].some(
      (url) => isUploadedPhoto(url) && !saved.includes(url),
    ) ||
    links.length + photos.gallery.length > maxGalleryPhotos ||
    // The real type decides, not the name.
    files.some(
      (bytes) =>
        bytes.length > maxPhotoBytes ||
        !imageTypes.includes(detectType(bytes)?.type ?? ""),
    )
  )
    throw new AppError("INVALID_INPUT");
  const store = async (bytes: Uint8Array) => {
    const key = await saveFile(folder, bytes);
    const url = uploadedPhotoUrl(roomId, key.slice(folder.length + 1));
    stored.push(url);
    return url;
  };
  const coverImageUrl = photos.cover ? await store(photos.cover) : cover;
  const galleryImages = [...links];
  for (const bytes of photos.gallery) galleryImages.push(await store(bytes));
  return { coverImageUrl: coverImageUrl || null, galleryImages };
}

// Links to other sites have no file here.
export async function removePhotos(urls: readonly string[]) {
  for (const url of urls)
    if (isUploadedPhoto(url)) await deleteFile(keyOf(url));
}

export async function openRoomPhoto(
  db: PrismaClient,
  readable: readonly string[],
  roomId: string,
  name: string,
) {
  const url = uploadedPhotoUrl(roomId, name);
  const room = isUploadedPhoto(url)
    ? await db.room.findFirst({
        where: {
          id: roomId,
          floor: { propertyId: { in: [...readable] } },
          OR: [{ coverImageUrl: url }, { galleryImages: { has: url } }],
        },
        select: { id: true },
      })
    : null;
  if (!room) throw new AppError("NOT_FOUND");
  const bytes = await readStoredFile(keyOf(url));
  return { bytes, type: detectType(bytes)?.type ?? "image/jpeg" };
}
