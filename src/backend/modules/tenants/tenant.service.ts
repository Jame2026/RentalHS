import { tenantChange } from "../../../shared/schemas/tenant.schema.ts";
import { AppError } from "../../errors/app-error.ts";
import { toTenantUpdate } from "./tenant.mapper.ts";
import type { TenantRepository } from "./tenant.types.ts";

export async function updateTenant(
  repository: TenantRepository,
  id: string,
  input: unknown,
) {
  const result = tenantChange.safeParse(input);
  if (!id.trim() || !result.success) throw new AppError("INVALID_INPUT");
  const count = await repository.update(toTenantUpdate(id, result.data));
  if (count !== 1) throw new AppError("CONFLICT");
}
