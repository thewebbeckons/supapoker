export default defineEventHandler(async (event) => {
  const session = await getAppSession(event);
  if (!session?.user) return { user: null };

  const { id, email, emailVerified, name, image } = session.user;
  const profile = await ensureProfileForUser({ id, email, name: name || email, image });
  return { user: { id, email, emailVerified, name: profile?.name ?? name, image } };
});
