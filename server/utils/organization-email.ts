import type { H3Event } from "h3";
export async function notifyInvite(event: H3Event, email: string, organization: string) {
  const appUrl = useRuntimeConfig(event).public.siteUrl;
  const props = { email, organization, appUrl, actionUrl: new URL("/w", appUrl).href };
  const render = async (plainText: boolean) => {
    const result = await renderEmailComponent("OrganizationInviteEmail", props, { plainText });
    return typeof result === "string" ? result : result.html;
  };
  const [html, text] = await Promise.all([render(false), render(true)]);
  await sendTransactionalEmail(event, {
    to: email,
    subject: "You're invited to an organization on SupaPoker",
    html,
    text,
  });
}
