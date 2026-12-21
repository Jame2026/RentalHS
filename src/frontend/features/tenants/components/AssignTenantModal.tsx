"use client";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { tenantAssignmentSchema } from "@/shared/schemas/tenant.schema";
import { Modal } from "@/frontend/components/ui/Modal";
import { FormField } from "@/frontend/components/ui/FormField";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { Alert } from "@/frontend/components/ui/Alert";
import { useAuth } from "@/frontend/hooks/useAuth";
import { useAssignTenant } from "../hooks/useAssignTenant";
import type { TenantAssignment } from "../types/tenant.types";

type Values = { id: string; tenant: string };

// "tenant" starts from the person, "room" from the vacancy. Both create the
// same assignment through the scoped tenants API.
export function AssignTenantModal({
  mode,
  rows,
  onClose,
}: {
  mode: "tenant" | "room";
  rows: TenantAssignment[];
  onClose: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { demo } = useAuth();
  const assign = useAssignTenant();
  const vacant = rows.filter((row) => !row.tenant);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: { id: vacant[0]?.id ?? "", tenant: "" },
    resolver: zodResolver(tenantAssignmentSchema),
  });
  const room = (
    <FormField key="room" label={t("unit")} error={errors.id && t("fieldRoom")}>
      {(control) => (
        <Select className="w-full" {...control} {...register("id")}>
          {vacant.map((row) => (
            <option key={row.id} value={row.id}>
              {row.unit}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
  const tenant = (
    <FormField
      key="tenant"
      label={t("tenant")}
      error={errors.tenant && t("fieldTenant")}
    >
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
  );
  return (
    <Modal
      title={t(mode === "tenant" ? "addTenantAction" : "assignRoom")}
      onClose={onClose}
    >
      {vacant.length ? (
        <form
          className="grid gap-4"
          noValidate
          onSubmit={handleSubmit(async ({ id, tenant: name }) => {
            const row = vacant.find((r) => r.id === id);
            try {
              if (!row) throw new Error("Unknown room");
              await assign.mutateAsync({ row, name });
              if (!demo) router.refresh();
              onClose();
            } catch {
              setError("root", { message: t("failed") });
            }
          })}
        >
          {mode === "tenant" ? [tenant, room] : [room, tenant]}
          {errors.root && <Alert>{t("failed")}</Alert>}
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>{t("cancel")}</Button>
            <Button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting}
            >
              {t("save")}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <Alert>{t("noVacancy")}</Alert>
          <div className="flex justify-end">
            <Button onClick={onClose}>{t("close")}</Button>
          </div>
        </>
      )}
    </Modal>
  );
}
