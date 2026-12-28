/** The server's message for a failed `$fetch`, or a fallback worth showing. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = (error as { data?: { message?: unknown } }).data;
    if (typeof data?.message === "string" && data.message) return data.message;
  }
  return fallback;
}
