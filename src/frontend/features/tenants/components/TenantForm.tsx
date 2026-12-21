import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { useTranslations } from "next-intl";
import { tenantSchema, type TenantInput } from "@/shared/schemas/tenant.schema";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Button } from "@/frontend/components/ui/Button";
import { Alert } from "@/frontend/components/ui/Alert";
import { useUpdateTenant } from "../hooks/useUpdateTenant";
import { useCreateTenant } from "../hooks/useCreateTenant";
import type { TenantAssignment } from "../types/tenant.types";

export function TenantForm({
  row,
  onClose,
}: {
  row: TenantAssignment;
  onClose: () => void;
}) {
  const t = useTranslations();
  const create = useCreateTenant(row);
  const update = useUpdateTenant(row);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TenantInput>({
    defaultValues: { tenant: row.tenant },
    resolver: zodResolver(tenantSchema),
  });
  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={handleSubmit(async ({ tenant }) => {
        try {
          await (row.tenant ? update : create).mutateAsync(tenant);
          onClose();
        } catch {
          setError("root", { message: t("failed") });
        }
      })}
    >
      <FormField label={t("tenant")} error={errors.tenant && t("fieldTenant")}>
        {(control) => (
          <Input
            required
            maxLength={80}
            autoComplete="off"
            {...control}
            {...register("tenant")}
          />
        )}
      </FormField>
      {errors.root && <Alert>{t("failed")}</Alert>}
      <Button type="submit" className="btn-primary" disabled={isSubmitting}>
        {t("save")}
      </Button>
    </form>
  );
}
