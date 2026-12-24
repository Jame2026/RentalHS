import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { Rental } from "@/shared/schemas/room.schema";
import type {
  RoomActionResult,
  RoomFormOptions,
} from "@/shared/types/property.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { PencilSquareIcon, TrashIcon } from "@/frontend/lib/icons";
import { propertyErrorKey } from "../properties/api/properties.api";
import { roomsApi } from "./api/rooms.api";
import { DeleteRoomDialog } from "./DeleteRoomDialog";
import { RoomForm } from "./RoomForm";

type Action = "edit" | "delete";

export function RoomActions({
  row,
  options,
  onChanged,
}: {
  row: Rental;
  options: RoomFormOptions;
  onChanged: (action: Action, result: RoomActionResult) => void;
}) {
  const t = useTranslations();
  // Load the current values, version and contract only when needed.
  const load = useMutation({
    mutationFn: async (action: Action) => {
      const room = await roomsApi.detail(row.id);
      if (!room.canEdit) throw new Error("HTTP 403");
      return { action, room };
    },
  });
  const close = () => load.reset();
  const done = (action: Action) => (result: RoomActionResult) => {
    close();
    onChanged(action, result);
  };
  const label = (key: string) => t(key, { unit: row.unit });
  return (
    <div
      role="group"
      aria-label={label("roomTitle")}
      aria-busy={load.isPending}
      className="flex flex-wrap items-center gap-2 md:justify-end"
    >
      <Button
        className="btn-sm btn-square border-base-300 bg-base-100"
        aria-label={label("roomEditTitle")}
        title={label("roomEditTitle")}
        disabled={load.isPending}
        onClick={() => load.mutate("edit")}
      >
        <PencilSquareIcon aria-hidden="true" className="size-4" />
      </Button>
      <Button
        className="btn-sm btn-square border-base-300 bg-base-100 text-error-text"
        aria-label={label("roomDeleteLabel")}
        title={label("roomDeleteLabel")}
        disabled={load.isPending}
        onClick={() => load.mutate("delete")}
      >
        <TrashIcon aria-hidden="true" className="size-4" />
      </Button>
      {load.error && (
        <Alert>{t(propertyErrorKey(load.error, "conErrorFailed"))}</Alert>
      )}
      {load.data?.action === "edit" && (
        <RoomForm
          options={options}
          edit={{ room: load.data.room, onSaved: done("edit") }}
          onClose={close}
        />
      )}
      {load.data?.action === "delete" && (
        <DeleteRoomDialog
          room={load.data.room}
          onClose={close}
          onDeleted={done("delete")}
        />
      )}
    </div>
  );
}
