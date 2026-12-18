export async function apiClient(
  path: string,
  data: unknown,
  method: "POST" | "PATCH" = "POST",
) {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response;
}
