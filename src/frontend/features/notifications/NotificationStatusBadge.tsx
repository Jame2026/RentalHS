import { useTranslations } from "next-intl";
import type { NotificationLogStatus } from "@/shared/schemas/notification-log.schema";

const styles: Record<NotificationLogStatus, string> = {
  sent: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  failed:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300",
  waiting:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300",
};

export function NotificationStatusBadge({
  status,
}: {
  status: NotificationLogStatus;
}) {
  const t = useTranslations();
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium khmer-safe ${styles[status]}`}
    >
      {t(`notifStatus_${status}`)}
    </span>
  );
}
