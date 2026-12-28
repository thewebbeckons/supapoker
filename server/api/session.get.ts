import type { AccountRole } from "#shared/utils/planning";


export default defineEventHandler(async (event) => {
  const session = await getAppSession(event);
  if (!session) return { user: null, organizationName: null };

  const { id, email, name, image, role } = session.user;
  const [profile, settings] = await Promise.all([
    ensureProfileForUser({ id, email, name: name || email, image }),
    getSettings(),
  ]);
  return {
    user: { id, email, name: profile?.name ?? name, image, role: role as AccountRole },
    organizationName: settings?.organizationName ?? null,
  };
});
