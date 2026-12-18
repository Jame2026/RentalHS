export { createRoom as POST } from "@/backend/modules/rooms";
import { loadRentals } from "@/backend/modules/dashboard";
import { handleRequest } from "@/backend/errors/error-handler";
export function GET() {
  return handleRequest(async () =>
    Response.json(await loadRentals(), {
      headers: { "Cache-Control": "no-store" },
    }),
  );
}
