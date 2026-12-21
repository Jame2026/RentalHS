import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { TenantRegistrationInput } from "@/shared/schemas/tenant-registration.schema";
import type { RegistrationRoom } from "@/shared/types/tenant-registration.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { usePreview } from "./PhotoField";
import { RegistrationSummary } from "./RegistrationSummary";
import { TenantPhoto } from "./TenantPhoto";

// Everything about to be saved, read once more before saving.
export function RegistrationReview({
  input,
  room,
  property,
  photo,
  savedPhoto,
}: {
  input: TenantRegistrationInput;
  room?: RegistrationRoom;
  property?: string;
  photo: File | null;
  savedPhoto: string | null;
}) {
  const t = useTranslations();
  const heading = useRef<HTMLHeadingElement>(null);
  const preview = usePreview(photo);
  useEffect(() => heading.current?.focus(), []);
  const { emergency } = input;
  const reading = (utility: "electricity" | "water") =>
    [
      t("regReading", { utility: t("ledgerType_" + utility) }),
      input[utility].value,
    ] as const;
  const rows: (readonly [string, string | undefined])[] = [
    [t("regPhone"), input.phone],
    [t("regGender"), input.gender && t("regGender_" + input.gender)],
    [t("regBirthDate"), input.birthDate && formatDayMonthYear(input.birthDate)],
    [t("regEmail"), input.email],
    [
      t("regEmergency"),
      [emergency.name, emergency.relationship, emergency.phone]
        .filter(Boolean)
        .join(" · "),
    ],
    [t("regRoom"), room?.unit ?? t("regRoomLater")],
    [t("regProperty"), room ? room.property : property],
  ];
  if (room)
    rows.push(
      [t("regStart"), formatDayMonthYear(input.startDate)],
      [t("regEnd"), input.endDate && formatDayMonthYear(input.endDate)],
      [t("regRent"), `${input.rent} ${input.currency}`],
      reading("electricity"),
      reading("water"),
      ...(["motorbikes", "cars"] as const).flatMap((name) =>
        /[1-9]/.test(input[name])
          ? [
              [
                t(name === "motorbikes" ? "conMotorbikes" : "conCars"),
                input[name],
              ] as const,
            ]
          : [],
      ),
    );
  return (
    <div className="grid gap-6 p-4 sm:p-8">
      <div className="flex items-center gap-5">
        <TenantPhoto src={preview ?? savedPhoto} />
        <div className="min-w-0">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-sm text-secondary-text outline-none khmer-safe"
          >
            {t("regReviewTitle")}
          </h2>
          <p className="text-xl font-semibold break-words khmer-safe">
            {input.name}
          </p>
        </div>
      </div>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-secondary-text khmer-safe">
                {label}
              </dt>
              <dd className="break-words khmer-safe">{value}</dd>
            </div>
          ))}
      </dl>
      {room?.canRecordMoney && (
        <RegistrationSummary
          currency={input.currency}
          rent={input.rent}
          fees={input.fees.map((fee) => fee.amount)}
          deposit={input.deposit}
          advance={input.advance}
        />
      )}
    </div>
  );
}
