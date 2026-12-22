import { settingsFields } from "./property-settings";
import { templateCatalog } from "./form-templates";

export type { FormCatalog, PropertyTemplate } from "./form-templates";

const catalog = templateCatalog(settingsFields);
export const formsSchema = catalog.schema;
export const initialForms = catalog.initial;
export const readCatalog = catalog.read;
