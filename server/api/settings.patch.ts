import { z } from "zod";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const { organizationName } = await readValidatedBody(
    event,
    z.object({ organizationName: z.string().trim().min(2).max(60) }).strict().parse,
  );
  await saveSettingsStatement({ organizationName });
  return { organizationName };
});
