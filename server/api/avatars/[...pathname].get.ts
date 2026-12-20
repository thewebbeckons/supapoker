import { blob } from "hub:blob";

// Matches the keys written by POST /api/profile/avatar: `<userId>/avatar.<ext>`.
const AVATAR_PATH = /^[A-Za-z0-9_-]+\/avatar\.(gif|jpg|png|webp)$/;

export default defineEventHandler(async (event) => {
  const pathname = getRouterParam(event, "pathname");
  if (!pathname || !AVATAR_PATH.test(pathname)) {
    throw createError({ statusCode: 404, message: "Avatar not found." });
  }

  setResponseHeaders(event, {
    "X-Content-Type-Options": "nosniff",
    // Avatar URLs carry a `?t=<updatedAt>` version, so a new upload gets a new URL.
    "Cache-Control": "public, max-age=86400",
  });
  return blob.serve(event, `avatars/${pathname}`);
});
