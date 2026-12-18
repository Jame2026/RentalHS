export const logger = {
  error(event: string, error: unknown) {
    // Avoid logging tenant payloads, database URLs or credentials.
    console.error({
      event,
      type: error instanceof Error ? error.name : "UnknownError",
    });
  },
};
