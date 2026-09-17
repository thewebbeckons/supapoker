export const IMMUTABLE_AVATAR_CACHE_CONTROL = "public, max-age=31536000, immutable";
export const PRIVATE_NO_STORE_CACHE_CONTROL = "private, no-store";

export function isVersionedAvatarRequest(request: Request): boolean {
  if (request.method !== "GET") return false;

  const url = new URL(request.url);
  const versions = url.searchParams.getAll("t");
  return url.pathname.startsWith("/api/avatars/")
    && versions.length === 1
    && versions[0] !== "";
}
