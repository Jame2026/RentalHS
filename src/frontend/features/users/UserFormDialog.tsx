"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import {
  maxUserPhotoBytes,
  roleChangeReasons,
  userInputSchema,
  userPhotoTypes,
  userUpdateSchema,
  type AdminType,
  type UserRow,
  type UserSaveResult,
} from "@/shared/schemas/user-admin.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { UserAvatar } from "./UserAvatar";
import { callUsers, errorMessage } from "./userApi";

type Field = "name" | "email" | "role" | "phone";
const fieldErrors: Record<Field, string> = {
  name: "usrFieldName",
  email: "usrFieldEmail",
  role: "usrErrGeneric",
  phone: "usrFieldPhone",
};

/**
 * Adds an administrator, who then sets their own password from an emailed
 * invitation, or edits one. Passwords are never typed here.
 */
export function UserFormDialog({
  user,
  roles,
  self,
  onClose,
  onSaved,
}: {
  user: UserRow | null;
  roles: AdminType[];
  self: boolean;
  onClose: () => void;
  onSaved: (result: UserSaveResult, email: string) => void;
}) {
  const t = useTranslations();
  const [values, setValues] = useState<Record<Field, string>>({
    name: user?.name ?? "",
    email: user?.email ?? "",
    // Empty is an account without a role.
    role: user ? (user.role ?? "") : (roles.at(-1) ?? "staff"),
    phone: user?.phone ?? "",
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [reason, setReason] = useState("");
  const [removePhoto, setRemovePhoto] = useState(false);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // An owner editing themselves, or a role this administrator cannot give.
  const options: string[] = roles;
  const initialRole = user ? (user.role ?? "") : values.role;
  const changingRole = !!user && values.role !== initialRole;
  const roleOptions = options.includes(initialRole)
    ? options
    : [initialRole, ...options];
  const roleLocked =
    self ||
    user?.roleFixed ||
    (initialRole !== "" && !options.includes(initialRole));

  // A local address for the chosen file, released when it changes.
  const preview = useMemo(
    () => (photo ? URL.createObjectURL(photo) : null),
    [photo],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const set = (field: Field) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }));

  function choosePhoto(file: File | undefined) {
    setError("");
    if (!file) return setPhoto(null);
    if (
      !(userPhotoTypes as readonly string[]).includes(file.type) ||
      file.size > maxUserPhotoBytes
    ) {
      setPhoto(null);
      setError("usrErrPhoto");
      return;
    }
    setPhoto(file);
    setRemovePhoto(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = user
      ? userUpdateSchema.safeParse({
          ...values,
          role: values.role || null,
          reason: changingRole ? reason : undefined,
        })
      : userInputSchema.safeParse(values);
    if (!parsed.success) {
      setInvalid(new Set(parsed.error.issues.map((i) => String(i.path[0]))));
      return;
    }
    setInvalid(new Set());
    setError("");
    setBusy(true);
    const data = user
      ? { ...parsed.data, removePhoto: removePhoto || undefined }
      : parsed.data;
    let body: BodyInit = JSON.stringify(data);
    const headers: HeadersInit = {};
    if (photo) {
      const form = new FormData();
      form.set("data", body);
      form.set("photo", photo);
      body = form;
    } else headers["Content-Type"] = "application/json";
    try {
      const result = await callUsers<UserSaveResult>(
        user ? "/" + user.id : "",
        { method: user ? "PATCH" : "POST", headers, body },
      );
      onSaved(result, parsed.data.email);
    } catch (failure) {
      const demoted =
        user?.role === "super_admin" && parsed.data.role !== "super_admin";
      setError(
        errorMessage(
          failure,
          demoted ? "usrErrLastSuper" : "usrErrEmailTaken",
          photo ? "usrErrPhoto" : "usrErrGeneric",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  const errorOf = (field: Field) => invalid.has(field) && t(fieldErrors[field]);
  return (
    <Modal title={t(user ? "usrFormEdit" : "usrFormAdd")} onClose={onClose}>
      <form className="grid gap-4" noValidate onSubmit={submit}>
        {error && <Alert>{t(error)}</Alert>}
        <FormField label={t("usrFullName")} error={errorOf("name")}>
          {(control) => (
            <Input
              {...control}
              value={values.name}
              onChange={(e) => set("name")(e.target.value)}
              autoComplete="off"
              maxLength={120}
              required
            />
          )}
        </FormField>
        <FormField
          label={t("usrEmail")}
          error={errorOf("email")}
          hint={user ? t("usrEmailChangeNote") : undefined}
        >
          {(control) => (
            <Input
              {...control}
              type="email"
              value={values.email}
              onChange={(e) => set("email")(e.target.value)}
              autoComplete="off"
              maxLength={254}
              required
            />
          )}
        </FormField>
        <FormField
          label={t("usrRole")}
          hint={
            self
              ? t("usrOwnRole")
              : user?.roleFixed
                ? t("usrOtherBusinessRole")
                : undefined
          }
        >
          {(control) => (
            <Select
              {...control}
              value={values.role}
              disabled={roleLocked}
              onChange={(e) => {
                setReason("");
                set("role")(e.target.value);
              }}
            >
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {t("usrRole_" + (role || "none"))}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {changingRole && (
          <FormField
            label={t("usrRoleReason")}
            error={invalid.has("reason") && !reason && t("usrChooseReason")}
          >
            {(control) => (
              <Select
                {...control}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                <option value="">{t("usrChooseReason")}</option>
                {roleChangeReasons.map((code) => (
                  <option key={code} value={code}>
                    {t("activityReason_" + code)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        )}
        <FormField label={t("usrPhone")} error={errorOf("phone")}>
          {(control) => (
            <Input
              {...control}
              type="tel"
              value={values.phone}
              onChange={(e) => set("phone")(e.target.value)}
              autoComplete="off"
              maxLength={30}
            />
          )}
        </FormField>
        <FormField label={t("usrPhoto")} hint={t("usrPhotoHint")}>
          {(control) => (
            <div className="flex items-center gap-3">
              {preview ? (
                // A local preview of the chosen file.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt=""
                  className="size-12 rounded-full object-cover"
                />
              ) : (
                user &&
                !removePhoto && (
                  <UserAvatar user={{ ...user, ...values }} size="size-12" />
                )
              )}
              <input
                {...control}
                type="file"
                accept="image/jpeg,image/png"
                className="file-input file-input-sm min-w-0 flex-1"
                onChange={(e) => choosePhoto(e.target.files?.[0])}
              />
            </div>
          )}
        </FormField>
        {user?.hasPhoto && !photo && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="checkbox checkbox-sm"
              checked={removePhoto}
              onChange={(e) => setRemovePhoto(e.target.checked)}
            />
            {t("usrRemovePhoto")}
          </label>
        )}
        {!user && (
          <p className="text-sm text-secondary-text khmer-safe">
            {t("usrInviteNote")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button disabled={busy} onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={busy} className="btn-primary">
            {busy && <span className="loading loading-spinner loading-sm" />}
            {t(user ? "save" : "usrAdd")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
