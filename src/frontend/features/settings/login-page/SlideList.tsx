"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  fallbackSlideImage,
  localized,
  maxSlides,
  type LoginSlide,
} from "@/shared/schemas/login-page.schema";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Select } from "@/frontend/components/ui/Select";
import { Input } from "@/frontend/components/ui/Input";
import {
  Bars3Icon,
  ChevronDownIcon,
  ChevronUpIcon,
  PlusIcon,
  TrashIcon,
} from "@/frontend/lib/icons";
import { SlideImage } from "../../auth/login/SlideImage";
import { ImagePicker } from "./ImagePicker";
import { LocalizedField } from "./LocalizedField";

const newSlide = (image: string): LoginSlide => ({
  id: crypto.randomUUID(),
  image,
  title: { en: "", km: "" },
  description: { en: "", km: "" },
  enabled: true,
  showOn: "both",
});

export function moveSlide(slides: LoginSlide[], from: number, to: number) {
  const moved = [...slides];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

export function SlideList({
  slides,
  invalid,
  onChange,
}: {
  slides: LoginSlide[];
  invalid: (path: string) => boolean;
  onChange: (slides: LoginSlide[]) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [dragged, setDragged] = useState<string | null>(null);
  // One slide is open at a time, so the list stays short enough to reorder.
  const [open, setOpen] = useState<string | null>(slides[0].id);
  function add(images: string[]) {
    const added = images.map(newSlide).slice(0, maxSlides - slides.length);
    onChange([...slides, ...added]);
    setOpen(added[0].id);
  }
  const full = slides.length >= maxSlides;
  return (
    <div className="grid gap-4">
      <ol className="grid gap-3">
        {slides.map((slide, index) => {
          const number = index + 1;
          const expanded = open === slide.id;
          const wrong =
            invalid(`slides.${index}.image`) ||
            invalid(`slides.${index}.title.en`) ||
            invalid(`slides.${index}.description.en`);
          const update = (change: Partial<LoginSlide>) =>
            onChange(
              slides.map((item) =>
                item.id === slide.id ? { ...item, ...change } : item,
              ),
            );
          const move = (to: number) => onChange(moveSlide(slides, index, to));
          return (
            <li
              key={slide.id}
              aria-label={t("lpSlide", { number })}
              className={`panel grid gap-4 p-3 ${dragged === slide.id ? "opacity-50" : ""} ${wrong ? "border-error" : ""}`}
              onDragOver={(event) => {
                if (!dragged) return;
                event.preventDefault();
                const from = slides.findIndex((item) => item.id === dragged);
                // Change places once the pointer passes this card's middle, so
                // cards of different heights do not swap back and forth.
                const box = event.currentTarget.getBoundingClientRect();
                const below = event.clientY > box.top + box.height / 2;
                if ((from < index && below) || (from > index && !below))
                  onChange(moveSlide(slides, from, index));
              }}
            >
              <div className="flex flex-wrap items-center gap-1">
                <span
                  draggable
                  title={t("lpDrag")}
                  className="cursor-grab p-1 text-secondary-text"
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", slide.id);
                    const card = event.currentTarget.closest("li");
                    if (card) event.dataTransfer.setDragImage(card, 20, 20);
                    // Changing the page during dragstart would cancel the drag.
                    setTimeout(() => {
                      setDragged(slide.id);
                      setOpen(null);
                    });
                  }}
                  onDragEnd={() => setDragged(null)}
                >
                  <Bars3Icon aria-hidden="true" className="size-5" />
                </span>
                <SlideImage
                  src={slide.image}
                  className="h-9 w-14 shrink-0 rounded object-cover"
                />
                <h3 className="mr-auto min-w-0 flex-1 basis-40">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    className="w-full cursor-pointer truncate rounded px-2 py-1 text-left text-base khmer-safe hover:bg-base-200 focus-visible:outline-2 focus-visible:outline-primary"
                    onClick={() => setOpen(expanded ? null : slide.id)}
                  >
                    {number}.{" "}
                    {localized(slide.title, locale) || t("lpUntitled")}
                  </button>
                </h3>
                <label className="mr-2 flex items-center gap-2 text-sm font-normal khmer-safe">
                  <input
                    type="checkbox"
                    className="toggle toggle-primary toggle-sm"
                    checked={slide.enabled}
                    onChange={(e) => update({ enabled: e.target.checked })}
                  />
                  {t("lpEnabled")}
                </label>
                <Button
                  className="btn-ghost btn-square btn-sm"
                  aria-label={t("lpMoveUp", { number })}
                  disabled={index === 0}
                  onClick={() => move(index - 1)}
                >
                  <ChevronUpIcon aria-hidden="true" className="size-5" />
                </Button>
                <Button
                  className="btn-ghost btn-square btn-sm"
                  aria-label={t("lpMoveDown", { number })}
                  disabled={number === slides.length}
                  onClick={() => move(index + 1)}
                >
                  <ChevronDownIcon aria-hidden="true" className="size-5" />
                </Button>
                <Button
                  className="btn-ghost btn-square btn-sm text-error-text"
                  aria-label={t("lpRemove", { number })}
                  disabled={slides.length === 1}
                  onClick={() =>
                    onChange(slides.filter((item) => item.id !== slide.id))
                  }
                >
                  <TrashIcon aria-hidden="true" className="size-5" />
                </Button>
              </div>
              {expanded && (
                <>
                  <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <SlideImage
                      src={slide.image}
                      className="h-24 w-full rounded-lg object-cover"
                    />
                    <ImagePicker
                      label={t("lpReplaceImage")}
                      onPick={([image]) => update({ image })}
                    />
                  </div>
                  <FormField
                    label={t("lpImageUrl")}
                    hint={t("lpImageUrlHint")}
                    error={
                      invalid(`slides.${index}.image`) && t("lpUrlInvalid")
                    }
                  >
                    {(control) => (
                      <Input
                        type="url"
                        placeholder="https://"
                        // Built-in and uploaded pictures have no address to edit.
                        value={
                          /^(blob:|\/)/.test(slide.image) ? "" : slide.image
                        }
                        onChange={(event) =>
                          update({
                            image: event.target.value || fallbackSlideImage,
                          })
                        }
                        {...control}
                      />
                    )}
                  </FormField>
                  <FormField label={t("lpShowOn")}>
                    {(control) => (
                      <Select
                        className="w-full sm:w-60"
                        value={slide.showOn}
                        onChange={(event) =>
                          update({
                            showOn: event.target.value as LoginSlide["showOn"],
                          })
                        }
                        {...control}
                      >
                        <option value="both">{t("lpShowBoth")}</option>
                        <option value="signin">{t("lpPageSignIn")}</option>
                        <option value="signup">{t("lpPageSignUp")}</option>
                      </Select>
                    )}
                  </FormField>
                  <LocalizedField
                    label={t("lpSlideTitle")}
                    value={slide.title}
                    maxLength={60}
                    invalid={invalid(`slides.${index}.title.en`)}
                    onChange={(title) => update({ title })}
                  />
                  <LocalizedField
                    label={t("lpSlideDescription")}
                    value={slide.description}
                    maxLength={160}
                    invalid={invalid(`slides.${index}.description.en`)}
                    onChange={(description) => update({ description })}
                  />
                </>
              )}
            </li>
          );
        })}
      </ol>
      {full ? (
        <p className="text-sm text-secondary-text khmer-safe">
          {t("lpSlidesFull", { count: maxSlides })}
        </p>
      ) : (
        <>
          <ImagePicker multiple label={t("lpDropSlides")} onPick={add} />
          <Button
            className="justify-self-start"
            onClick={() => add([fallbackSlideImage])}
          >
            <PlusIcon aria-hidden="true" className="size-5" />
            {t("lpAddSlide")}
          </Button>
        </>
      )}
    </div>
  );
}
