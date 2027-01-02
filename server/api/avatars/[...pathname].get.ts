// Matches the keys written by POST /api/profile/avatar: `<userId>/avatar.webp`.
const AVATAR_PATH = /^[A-Za-z0-9_-]+\/avatar\.webp$/;

export default defineEventHandler(async (event) => {
  await requireAppUser(event);
  const pathname = getRouterParam(event, "pathname");
  const avatar = pathname && AVATAR_PATH.test(pathname) ? await requireAvatarBucket(event).get(pathname) : null;
  if (!avatar) throw createError({ statusCode: 404, message: "Avatar not found." });

  setResponseHeaders(event, {
    "Content-Type": "image/webp",
    "X-Content-Type-Options": "nosniff",
    // Avatar URLs carry a `?t=<updatedAt>` version, so a new upload gets a new URL.
    "Cache-Control": "private, max-age=86400",
  });
  return new Uint8Array(await avatar.arrayBuffer());
});
