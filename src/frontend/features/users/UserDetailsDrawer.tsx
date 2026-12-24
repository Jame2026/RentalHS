"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { UserDetail } from "@/shared/schemas/user-admin.schema";
import { formatDateTime } from "@/shared/utils/date";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { Drawer } from "@/frontend/components/ui/Drawer";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import { UserAvatar } from "./UserAvatar";
import { callUsers, errorMessage } from "./userApi";

// Profile, role, dates and recent entries from the activity log.
export function UserDetailsDrawer({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    callUsers<UserDetail>("/" + encodeURIComponent(id))
      .then((data) => live && setDetail(data))
      .catch(
        (failure) => live && setError(errorMessage(failure, "usrErrState")),
      );
    return () => {
      live = false;
    };
  }, [id]);
  const activityLabel = (action: string) => {
    const key = "usrAct_" + action.replaceAll(".", "_");
    return t.has(key) ? t(key) : action;
  };
  return (
    <Drawer title={t("usrDetails")} onClose={onClose}>
      {error && <Alert>{t(error)}</Alert>}
      {!detail && !error && (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-12 w-48" />
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      )}
      {detail && (
        <div className="grid gap-5">
          <div className="flex items-center gap-3">
            <UserAvatar user={detail} size="size-14" />
            <div className="min-w-0">
              <p className="font-semibold khmer-safe">{detail.name}</p>
              <p className="truncate text-sm text-secondary-text">
                {detail.email}
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-secondary-text">{t("usrColRole")}</dt>
            <dd>{t("usrRole_" + (detail.role ?? "none"))}</dd>
            {detail.businesses.length > 0 && (
              <>
                <dt className="text-secondary-text">{t("usrColBusiness")}</dt>
                <dd className="khmer-safe">{detail.businesses.join(", ")}</dd>
              </>
            )}
            <dt className="text-secondary-text">{t("usrColStatus")}</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <Badge tone={detail.status === "active" ? "success" : "error"}>
                {t(detail.status === "active" ? "usrActive" : "usrInactive")}
              </Badge>
              {detail.invitationPending && (
                <span className="text-secondary-text">{t("usrInvited")}</span>
              )}
            </dd>
            {detail.phone && (
              <>
                <dt className="text-secondary-text">{t("usrPhone")}</dt>
                <dd>{detail.phone}</dd>
              </>
            )}
            <dt className="text-secondary-text">{t("usrCreatedAt")}</dt>
            <dd className="tabular-nums">{formatDateTime(detail.createdAt)}</dd>
            <dt className="text-secondary-text">{t("usrLastLogin")}</dt>
            <dd className="tabular-nums">
              {detail.lastLoginAt
                ? formatDateTime(detail.lastLoginAt) +
                  (detail.lastLoginIp ? " · " + detail.lastLoginIp : "")
                : t("usrNever")}
            </dd>
          </dl>
          {detail.pendingEmail && (
            <Alert tone="info">
              {t("usrPendingEmail", { email: detail.pendingEmail })}
            </Alert>
          )}
          <section className="grid gap-2">
            <h3 className="font-semibold">{t("usrActivity")}</h3>
            {detail.activity.length ? (
              <ol className="divide-y divide-base-300 rounded-xl border border-base-300">
                {detail.activity.map((entry) => (
                  <li key={entry.id} className="grid gap-0.5 px-3 py-2 text-sm">
                    <span className="khmer-safe">
                      {activityLabel(entry.action)}
                      {entry.bySelf && (
                        <span className="text-secondary-text">
                          {" · " + t("usrBySelf")}
                        </span>
                      )}
                    </span>
                    <span className="text-xs tabular-nums text-secondary-text">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-secondary-text">
                {t("usrNoActivity")}
              </p>
            )}
          </section>
        </div>
      )}
      <div className="flex justify-end">
        <Button onClick={onClose}>{t("close")}</Button>
      </div>
    </Drawer>
  );
}
