"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { Alert } from "@/frontend/components/ui/Alert";
import { ArrowDownTrayIcon, PrinterIcon } from "@/frontend/lib/icons";
import type { InvoiceTemplate } from "@/shared/schemas/invoice-settings";

const htmlPreview = z.object({ html: z.string().min(1) });
const pageWidth = 794;
const pageHeight = 1123;

export function InvoicePreview({
  template,
  propertyId,
}: {
  template: InvoiceTemplate;
  propertyId: string;
}) {
  const t = useTranslations();
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setScale(Math.min(1, entry.contentRect.width / pageWidth)),
    );
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const post = useCallback(
    async (format: "html" | "pdf", signal: AbortSignal) => {
      const id = encodeURIComponent(propertyId);
      const response = await fetch(`/api/v1/invoice-settings/${id}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template, format }),
        signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response;
    },
    [propertyId, template],
  );

  const [preview, setPreview] = useState<{
    post: typeof post;
    html: string | null;
  }>();
  const [pdf, setPdf] = useState<{
    post: typeof post;
    status: "loading" | "error";
  }>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    // Both formats belong to the same revision of the unsaved template.
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;
    const timer = window.setTimeout(async () => {
      try {
        const response = await post("html", signal);
        const { html } = htmlPreview.parse(await response.json());
        if (!signal.aborted) setPreview({ post, html });
      } catch {
        if (!signal.aborted) setPreview({ post, html: null });
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      current.abort();
    };
  }, [post]);

  async function sample(action: "print" | "download") {
    const signal = controller.current?.signal;
    if (!signal || signal.aborted) return;
    // Open during the click so popup blockers don't reject an async navigation.
    const tab = action === "print" ? window.open("", "_blank") : null;
    setPdf({ post, status: "loading" });
    try {
      if (action === "print" && !tab) throw new Error("Popup blocked");
      if (tab) tab.opener = null;
      const response = await post("pdf", signal);
      const blob = await response.blob();
      signal.throwIfAborted();
      if (!blob.size || blob.type.split(";")[0] !== "application/pdf") {
        throw new Error("Invalid PDF");
      }
      const url = URL.createObjectURL(blob);
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (tab) {
        tab.location.replace(url);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = "invoice-template.pdf";
        link.click();
      }
      setPdf(undefined);
    } catch {
      tab?.close();
      if (!signal.aborted) setPdf({ post, status: "error" });
    }
  }

  const html = preview?.post === post ? preview.html : undefined;
  const pdfStatus = pdf?.post === post ? pdf.status : undefined;
  const loading = html === undefined || pdfStatus === "loading";
  return (
    <section className="grid min-w-0 gap-3" aria-label={t("invLivePreview")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg khmer-safe">{t("invLivePreview")}</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-sm border-base-300 bg-base-100"
            disabled={pdfStatus === "loading"}
            onClick={() => sample("print")}
          >
            <PrinterIcon aria-hidden="true" className="size-4" />
            {t("invPrintSample")}
          </button>
          <button
            type="button"
            className="btn btn-sm border-base-300 bg-base-100"
            disabled={pdfStatus === "loading"}
            onClick={() => sample("download")}
          >
            <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
            {t("invDownloadSample")}
          </button>
        </div>
      </div>
      {(html === null || pdfStatus === "error") && (
        <Alert>{t("invPreviewError")}</Alert>
      )}
      <div ref={frame} className="panel relative min-w-0 overflow-hidden">
        {loading && (
          <div
            role="status"
            className="absolute inset-x-0 top-0 z-10 flex items-center justify-center gap-2 bg-base-100 p-4 text-sm"
          >
            <span className="loading loading-spinner loading-sm" />
            {t("invPreviewLoading")}
          </div>
        )}
        <div
          className="mx-auto overflow-hidden bg-white"
          style={{ width: pageWidth * scale, height: pageHeight * scale }}
        >
          {html && (
            <iframe
              title={t("invLivePreview")}
              sandbox=""
              srcDoc={html}
              width={pageWidth}
              height={pageHeight}
              className="origin-top-left border-0"
              style={{ transform: `scale(${scale})` }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
