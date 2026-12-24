"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Rental } from "@/shared/schemas/room.schema";
import {
  tenantProfileSchema,
  type TenantProfileInput,
} from "@/shared/schemas/tenant-profile.schema";
import type { TenantProfile } from "@/shared/types/tenant-profile.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { saveTenantProfile } from "../api/registration.api";
import { rentalsKey } from "../hooks/useTenants";
import type { TenantAssignment } from "../types/tenant.types";
import { PersonFields } from "./PersonFields";
import { PhotoField } from "./PhotoField";
import { photoUrl } from "./TenantPhoto";

const failures: Record<string, string> = {
  "HTTP 403": "tenEditDenied",
  "HTTP 404": "tenEditDenied",
  "HTTP 409": "tenEditConflict",
};

// The create form's personal details for a tenant already living in a room.
// Rent and other terms are changed on the contract.
export function TenantEditForm({
  row,
  profile,
  back,
}: {
  row: TenantAssignment;
  // Null in demo mode, where only the name exists.
  profile: TenantProfile | null;
  back: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const client = useQueryClient();
  const identity = profile?.identity;
  const [photo, setPhoto] = useState<File | null>(null);
  const { register, control, handleSubmit, setValue } =
    useForm<TenantProfileInput>({
      resolver: zodResolver(tenantProfileSchema),
      defaultValues: {
        name: row.tenant,
        nameKm: profile?.nameKm ?? "",
        language: profile?.language ?? "both",
        phone: profile?.phone ?? "",
        email: profile?.email ?? "",
        birthDate: profile?.birthDate ?? "",
        gender: profile?.gender ?? "",
        emergency: profile?.emergency ?? {
          name: "",
          relationship: "",
          phone: "",
        },
        idNumber: "",
        removePhoto: false,
        version: profile?.version ?? "demo",
      },
    });
  const removed = useWatch({ control, name: "removePhoto" });
  const save = useMutation({
    mutationFn: async (input: TenantProfileInput) => {
      if (profile) await saveTenantProfile(row.id, input, photo);
    },
    onSuccess: (_result, input) => {
      client.setQueryData<Rental[]>(rentalsKey, (rows) =>
        rows?.map((item) =>
          item.id === row.id ? { ...item, tenant: input.name } : item,
        ),
      );
      router.replace(back);
      if (profile) router.refresh();
    },
  });
  return (
    <form
      noValidate
      className="panel"
      onSubmit={handleSubmit((input) => save.mutate(input))}
    >
      <PhotoField
        file={photo}
        saved={
          profile?.hasPhoto && !removed
            ? photoUrl(profile.tenantId, profile.version)
            : null
        }
        onChange={(file) => {
          setPhoto(file);
          setValue("removePhoto", false);
        }}
        onRemove={() => {
          setPhoto(null);
          // The first click drops a new choice, the next one the saved photo.
          if (!photo) setValue("removePhoto", true);
        }}
      />
      <PersonFields
        register={register}
        control={control}
        birthDate={!!identity || !profile}
        hasEmergency={!!profile?.emergency.name}
      >
        {(identity || !profile) && (
          <FormField
            label={t("tenIdNumber")}
            hint={
              identity?.idMasked
                ? t("conIdKeep", { id: identity.idMasked })
                : undefined
            }
          >
            {(field) => (
              <Input
                maxLength={40}
                autoComplete="off"
                {...field}
                {...register("idNumber")}
              />
            )}
          </FormField>
        )}
      </PersonFields>

      {identity && (
        <p className="border-t border-base-300 p-4 text-sm text-secondary-text khmer-safe sm:px-8">
          {t("tenTermsNote")}{" "}
          <Link
            className="link text-primary-text"
            href={`/${locale}/contracts/${encodeURIComponent(identity.contractId)}`}
          >
            {t("conDetails")}
          </Link>
        </p>
      )}
      {save.error && (
        <div className="px-4 pb-4 sm:px-8">
          <Alert>{t(failures[save.error.message] ?? "failed")}</Alert>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-3 rounded-b-xl border-t border-base-300 bg-base-200/50 p-4 sm:px-8 sm:py-6">
        <Link className="btn border-base-300 bg-base-100" href={back}>
          {t("cancel")}
        </Link>
        <Button
          type="submit"
          className="btn-primary"
          disabled={save.isPending || save.isSuccess}
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
