import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { roomSchema, type Rental } from "@/shared/schemas/room.schema";
import { Modal } from "../../components/ui/Modal";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { Alert } from "../../components/ui/Alert";
import { useAuth } from "../../hooks/useAuth";
import { apiClient } from "../../lib/api-client";
import { rentalsKey } from "../tenants";
export function UnitForm({
  rows,
  onClose,
  onSaved,
}: {
  rows: Rental[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const { demo } = useAuth();
  const client = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Omit<Rental, "id">>({ resolver: zodResolver(roomSchema) });
  return (
    <Modal
      title={t("add")}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <form
        className="grid gap-5"
        onSubmit={handleSubmit(async (values) => {
          try {
            if (rows.some((r) => r.unit === values.unit)) throw Error();
            const row: Rental = demo
              ? { ...values, id: crypto.randomUUID() }
              : await (await apiClient("/api/v1/rooms", values)).json();
            client.setQueryData<Rental[]>(rentalsKey, (previous) => [
              row,
              ...(previous ?? []),
            ]);
            onSaved();
          } catch {
            setError("root", { message: t("error") });
          }
        })}
      >
        <label>
          {t("unit")}
          <Input
            className="mt-2"
            required
            maxLength={32}
            {...register("unit")}
          />
        </label>
        <label>
          {t("tenant")}
          <Input
            className="mt-2"
            placeholder={t("optional")}
            maxLength={80}
            {...register("tenant")}
          />
        </label>
        <label>
          {t("income")} (USD)
          <Input
            className="mt-2"
            type="number"
            required
            min={1}
            max={1000000}
            {...register("rent", { valueAsNumber: true })}
          />
        </label>
        {!!Object.keys(errors).length && <Alert>{t("error")}</Alert>}
        <div className="flex justify-end gap-3">
          <Button disabled={isSubmitting} onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" className="btn-primary" disabled={isSubmitting}>
            {t("save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
