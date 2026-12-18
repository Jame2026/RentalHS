import { auth } from "../modules/auth";
import { application } from "../config/application";
import { cache } from "react";
export const getSession = cache(async function getSession() {
  return application.demo ? null : auth();
});
