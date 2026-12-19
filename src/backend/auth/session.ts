import { auth } from "../modules/auth";
import { application } from "../config/application";
import { cache } from "react";

// Any active account may sign in. Data access is limited by memberships.
export const getAccountSession = cache(async function getAccountSession() {
  return application.demo ? null : auth();
});
