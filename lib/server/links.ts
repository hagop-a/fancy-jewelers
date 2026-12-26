import "server-only";

/**
 * The accounts the site is connected to. Each one is a line in .env.local, or in
 * the host's settings once the site is live; .env.example says what they are and
 * where to find them. All are optional: the site does without whatever is missing.
 */
const read = (name: string) => process.env[name]?.trim() || null;

export const links = {
  stripe: () => read("STRIPE_SECRET_KEY"),
  stripeWebhook: () => read("STRIPE_WEBHOOK_SECRET"),
  mail: () => read("RESEND_API_KEY"),
  mailTo: () => read("ORDERS_EMAIL"),
  mailFrom: () => read("MAIL_FROM"),
  claude: () => read("ANTHROPIC_API_KEY"),
  practice: () => read("CHECKOUT_PRACTICE"),
};

/** The site's own address, without a slash at the end. Null when nothing says what it is. */
export function siteUrl(): string | null {
  const host = read("VERCEL_PROJECT_PRODUCTION_URL");
  const address = read("SITE_URL") ?? (host && `https://${host}`);
  if (!address) return null;
  try {
    return new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`).origin;
  } catch {
    return null;
  }
}
