import { auth } from "../modules/auth";
import { application } from "../config/application";
import { cache } from "react";

export const getAccountSession = cache(async function getAccountSession() {
  return application.demo ? null : auth();
});

// Only the existing owner may enter the single-property app before G03.
export const getSession = cache(async function getSession() {
  const session = await getAccountSession();
  return session?.user?.id === application.ownerId ? session : null;
});
