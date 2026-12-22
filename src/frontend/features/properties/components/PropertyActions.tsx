import dynamic from "next/dynamic";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import type {
  PropertyActionResult,
  PropertyList,
} from "@/shared/types/property.types";
import { propertiesApi, propertyErrorKey } from "../api/properties.api";
import { ArchiveDialog } from "./ArchiveDialog";
import { DeletePropertyDialog } from "./DeletePropertyDialog";

const PropertyForm = dynamic(() =>
  import("./PropertyForm").then((m) => m.PropertyForm),
);
const PropertySettingsForm = dynamic(() =>
  import("./PropertySettingsForm").then((m) => m.PropertySettingsForm),
);

type Action = "edit" | "archive" | "delete";

export function PropertyActions({
  row,
  onSaved,
}: {
  row: PropertyList["rows"][number];
  onSaved: (message: string, sample: boolean) => void;
}) {
  const t = useTranslations();
  // Load the current version, permissions and archive blockers only when needed.
  const load = useMutation({
    mutationFn: async (action: Action) => {
      const property = await propertiesApi.detail(row.id);
      if (
        property.archived !== row.archived ||
        !(action === "edit" ? property.can.edit : property.can.archive) ||
        (action === "delete" && !property.archived)
      )
        throw new Error("HTTP 403");
      return { action, property };
    },
  });
  const close = () => load.reset();
  const saved = (message: string) => (result: PropertyActionResult) => {
    close();
    onSaved(message, result.sample);
  };
  const Editor = load.data?.property.can.billing
    ? PropertySettingsForm
    : PropertyForm;
  if (!row.canEdit && !row.canArchive) return null;
  return (
    <div
      role="group"
      aria-label={row.name}
      aria-busy={load.isPending}
      className="flex flex-wrap items-center gap-2"
    >
      {row.canArchive && (
        <a
          href={`/api/properties/${encodeURIComponent(row.id)}/export`}
          download
          className="btn btn-sm btn-ghost"
        >
          {t("excelExport")}
        </a>
      )}
      {row.canEdit && (
        <Button
          className="btn-sm border-base-300 bg-base-100"
          disabled={load.isPending}
          onClick={() => load.mutate("edit")}
        >
          {t("propEdit")}
        </Button>
      )}
      {row.canArchive && (
        <Button
          className="btn-sm btn-ghost"
          disabled={load.isPending}
          onClick={() => load.mutate("archive")}
        >
          {t(row.archived ? "propRestore" : "propArchive")}
        </Button>
      )}
      {row.archived && row.canArchive && (
        <Button
          className="btn-sm btn-ghost text-error-text"
          disabled={load.isPending}
          onClick={() => load.mutate("delete")}
        >
          {t("propDelete")}
        </Button>
      )}
      {load.isPending && (
        <span className="loading loading-spinner loading-sm" />
      )}
      {load.error && (
        <Alert>{t(propertyErrorKey(load.error, "conErrorFailed"))}</Alert>
      )}
      {load.data?.action === "edit" && (
        <Editor
          property={load.data.property}
          onClose={close}
          onSaved={saved("propSaved")}
        />
      )}
      {load.data?.action === "archive" && (
        <ArchiveDialog
          property={load.data.property}
          onClose={close}
          onSaved={saved(
            row.archived ? "propRestoredNotice" : "propArchivedNotice",
          )}
        />
      )}
      {load.data?.action === "delete" && (
        <DeletePropertyDialog
          property={load.data.property}
          onClose={close}
          onDeleted={saved("propDeletedNotice")}
        />
      )}
    </div>
  );
}
