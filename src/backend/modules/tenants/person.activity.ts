import { isDeepStrictEqual } from "node:util";
import type { Tenant } from "@prisma/client";
import type { personColumns } from "./person.repository";

// Compare private details locally; only a change marker leaves this module.
export function personChanges(
  previous: Tenant | null,
  next: ReturnType<typeof personColumns>,
  photo: boolean,
) {
  const {
    language,
    name,
    nameKm,
    phone,
    email,
    gender,
    birthDate,
    emergencyName,
    emergencyRelationship,
    emergencyPhone,
  } = next;
  const details = {
    name,
    nameKm,
    phone,
    email,
    gender,
    birthDate,
    emergencyName,
    emergencyRelationship,
    emergencyPhone,
  };
  const profile =
    previous &&
    (Object.keys(details) as (keyof typeof details)[]).some(
      (key) =>
        details[key] !== undefined &&
        !isDeepStrictEqual(previous[key], details[key]),
    );
  if (previous && previous.language === language && !profile && !photo)
    return null;
  return {
    before: previous ? { language: previous.language } : undefined,
    after: {
      language,
      ...(profile ? { profile: true } : {}),
      ...(photo ? { photo: true } : {}),
    },
  };
}
