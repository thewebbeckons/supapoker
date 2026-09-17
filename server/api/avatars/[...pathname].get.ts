import { blob } from "hub:blob";

export default defineEventHandler(async (event) => {
  const pathname = getRouterParam(event, "pathname");
  if (!pathname) {
    throw createError({ statusCode: 404, message: "Avatar not found." });
  }

  setResponseHeader(event, "cache-control", PRIVATE_NO_STORE_CACHE_CONTROL);

  const avatar = await blob.serve(event, `avatars/${pathname}`);
  const version = getQuery(event).t;
  if (typeof version === "string" && version.length > 0) {
    setResponseHeader(event, "cache-control", IMMUTABLE_AVATAR_CACHE_CONTROL);
  }

  return avatar;
});
