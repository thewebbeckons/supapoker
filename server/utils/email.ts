import { useLogger } from "evlog";
import type { H3Event } from "h3";

const RESEND_EMAILS_ENDPOINT = "https://api.resend.com/emails";

function getProviderErrorName(value: unknown) {
  if (!value || typeof value !== "object" || !("name" in value)) return undefined;
  return typeof value.name === "string" ? value.name : undefined;
}

export async function sendTransactionalEmail(
  event: H3Event,
  input: { to: string; subject: string; html: string; text: string },
) {
  const config = useRuntimeConfig(event);
  const env = getCloudflareEnv(event);
  const apiKey = env.RESEND_API_KEY?.trim() || config.resendApiKey.trim();
  const from = env.EMAIL_FROM?.trim() || config.emailFrom;
  const logger = useLogger(event);

  if (!apiKey) {
    logger.error(
      "Resend API key is unavailable",
      {
        operation: "email.send",
        provider: "resend",
        subject: input.subject,
      },
    );

    throw createError({
      statusCode: 500,
      message: "Email service is not configured.",
    });
  }

  let response: Response;
  try {
    response = await fetch(RESEND_EMAILS_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        to: input.to,
        from,
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });
  } catch (error) {
    logger.error(
      error instanceof Error ? error : String(error),
      {
        operation: "email.send",
        provider: "resend",
        subject: input.subject,
      },
    );

    throw createError({
      statusCode: 502,
      message: "Unable to send email.",
    });
  }

  if (!response.ok) {
    const providerError = getProviderErrorName(
      await response.json<unknown>().catch(() => undefined),
    );

    logger.error(
      "Resend rejected transactional email",
      {
        operation: "email.send",
        provider: "resend",
        providerError,
        providerStatus: response.status,
        subject: input.subject,
      },
    );

    throw createError({
      statusCode: 502,
      message: "Unable to send email.",
    });
  }
}
