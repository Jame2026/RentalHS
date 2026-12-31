import { useTranslations } from "next-intl";
import type { PropertyDetail } from "@/shared/types/property.types";
import { formatRate, waterUnit } from "@/shared/utils/contract-rate";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import {
  ContractCard,
  Facts,
  type Fact,
} from "../../contracts/components/ContractCard";

const fees = [
  "trashFee",
  "wifiFee",
  "motorbikeFee",
  "carFee",
  "commonFee",
] as const;

// "2.5" -> "$2.50". The values are the form's own text.
function money(value: string, currency: "USD" | "KHR") {
  const [whole, fraction = ""] = value.split(".");
  return formatLedgerMoney(
    currency === "USD" ? whole + fraction.padEnd(2, "0") : whole,
    currency,
  );
}

// Who to call, what is charged by default, and the house rules.
export function ProfileCards({ property }: { property: PropertyDetail }) {
  const t = useTranslations();
  const { profile } = property;
  const { billing } = profile;
  const phone = (value: string) =>
    value ? (
      <a
        className="link link-primary text-primary-text"
        href={`tel:${value.replace(/[^+\d]/g, "")}`}
      >
        {value}
      </a>
    ) : (
      "—"
    );
  const contacts: Fact[] = [
    // Only users who may read contracts get the owner's details.
    ...(billing
      ? ([
          [t("propOwnerName"), profile.ownerName || "—"],
          [t("propOwnerPhone"), phone(profile.ownerPhone)],
          [t("propOwnerEmail"), profile.ownerEmail || "—"],
          ...(profile.ownerTelegram
            ? ([[t("propOwnerTelegram"), profile.ownerTelegram]] as Fact[])
            : []),
          ...(profile.ownerSex
            ? ([[t("propOwnerSex"), t("regGender_" + profile.ownerSex)]] as Fact[])
            : []),
          ...(profile.ownerYear
            ? ([[t("propOwnerYear"), profile.ownerYear]] as Fact[])
            : []),
          ...(profile.ownerNationalId
            ? ([[t("propOwnerNationalId"), profile.ownerNationalId]] as Fact[])
            : []),
          ...(profile.ownerAddress
            ? ([[t("propOwnerAddress"), profile.ownerAddress]] as Fact[])
            : []),
        ] as Fact[])
      : []),
    [t("propManagerName"), profile.managerName || "—"],
    [t("propManagerPhone"), phone(profile.managerPhone)],
    [t("propManagerEmail"), profile.managerEmail || "—"],
    [t("propEmergency"), phone(profile.emergencyContact)],
  ];
  const terms: Fact[] = [];
  if (billing) {
    const { currency } = billing;
    const late = billing.lateFeeType;
    let lateFee = t("propLateFee_" + late);
    if (late === "fixed" || late === "percentage")
      lateFee = t("propLateFeeAfter", {
        fee:
          late === "fixed"
            ? money(billing.lateFeeValue, currency)
            : billing.lateFeeValue + "%",
        days: billing.graceDays || "0",
      });
    const rate = (unitPrice: string, unit: string) =>
      unitPrice ? formatRate({ unitPrice, currency }, unit) : "—";
    terms.push(
      [t("propElectricityRate"), rate(billing.electricityRate, "kWh")],
      [
        t("propWaterRate"),
        rate(billing.waterRate, waterUnit({ basis: billing.waterBasis }, t)),
      ],
      ...fees
        .filter((name) => billing[name])
        .map((name): Fact => [
          t("propFee_" + name),
          money(billing[name], currency),
        ]),
      [
        t("propDueDay"),
        billing.dueDay ? t("conDueEvery", { day: billing.dueDay }) : "—",
      ],
      [t("propLateFee"), lateFee],
      [
        t("propDepositMonths"),
        billing.depositMonths
          ? t("propMonths", { months: billing.depositMonths })
          : "—",
      ],
    );
    const account = [
      billing.bankName,
      billing.accountName,
      billing.accountNumber,
    ].filter(Boolean);
    if (account.length) terms.push([t("propPayment"), account.join(" · ")]);
  }
  const allowed = (value: boolean) =>
    t(value ? "propAllowed" : "propNotAllowed");
  const rules: Fact[] = [
    [t("propCurfew"), profile.curfew || t("propNoCurfew")],
    [t("propPets"), allowed(profile.petsAllowed)],
    [t("propSmoking"), allowed(profile.smokingAllowed)],
  ];
  const body = "border-t border-base-300 p-4 sm:px-5";
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2 ${billing ? "xl:grid-cols-3" : ""}`}
    >
      {billing && (
        <ContractCard title={t("propTerms")} subtitle={t("propTermsNote")}>
          <div className={body}>
            <Facts rows={terms} />
            {billing.paymentNote && (
              <p className="mt-3 text-sm break-words whitespace-pre-line text-secondary-text khmer-safe">
                {billing.paymentNote}
              </p>
            )}
          </div>
        </ContractCard>
      )}
      <ContractCard title={t("propContacts")}>
        <div className={body}>
          <Facts rows={contacts} />
        </div>
      </ContractCard>
      <ContractCard title={t("propPanelRules")}>
        <div className={body}>
          {profile.amenities.length > 0 && (
            <ul
              aria-label={t("propAmenities")}
              className="mb-3 flex flex-wrap gap-2"
            >
              {profile.amenities.map((key) => (
                <li
                  key={key}
                  className="rounded-full bg-tint-primary px-3 py-1 text-sm text-primary-text khmer-safe"
                >
                  {t("propAmenity_" + key)}
                </li>
              ))}
            </ul>
          )}
          <Facts rows={rules} />
          {profile.houseRules && (
            <>
              <h3 className="mt-3 text-sm font-semibold khmer-safe">
                {t("propHouseRules")}
              </h3>
              <p className="mt-1 text-sm break-words whitespace-pre-line text-secondary-text khmer-safe">
                {profile.houseRules}
              </p>
            </>
          )}
        </div>
      </ContractCard>
    </div>
  );
}
