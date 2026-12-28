import { toWebRequest } from "h3";

export default defineEventHandler(async (event) => {
  const auth = createAuth(event);
  const request = toWebRequest(event) as Request;
  if (event.method !== "POST" || getRequestURL(event).pathname !== "/api/auth/sign-in/email") {
    return auth.handler(request);
  }

  const retry = request.clone() as Request;
  const credentials = request.clone();
  const response = await auth.handler(request);
  if (response.status !== 401) return response;

  const submitted = await credentials.json().catch(() => ({})) as { email?: unknown; password?: unknown };
  return await applyDeployAdmin(event, submitted) ? auth.handler(retry) : response;
});
