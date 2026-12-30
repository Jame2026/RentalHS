"use client";
import { Battambang, Moul } from "next/font/google";
import type { AgreementSnapshot } from "@/shared/types/agreement.types";
import {
  fillClauseBlanks,
  renderAgreementParts,
  type AgreementFieldValues,
  type AgreementLanguage,
} from "@/shared/utils/agreement-template";
import { toKhmerNumber } from "@/shared/utils/khmer-number";

const moul = Moul({
  subsets: ["khmer"],
  weight: "400",
  display: "swap",
});

const battambang = Battambang({
  subsets: ["khmer"],
  weight: ["400", "700"],
  display: "swap",
});

export type AgreementPreviewMode = "sample" | "blank";

function blankWidth(key: string) {
  if (key.includes("address")) return "........................";
  if (key.includes("id") || key.includes("phone")) return "................";
  if (key.includes("name") || key.includes("date")) return "..............";
  return "........";
}

function RenderedText({
  text,
  values,
  mode,
}: {
  text: string;
  values: AgreementFieldValues;
  mode: AgreementPreviewMode;
}) {
  const parts = renderAgreementParts(text, values);
  return (
    <>
      {parts.map((part, index) => {
        if (part.type === "text") return <span key={index}>{part.value}</span>;
        if (mode === "blank" || part.empty) {
          return (
            <span key={index} className="tracking-tight text-slate-700">
              {blankWidth(part.key)}
            </span>
          );
        }
        return <span key={index}>{part.value}</span>;
      })}
    </>
  );
}

export function AgreementPreview({
  snapshot,
  values,
  mode,
  language = "km",
  activeClauseId,
  className = "",
}: {
  snapshot: AgreementSnapshot;
  values: AgreementFieldValues;
  mode: AgreementPreviewMode;
  language?: AgreementLanguage;
  activeClauseId?: string | null;
  className?: string;
}) {
  const isEn = language === "en";
  const enabledClauses = snapshot.clauses.filter((clause) => clause.enabled);
  const landlordName =
    mode === "blank"
      ? "........................"
      : String(values.a_name ?? "") || "........................";
  const tenantName =
    mode === "blank"
      ? "........................"
      : String(values.tenant_name ?? "") || "........................";

  return (
    <article
      lang={language}
      className={`${isEn ? "font-sans" : battambang.className} mx-auto w-full max-w-[210mm] rounded-lg border border-base-300 bg-white px-8 py-10 text-[13.5px] leading-[1.95] text-slate-900 shadow-sm sm:px-14 sm:py-12 ${className}`}
    >
      <header className="mb-6 text-center">
        <p
          className={`${isEn ? "font-semibold tracking-wide uppercase" : moul.className} text-[19px] leading-[2] text-slate-900`}
        >
          {isEn ? "Kingdom of Cambodia" : "ព្រះរាជាណាចក្រកម្ពុជា"}
        </p>
        <p
          className={`${isEn ? "font-medium tracking-wide" : moul.className} text-[17px] leading-[2] text-slate-900`}
        >
          {isEn ? "Nation Religion King" : "ជាតិ សាសនា ព្រះមហាក្សត្រ"}
        </p>
        <div aria-hidden="true" className="mx-auto mt-1 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/khmer-divider.png"
            alt=""
            className="h-5 w-auto object-contain"
          />
        </div>
        <h2
          className={`${isEn ? "font-bold uppercase tracking-wide" : moul.className} mt-4 inline-block border-b border-slate-900 pb-0.5 text-[15px] leading-[1.9] text-slate-900`}
        >
          {isEn ? "Room Rental Agreement" : "កិច្ចព្រមព្រៀងជួលបន្ទប់"}
        </h2>
      </header>

      {snapshot.openingParagraph.trim() && (
        <div className="mb-4 space-y-2 whitespace-pre-line text-justify">
          {snapshot.openingParagraph
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line, i) => (
              <p key={i} className="indent-8">
                <RenderedText text={line} values={values} mode={mode} />
              </p>
            ))}
        </div>
      )}

      <div className="mb-5 text-center leading-[1.9]">
        <p className="font-bold underline underline-offset-4">
          {isEn
            ? "Both parties agree to enter into this room rental agreement"
            : "ភាគីទាំងពីរបានព្រមព្រៀងគ្នាក្នុងការចុះកិច្ចសន្យាជួលបន្ទប់"}
        </p>
        <p className="font-bold underline underline-offset-4">
          {isEn
            ? "under the following terms and conditions:"
            : "ដោយគោរពតាមលក្ខខណ្ឌដូចខាងក្រោម៖"}
        </p>
      </div>

      <ol className="space-y-3">
        {enabledClauses.map((clause, index) => (
          <li
            key={clause.id}
            className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2"
          >
            <span className="whitespace-nowrap font-bold underline underline-offset-4 text-slate-900">
              {isEn
                ? `Clause ${index + 1} :`
                : `ប្រការ ${toKhmerNumber(index + 1)} ៖`}
            </span>
            <span className="whitespace-pre-line text-justify">
              <RenderedText
                text={
                  mode === "blank"
                    ? clause.text
                    : fillClauseBlanks(
                        clause.text,
                        clause.id,
                        snapshot.customValues,
                      )
                }
                values={values}
                mode={mode}
              />
            </span>
          </li>
        ))}
      </ol>

      <footer className="mt-10 space-y-8">
        <div className="text-sm leading-[1.9]">
          <p className="font-bold">
            {isEn ? "Copies issued to:" : "កិច្ចសន្យានេះជូន"}
          </p>
          <p className="pl-2">
            {isEn ? "- Party “A”: 1 copy" : "- ភាគី “ក” ១ច្បាប់"}
          </p>
          <p className="pl-2">
            {isEn ? "- Party “B”: 1 copy" : "- ភាគី “ខ” ១ច្បាប់"}
          </p>
        </div>
        {snapshot.signatureLine.trim() && (
          <p className="text-right">
            <RenderedText
              text={snapshot.signatureLine}
              values={values}
              mode={mode}
            />
          </p>
        )}
        <div className="grid grid-cols-3 gap-4 pt-2 text-center">
          <div>
            <p className="font-bold">
              {isEn ? "Party “A” Thumbprint" : "ស្នាមមេដៃភាគី “ក”"}
            </p>
            <div className="h-20" />
            <p className="text-slate-700">{landlordName}</p>
          </div>
          <div>
            <p className="font-bold">
              {isEn ? "Witness Thumbprint" : "ស្នាមមេដៃសាក្សី"}
            </p>
            <div className="h-20" />
          </div>
          <div>
            <p className="font-bold">
              {isEn ? "Party “B” Thumbprint" : "ស្នាមមេដៃភាគី “ខ”"}
            </p>
            <div className="h-20" />
            <p className="text-slate-700">{tenantName}</p>
          </div>
        </div>
      </footer>
    </article>
  );
}
