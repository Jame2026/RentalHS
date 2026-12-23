import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { thumbnailSchema } from "@/shared/schemas/inventory.schema";

export function InventoryImage({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function resize(file: File) {
    setPending(true);
    setFailed(false);
    try {
      if (
        file.size > 10000000 ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type)
      )
        throw Error();
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const ratio = Math.min(1, 192 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      onChange(thumbnailSchema.parse(canvas.toDataURL("image/jpeg", 0.75)));
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="grid gap-2">
      <label className="grid gap-2">
        {t("invImage")}
        <input
          className="file-input w-full"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void resize(file);
            e.target.value = "";
          }}
        />
      </label>
      {pending && <span className="loading loading-spinner" />}
      {failed && <span role="alert">{t("invBadImage")}</span>}
      {value && (
        <div className="flex items-center gap-3">
          <Image src={value} alt="" width={64} height={64} unoptimized />
          <button type="button" className="link" onClick={() => onChange("")}>
            {t("invRemoveImage")}
          </button>
        </div>
      )}
    </div>
  );
}
