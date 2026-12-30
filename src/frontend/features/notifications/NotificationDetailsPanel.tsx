"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  notificationChannels,
  type NotificationChannel,
} from "@/shared/schemas/notification-log.schema";
import type {
  ChannelAvailability,
  NotificationLogDetail,
} from "@/shared/types/notification-log.types";
import { localName } from "@/shared/utils/localized";
import { NotificationStatusBadge } from "./NotificationStatusBadge";
import { NotificationChannelIcon } from "./NotificationChannelIcon";
import { formatNotificationTime } from "./notification-format";

export function NotificationDetailsPanel({
  detail,
  channels,
  canSend,
  onClose,
  onActionDone,
}: {
  detail: NotificationLogDetail | null;
  channels: ChannelAvailability;
  canSend: boolean;
  onClose?: () => void;
  onActionDone?: (feedback: { tone: "success" | "error"; text: string }) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [selectedChannel, setSelectedChannel] = useState<NotificationChannel>(
    detail?.channel ?? "email",
  );
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (detail) {
      setSelectedChannel(detail.channel);
      setFeedback(null);
      setConfirmOpen(false);
    }
  }, [detail]);

  async function submitSendAgain(confirmAlreadySent: boolean) {
    if (!detail || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/v1/notification-logs/${encodeURIComponent(detail.id)}/send-again`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel: selectedChannel,
            confirmAlreadySent,
          }),
        },
      );
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reason?: string;
      } | null;

      if (response.ok && body?.ok) {
        const msg = { tone: "success" as const, text: t("notifQueued") };
        setFeedback(msg);
        setConfirmOpen(false);
        onActionDone?.(msg);
        return;
      }

      const reason = body?.reason;
      const text =
        reason === "already_paid"
          ? t("notifFailure_already_paid")
          : reason === "already_waiting"
            ? t("notifAlreadyWaiting")
            : reason === "no_contact"
              ? t("notifFailure_no_contact")
              : reason === "telegram_not_linked"
                ? t("notifFailure_telegram_not_linked")
                : reason === "channel_not_configured"
                  ? t("notifFailure_channel_not_configured")
                  : t("notifActionFailed");
      setFeedback({ tone: "error", text });
      setConfirmOpen(false);
    } catch {
      setFeedback({ tone: "error", text: t("notifActionFailed") });
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  function handleSendAgainClick() {
    if (!detail || submitting) return;
    if (detail.status === "sent") {
      setConfirmOpen(true);
      return;
    }
    void submitSendAgain(false);
  }

  if (!detail) {
    return (
      <aside className="panel flex min-h-48 items-center justify-center p-6 text-center text-sm text-secondary-text khmer-safe">
        {t("notifSelectPrompt")}
      </aside>
    );
  }

  const time = formatNotificationTime(detail.createdAt, locale, t);
  const tenantDisplay = localName(
    detail.tenantName,
    detail.tenantNameKm,
    locale,
  );
  const roomDisplay = detail.roomUnit ? `${detail.roomUnit}` : null;
  const failureKey = detail.failureCode
    ? `notifFailure_${detail.failureCode}`
    : "notifFailure_unknown";

  const relatedHref =
    detail.relatedType === "invoice" && detail.relatedId
      ? `/${locale}/invoices/${encodeURIComponent(detail.relatedId)}`
      : detail.relatedType === "contract" && detail.relatedId
        ? `/${locale}/contracts/${encodeURIComponent(detail.relatedId)}`
        : detail.relatedType === "payment" && detail.relatedId
          ? `/${locale}/tenants/${encodeURIComponent(detail.tenantId)}/ledger`
          : null;

  const relatedLabel =
    detail.relatedType === "invoice"
      ? t("notifRelatedInvoice")
      : detail.relatedType === "contract"
        ? t("notifRelatedContract")
        : t("notifRelatedPayment");

  const channelReady = channels[selectedChannel];

  return (
    <aside
      className="panel flex h-full flex-col gap-4 p-5 lg:h-auto"
      aria-label={t(`notifType_${detail.type}`)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug text-base-content khmer-safe">
            {t(`notifType_${detail.type}`)}
          </h2>
          <p className="mt-0.5 text-sm text-secondary-text khmer-safe">
            {tenantDisplay}
            {roomDisplay ? ` · ${roomDisplay}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <NotificationStatusBadge status={detail.status} />
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm btn-circle lg:hidden"
              aria-label={t("notifCloseDetails")}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {detail.status === "failed" && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 khmer-safe dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {t.has(failureKey) ? t(failureKey) : t("notifFailure_unknown")}
        </div>
      )}

      {detail.technicalError && (
        <div className="rounded-lg border border-base-300 bg-base-200/70 px-3 py-2 text-xs">
          <p className="font-medium text-secondary-text khmer-safe">
            {t("notifTechnicalError")}
          </p>
          <p className="mt-1 break-all font-mono text-base-content/90">
            {detail.technicalError}
          </p>
        </div>
      )}

      <div>
        <h3 className="text-sm font-medium text-base-content khmer-safe">
          {t("notifMessage")}
        </h3>
        <div className="mt-2 whitespace-pre-wrap rounded-lg border border-base-300 bg-base-200/60 p-3.5 text-sm leading-relaxed text-base-content khmer-safe">
          {detail.message}
        </div>
      </div>

      <dl className="divide-y divide-base-300 border-y border-base-300 text-sm">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-secondary-text khmer-safe">{t("notifTime")}</dt>
          <dd className="text-right font-medium tabular-nums khmer-safe">
            {time.dateLabel}, {time.clockLabel}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-secondary-text khmer-safe">
            {t("notifChannel")}
          </dt>
          <dd className="flex items-center gap-1.5 font-medium khmer-safe">
            <NotificationChannelIcon channel={detail.channel} />
            {t(`notifChannel_${detail.channel}`)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-secondary-text khmer-safe">
            {t("notifContact")}
          </dt>
          <dd className="truncate font-medium tabular-nums">
            {detail.contact || t("notifNoContact")}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-secondary-text khmer-safe">
            {t("notifAttemptsCount")}
          </dt>
          <dd className="font-medium tabular-nums">{detail.attemptCount}</dd>
        </div>
      </dl>

      {relatedHref && (
        <Link
          href={relatedHref}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline khmer-safe"
        >
          {relatedLabel} →
        </Link>
      )}

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-text khmer-safe">
          {t("notifAttemptHistory")}
        </h3>
        {detail.attempts.length === 0 ? (
          <p className="mt-2 text-xs text-secondary-text khmer-safe">
            {t("notifNoAttempts")}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-base-300 rounded-lg border border-base-300 text-xs">
            {detail.attempts.map((attempt) => {
              const at = formatNotificationTime(
                attempt.attemptedAt,
                locale,
                t,
              );
              return (
                <li
                  key={attempt.id}
                  className="flex flex-col gap-1 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium khmer-safe">
                      {t("notifAttemptLabel", { no: attempt.attemptNo })} ·{" "}
                      {t(`notifChannel_${attempt.channel}`)}
                    </span>
                    <NotificationStatusBadge status={attempt.status} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-secondary-text">
                    <span className="tabular-nums">
                      {at.dateLabel}, {at.clockLabel}
                    </span>
                    <span className="khmer-safe">
                      {attempt.attemptedByName ?? t("notifAttemptSystem")}
                    </span>
                  </div>
                  {attempt.error && (
                    <p className="break-all font-mono text-[11px] text-rose-700 dark:text-rose-300">
                      {attempt.error}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {canSend && (
        <div className="mt-auto border-t border-base-300 pt-4">
          <label
            htmlFor="notif-send-by"
            className="block text-sm font-medium text-base-content khmer-safe"
          >
            {t("notifSendBy")}
          </label>
          <div className="mt-2 flex items-center gap-2">
            <select
              id="notif-send-by"
              value={selectedChannel}
              onChange={(e) =>
                setSelectedChannel(e.target.value as NotificationChannel)
              }
              disabled={submitting}
              className="select select-bordered min-w-0 flex-1 bg-base-100 text-sm"
            >
              {notificationChannels.map((ch) => {
                const ready = channels[ch];
                return (
                  <option key={ch} value={ch} disabled={!ready}>
                    {t(`notifChannel_${ch}`)}
                    {!ready ? ` — ${t("notifChannelNotSetUp")}` : ""}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={handleSendAgainClick}
              disabled={
                submitting || !channelReady || detail.status === "waiting"
              }
              title={!channelReady ? t("notifChannelNotSetUp") : undefined}
              className="btn btn-primary shrink-0 khmer-safe"
            >
              {submitting ? "…" : t("notifSendAgain")}
            </button>
          </div>
          {feedback && (
            <p
              role={feedback.tone === "error" ? "alert" : "status"}
              className={`mt-2 text-xs khmer-safe ${
                feedback.tone === "error"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {feedback.text}
            </p>
          )}
          <p className="mt-2 text-xs text-secondary-text khmer-safe">
            {detail.contact
              ? t("notifSendTo", { contact: detail.contact })
              : t("notifNoContact")}
          </p>

          {confirmOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
            >
              <div className="panel w-full max-w-sm p-5">
                <h3 className="text-base font-semibold khmer-safe">
                  {t("notifConfirmResendTitle")}
                </h3>
                <p className="mt-2 text-sm text-secondary-text khmer-safe">
                  {t("notifConfirmResendBody")}
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(false)}
                    disabled={submitting}
                    className="btn btn-ghost btn-sm khmer-safe"
                  >
                    {t("notifCancel")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void submitSendAgain(true)}
                    disabled={submitting}
                    className="btn btn-primary btn-sm khmer-safe"
                  >
                    {t("notifConfirm")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
