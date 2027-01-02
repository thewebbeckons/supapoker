import { db, schema } from "#server/db";

export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const contentLength = Number(getRequestHeader(event, "content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_AVATAR_REQUEST_BYTES) {
    throw createError({ statusCode: 413, message: "Avatar upload request is too large." });
  }

  const parts = await readMultipartFormData(event);
  const file = parts?.find(part => part.name === "avatar");

  if (!file?.data || !file.type) {
    throw createError({ statusCode: 400, message: "Avatar file is required." });
  }

  const validationError = validateProcessedAvatar(file.data, file.type);
  if (validationError) {
    throw createError({ statusCode: 400, message: validationError });
  }

  const pathname = `${user.id}/avatar.webp`;
  await requireAvatarBucket(event).put(pathname, file.data, { httpMetadata: { contentType: "image/webp" } });

  const now = new Date();

  await db
    .insert(schema.profiles)
    .values({
      userId: user.id,
      name: user.name || user.email,
      avatarPath: pathname,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.profiles.userId,
      set: {
        avatarPath: pathname,
        updatedAt: now,
      },
    });

  await syncUserRoomSessions(event, user);

  return {
    avatarPath: pathname,
    avatar: avatarUrlFromPath(pathname, now),
  };
});
