"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { CheckIcon, DocumentDuplicateIcon } from "@/frontend/lib/icons";

// Shown once when email is not set up. The link is not kept anywhere after
// this dialog closes.
export function LinkDialog({
  link,
  email,
  onClose,
}: {
  link: string;
  email: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Modal title={t("usrLinkTitle")} onClose={onClose}>
      <p className="text-sm khmer-safe">{t("usrLinkBody", { email })}</p>
      <div className="flex gap-2">
        <Input
          readOnly
          value={link}
          aria-label={t("usrLinkTitle")}
          onFocus={(e) => e.currentTarget.select()}
          className="font-mono text-xs"
        />
        <Button className="btn-primary" onClick={copy}>
          {copied ? (
            <CheckIcon aria-hidden="true" className="size-4" />
          ) : (
            <DocumentDuplicateIcon aria-hidden="true" className="size-4" />
          )}
          {t(copied ? "usrCopied" : "usrCopy")}
        </Button>
      </div>
      <div className="flex justify-end">
        <Button onClick={onClose}>{t("close")}</Button>
      </div>
    </Modal>
  );
}
