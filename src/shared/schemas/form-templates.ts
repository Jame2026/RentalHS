import { z } from "zod";

/** A field a form template can show or hide. Required fields always show. */
export type TemplateField = {
  key: string;
  labelKey: string;
  required: boolean;
  section: number;
};

/** Builds the catalog schema and helpers for one record type's form templates. */
export function templateCatalog(fields: readonly TemplateField[]) {
  const optional = new Set(
    fields.filter((f) => f.section && !f.required).map((f) => f.key),
  );
  const formSchema = z.strictObject({
    id: z.union([z.literal("standard"), z.uuid()]),
    name: z.string().trim().min(1).max(80),
    enabled: z.boolean(),
    hidden: z
      .array(z.string().refine((k) => optional.has(k)))
      .max(optional.size),
  });
  const schema = z
    .strictObject({
      version: z.number().int().nonnegative(),
      forms: z.array(formSchema).max(100),
    })
    .refine(
      ({ forms }) =>
        new Set(forms.map((f) => f.id)).size === forms.length &&
        new Set(forms.map((f) => f.name.toLowerCase())).size === forms.length,
    );
  type Catalog = z.infer<typeof schema>;
  const initial: Catalog = {
    version: 0,
    forms: [{ id: "standard", name: "Standard", enabled: true, hidden: [] }],
  };
  /** Reads a stored catalog, dropping hidden keys the field list no longer treats as optional. */
  function read(value: unknown): Catalog {
    const raw = value as { forms?: { hidden?: unknown }[] } | null;
    const forms = Array.isArray(raw?.forms)
      ? raw.forms.map((f) => ({
          ...f,
          hidden: Array.isArray(f?.hidden)
            ? f.hidden.filter((k) => optional.has(k as string))
            : f?.hidden,
        }))
      : raw?.forms;
    const parsed = schema.safeParse({ ...raw, forms });
    if (parsed.success) return parsed.data;
    const version = (raw as { version?: unknown } | null)?.version;
    return Number.isInteger(version) && (version as number) >= 0
      ? { ...initial, version: version as number }
      : initial;
  }
  return { schema, initial, read };
}

export type FormCatalog = {
  version: number;
  forms: PropertyTemplate[];
};
export type PropertyTemplate = {
  id: string;
  name: string;
  enabled: boolean;
  hidden: string[];
};
