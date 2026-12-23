import { stockCatalog, assetCatalog } from "@/shared/schemas/inventory-forms";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { apiClient } from "@/frontend/lib/api-client";
import { formsSchema } from "@/shared/schemas/property-forms";
import { roomFormsSchema } from "@/shared/schemas/room-forms";
import type {
  FormCatalog,
  PropertyTemplate,
} from "@/shared/schemas/form-templates";

export type FormKind = "property" | "room" | "stock" | "asset";
const kinds = {
  stock: {
    path: "/api/stock-forms",
    demoKey: "rhms.demo.stockForms",
    schema: stockCatalog.schema,
  },
  asset: {
    path: "/api/asset-forms",
    demoKey: "rhms.demo.assetForms",
    schema: assetCatalog.schema,
  },
  property: {
    path: "/api/property-forms",
    demoKey: "rhms.demo.propertyForms",
    schema: formsSchema,
  },
  room: {
    path: "/api/room-forms",
    demoKey: "rhms.demo.roomForms",
    schema: roomFormsSchema,
  },
};
const keyOf = (kind: FormKind) => [kind + "-forms"];

async function readForms(kind: FormKind) {
  const { path, demoKey, schema } = kinds[kind];
  const response = await fetch(path);
  if (!response.ok) throw new Error("HTTP " + response.status);
  const data = await response.json();
  if (data.sample) {
    const local = schema.safeParse(
      JSON.parse(sessionStorage.getItem(demoKey) ?? "null"),
    );
    if (local.success) return { ...local.data, sample: true };
  }
  const { sample, ...catalog } = data;
  return { ...schema.parse(catalog), sample: Boolean(sample) };
}

async function writeForms(kind: FormKind, input: FormCatalog) {
  const { path, demoKey, schema } = kinds[kind];
  const response = await apiClient(path, input, "PATCH");
  const data = await response.json();
  const { sample, ...payload } = data;
  const catalog = schema.parse(payload);
  if (sample) sessionStorage.setItem(demoKey, JSON.stringify(catalog));
  return { ...catalog, sample: Boolean(sample) };
}

export function formName(form: PropertyTemplate, standard: string) {
  return form.id === "standard" && form.name === "Standard"
    ? standard
    : form.name;
}

export const formsSchemaFor = (kind: FormKind) => kinds[kind].schema;

export function usePropertyForms(kind: FormKind = "property") {
  return useQuery({
    queryKey: keyOf(kind),
    queryFn: () => readForms(kind),
    retry: false,
  });
}

export function useSaveForms(kind: FormKind = "property") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: FormCatalog) => writeForms(kind, input),
    onSuccess: (data) => {
      client.setQueryData(keyOf(kind), data);
    },
  });
}
