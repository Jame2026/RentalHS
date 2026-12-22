"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type {
  LoginPageAdmin,
  LoginPageSettings,
} from "@/shared/schemas/login-page.schema";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { BackLink } from "../../properties/components/BackLink";
import { ImagePicker } from "./ImagePicker";
import { LocalizedField } from "./LocalizedField";
import { LoginPreview } from "./LoginPreview";
import {
  findProblems,
  publish,
  uploadPending,
  withoutSample,
} from "./saveLoginPage";
import { SlideList } from "./SlideList";

const colorFields = [
  ["primary", "lpColorPrimary", "lpColorPrimaryBad"],
  ["background", "lpColorBackground", "lpColorBad"],
  ["panel", "lpColorPanel", "lpColorPanelBad"],
] as const;
const logoFields = [
  ["logo", "lpLogo", "bg-white"],
  ["logoLight", "lpLogoLight", "bg-stone-800"],
] as const;
const toggles = [
  ["showGoogle", "lpGoogle"],
  ["showApple", "lpApple"],
] as const;

type Status = "lpSaved" | "lpConflict" | "lpSaveError" | "lpCheck" | null;

export function LoginPageEditor({ initial }: { initial: LoginPageAdmin }) {
  const t = useTranslations();
  const locale = useLocale();
  const { sample } = initial;
  const [saved, setSaved] = useState(() => withoutSample(initial));
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  // Shown after the first failed save, then kept up to date while typing.
  const [checked, setChecked] = useState(false);
  const problems = checked ? findProblems(draft) : [];
  const invalid = (path: string) => problems.includes(path);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  function update(change: Partial<LoginPageSettings>) {
    setDraft((current) => ({ ...current, ...change }));
    setStatus(null);
  }

  async function save() {
    if (findProblems(draft).length) {
      setChecked(true);
      setStatus("lpCheck");
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const ready = await uploadPending(draft);
      // Kept if publishing fails, so a retry does not upload again.
      setDraft(ready);
      const result = await publish(ready);
      if (result === "conflict") return setStatus("lpConflict");
      setSaved(result);
      setDraft(result);
      setChecked(false);
      setStatus("lpSaved");
    } catch {
      setStatus("lpSaveError");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5">
      <BackLink href={`/${locale}/settings`} label="settings" />
      <PageHeader
        title={t("lpTitle")}
        subtitle={t("lpHint")}
        actions={
          <>
            <Button
              disabled={!dirty || busy}
              onClick={() => {
                setDraft(saved);
                setChecked(false);
                setStatus(null);
              }}
            >
              {t("lpDiscard")}
            </Button>
            <Button
              className="btn-primary"
              disabled={!dirty || busy || sample}
              onClick={save}
            >
              {busy && <span className="loading loading-spinner loading-sm" />}
              {t("lpPublish")}
            </Button>
          </>
        }
      />
      {sample && <Alert tone="info">{t("lpDemo")}</Alert>}
      {status && (
        <Alert tone={status === "lpSaved" ? "success" : "error"}>
          {t(status)}
        </Alert>
      )}
      <fieldset
        disabled={busy}
        className="grid min-w-0 items-start gap-6 xl:grid-cols-2"
      >
        <div className="xl:sticky xl:top-20 xl:order-2">
          <LoginPreview settings={draft} />
        </div>
        <div className="grid min-w-0 gap-6">
          <section className="grid gap-3">
            <h2 className="text-lg khmer-safe">{t("lpSlides")}</h2>
            {invalid("slides") && <Alert>{t("lpNeedSlide")}</Alert>}
            <SlideList
              slides={draft.slides}
              invalid={invalid}
              onChange={(slides) => update({ slides })}
            />
          </section>
          <section className="panel grid gap-4 p-4">
            <h2 className="text-lg khmer-safe">{t("lpMotion")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                label={t("lpAutoplay")}
                error={invalid("autoplaySeconds") && t("lpAutoplayBad")}
              >
                {(control) => (
                  <Input
                    type="number"
                    min={2}
                    max={60}
                    value={draft.autoplaySeconds || ""}
                    onChange={(event) =>
                      update({ autoplaySeconds: Number(event.target.value) })
                    }
                    {...control}
                  />
                )}
              </FormField>
              <FormField
                label={t("lpTransition")}
                error={invalid("transitionMs") && t("lpTransitionBad")}
              >
                {(control) => (
                  <Input
                    type="number"
                    min={0}
                    max={3000}
                    step={100}
                    value={draft.transitionMs}
                    onChange={(event) =>
                      update({ transitionMs: Number(event.target.value) })
                    }
                    {...control}
                  />
                )}
              </FormField>
            </div>
          </section>
          <section className="panel grid gap-4 p-4">
            <h2 className="text-lg khmer-safe">{t("lpBranding")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {logoFields.map(([field, label, tone]) => (
                <div key={field} className="grid content-start gap-2">
                  <ImagePicker
                    label={t(label)}
                    onPick={([image]) => update({ [field]: image })}
                  >
                    {draft[field] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={draft[field]}
                        alt=""
                        className={`h-12 max-w-full rounded object-contain p-1 ${tone}`}
                      />
                    )}
                  </ImagePicker>
                  {draft[field] && (
                    <Button
                      className="btn-sm justify-self-start"
                      onClick={() => update({ [field]: null })}
                    >
                      {t("lpLogoRemove")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-sm text-secondary-text khmer-safe">
              {t("lpLogoHint")}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {colorFields.map(([field, label, problem]) => (
                <FormField
                  key={field}
                  label={t(label)}
                  error={invalid("colors." + field) && t(problem)}
                >
                  {(control) => (
                    <input
                      type="color"
                      className="h-11 w-full cursor-pointer rounded-lg border border-base-300 bg-base-100 p-1"
                      value={draft.colors[field]}
                      onChange={(event) =>
                        update({
                          colors: {
                            ...draft.colors,
                            [field]: event.target.value,
                          },
                        })
                      }
                      {...control}
                    />
                  )}
                </FormField>
              ))}
            </div>
          </section>
          <section className="panel grid gap-4 p-4">
            <h2 className="text-lg khmer-safe">{t("lpFormSection")}</h2>
            <LocalizedField
              label={t("lpHeading")}
              value={draft.heading}
              maxLength={40}
              invalid={invalid("heading.en")}
              onChange={(heading) => update({ heading })}
            />
            <LocalizedField
              label={t("lpSubtitle")}
              value={draft.subtitle}
              maxLength={100}
              invalid={invalid("subtitle.en")}
              onChange={(subtitle) => update({ subtitle })}
            />
            {toggles.map(([field, label]) => (
              <label
                key={field}
                className="flex items-center gap-3 font-normal khmer-safe"
              >
                <input
                  type="checkbox"
                  className="toggle toggle-primary toggle-sm"
                  checked={draft[field]}
                  onChange={(event) =>
                    update({ [field]: event.target.checked })
                  }
                />
                {t("lpShowButton", { label: t(label) })}
              </label>
            ))}
          </section>
        </div>
      </fieldset>
    </div>
  );
}
