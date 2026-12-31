const BODY_METHODS = new Set(["DELETE", "PATCH", "POST", "PUT"]);
const AVATAR_UPLOAD_PATH = "/api/profile/avatar";

export default defineEventHandler(async (event) => {
  if (!event.path.startsWith("/api/") || !BODY_METHODS.has(event.method)) return;

  // The avatar endpoint authenticates first and applies its larger, upload-specific cap.
  if (getRequestURL(event).pathname === AVATAR_UPLOAD_PATH) return;

  const stream = getUnconsumedRequestBodyStream(event);
  if (!stream) return;

  try {
    const body = await readRequestBodyWithLimit(
      stream,
      MAX_API_REQUEST_BYTES,
      getRequestHeader(event, "content-length"),
    );
    cacheRequestBody(event, body);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      throw createError({ statusCode: 413, message: "API request body is too large." });
    }
    throw error;
  }
});
