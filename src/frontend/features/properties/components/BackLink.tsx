import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeftIcon } from "@/frontend/lib/icons";

export function BackLink({ href, label }: { href: string; label: string }) {
  const t = useTranslations();
  return (
    <Link
      className="inline-flex items-center gap-1 justify-self-start text-sm text-secondary-text hover:underline khmer-safe"
      href={href}
    >
      <ArrowLeftIcon aria-hidden="true" className="size-4" />
      {t(label)}
    </Link>
  );
}
