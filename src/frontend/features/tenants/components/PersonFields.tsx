import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  Controller,
  useFormState,
  type Control,
  type FieldValues,
  type Path,
  type UseFormRegister,
} from "react-hook-form";
import { documentLanguages, genders } from "@/shared/schemas/tenant-registration.schema";
import { localDate } from "@/shared/utils/date";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { IdentificationIcon, MinusIcon, PlusIcon } from "@/frontend/lib/icons";

export const pair = "grid gap-x-6 gap-y-5 sm:grid-cols-2";
const required = "after:text-error-text after:content-['_*']";

type PersonForm = FieldValues & {
  name: string;
  nameKm?: string;
  language?: string;
  phone: string;
  email: string;
  gender: string;
  birthDate: string;
  emergency: { name: string; relationship: string; phone: string };
};

// The tenant's personal details, the same when creating and editing.
export function PersonFields<T extends PersonForm, Output>({
  register,
  control,
  phoneRequired = false,
  birthDate = true,
  hasEmergency = false,
  children,
}: {
  register: UseFormRegister<T>;
  control: Control<T, unknown, Output>;
  phoneRequired?: boolean;
  // Hidden from users who may not see it.
  birthDate?: boolean;
  hasEmergency?: boolean;
  // More fields for the same grid.
  children?: ReactNode;
}) {
  const t = useTranslations();
  const { errors } = useFormState({ control });
  const [open, setOpen] = useState(hasEmergency);
  const field = (name: string) => register(name as Path<T>);
  const emergencyErrors = errors.emergency as
    Partial<Record<"name" | "phone", unknown>> | undefined;
  const expanded = open || !!emergencyErrors;
  return (
    <>
      <div className={`${pair} xl:grid-cols-3 p-4 sm:px-8 sm:py-6`}>
        <FormField
          label={<span className={required}>{t("regName")}</span>}
          error={!!errors.name && t("fieldTenant")}
        >
          {(props) => (
            <Input
              required
              maxLength={80}
              autoComplete="off"
              placeholder="Sok Dara"
              {...props}
              {...field("name")}
            />
          )}
        </FormField>
        <FormField label={t("regNameKm")}>
          {(props) => (
            <Input
              maxLength={80}
              autoComplete="off"
              placeholder="សុខ ដារ៉ា"
              {...props}
              {...field("nameKm")}
            />
          )}
        </FormField>
        <FormField label={t("regLanguage")}>
          {(props) => (
            <Select className="w-full" {...props} {...field("language")}>
              {documentLanguages.map((value) => (
                <option key={value} value={value}>
                  {t("regLanguage_" + value)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          label={
            <span className={phoneRequired ? required : ""}>
              {t("regPhone")}
            </span>
          }
          error={!!errors.phone && t("fieldPhone")}
        >
          {(props) => (
            <Input
              type="tel"
              required={phoneRequired}
              maxLength={20}
              autoComplete="off"
              placeholder="012 345 678"
              {...props}
              {...field("phone")}
            />
          )}
        </FormField>
        <FormField label={t("regGender")}>
          {(props) => (
            <Select className="w-full" {...props} {...field("gender")}>
              <option value="">{t("regGenderSelect")}</option>
              {genders.map((value) => (
                <option key={value} value={value}>
                  {t("regGender_" + value)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {birthDate && (
          <FormField
            label={t("regBirthDate")}
            error={!!errors.birthDate && t("fieldBirthDate")}
          >
            {(props) => (
              <Controller
                control={control}
                name={"birthDate" as Path<T>}
                render={({ field: { value, onChange } }) => (
                  <DateSelect
                    id={props.id}
                    value={typeof value === "string" ? value : ""}
                    onChange={onChange}
                    minYear={1900}
                    maxYear={Number(localDate().slice(0, 4))}
                    yearOrder="desc"
                  />
                )}
              />
            )}
          </FormField>
        )}
        <FormField
          label={t("regEmail")}
          error={!!errors.email && t("fieldEmail")}
        >
          {(props) => (
            <Input
              type="email"
              maxLength={254}
              autoComplete="off"
              placeholder="name@example.com"
              {...props}
              {...field("email")}
            />
          )}
        </FormField>
        {children}
      </div>
      <div className="border-t border-base-300">
        <button
          type="button"
          aria-expanded={expanded}
          className="flex min-h-16 w-full items-center gap-3 px-4 text-left sm:px-8"
          onClick={() => setOpen(!expanded)}
        >
          <IdentificationIcon
            aria-hidden="true"
            className="size-5 text-primary-text"
          />
          <span className="font-medium khmer-safe">{t("regEmergency")}</span>
          <span className="text-sm text-secondary-text khmer-safe">
            {t("regOptional")}
          </span>
          {expanded ? (
            <MinusIcon aria-hidden="true" className="ml-auto size-5" />
          ) : (
            <PlusIcon aria-hidden="true" className="ml-auto size-5" />
          )}
        </button>
        {expanded && (
          <div className={`${pair} xl:grid-cols-3 px-4 pb-6 sm:px-8`}>
            <FormField
              label={t("regEmergencyName")}
              error={!!emergencyErrors?.name && t("fieldEmergencyName")}
            >
              {(props) => (
                <Input
                  maxLength={80}
                  autoComplete="off"
                  {...props}
                  {...field("emergency.name")}
                />
              )}
            </FormField>
            <FormField
              label={t("regEmergencyPhone")}
              error={!!emergencyErrors?.phone && t("fieldPhone")}
            >
              {(props) => (
                <Input
                  type="tel"
                  maxLength={20}
                  autoComplete="off"
                  {...props}
                  {...field("emergency.phone")}
                />
              )}
            </FormField>
            <FormField label={t("regEmergencyRelationship")}>
              {(props) => (
                <Input
                  maxLength={40}
                  autoComplete="off"
                  {...props}
                  {...field("emergency.relationship")}
                />
              )}
            </FormField>
          </div>
        )}
      </div>
    </>
  );
}
