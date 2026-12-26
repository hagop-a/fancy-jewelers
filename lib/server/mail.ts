import "server-only";
import { shop } from "../shop";
import { links } from "./links";

/** Email goes out through Resend. Until its key and Sam's address are set, nothing is sent. */
export const canMailShop = () => Boolean(links.mail() && links.mailTo());

/** Resend only lets you write to your own address until you prove you own the domain in MAIL_FROM. */
export const canMailCustomers = () => Boolean(links.mail() && links.mailFrom());

export type Attachment = {
  filename: string;
  /** The file itself, in base64. */
  content: string;
  content_type: string;
  /** Give it one to show it inside the message, as cid:that-name. */
  content_id?: string;
};

export type Mail = {
  subject: string;
  body: Html;
  /** The same message without formatting. */
  text: string;
  replyTo?: string;
  attachments?: Attachment[];
  /** Sending twice under one key delivers once. */
  key: string;
};

async function send(to: string, mail: Mail) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${links.mail()}`,
      "content-type": "application/json",
      "idempotency-key": mail.key.slice(0, 256),
    },
    body: JSON.stringify({
      from: links.mailFrom() ?? `${shop.name} website <onboarding@resend.dev>`,
      to: [to],
      reply_to: mail.replyTo,
      subject: mail.subject,
      html: page(mail.body).html,
      text: mail.text,
      attachments: mail.attachments?.length ? mail.attachments : undefined,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  // A conflict means another copy of this same message is already on its way.
  if (!response.ok && response.status !== 409) throw new Error(`Resend answered ${response.status}: ${(await response.text()).slice(0, 400)}`);
}

export const mailShop = (mail: Mail) => send(links.mailTo()!, mail);
export const mailCustomer = (to: string, mail: Mail) => send(to, mail);

/** Markup that is safe to put in a message. */
export type Html = { html: string };
type Bit = string | number | Html | Html[] | false | null | undefined;

const plain = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (bit: Bit): string => {
  if (bit === false || bit === null || bit === undefined) return "";
  if (Array.isArray(bit)) return bit.map(show).join("");
  return typeof bit === "object" ? bit.html : plain(String(bit)).replace(/\n/g, "<br>");
};

/** Writes markup. Whatever is put into it is escaped, unless it was made with this too. */
export const html = (parts: TemplateStringsArray, ...bits: Bit[]): Html => ({
  html: parts.reduce((all, part, i) => all + show(bits[i - 1]) + part),
});

/** Two columns: what it is, and what it says. Empty ones are left out. */
export const rows = (list: [label: string, value: Bit][]): Html => html`
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    ${list
      .filter(([, value]) => value)
      .map(
        ([label, value]) => html`<tr>
          <td valign="top" style="padding:10px 16px 10px 0;border-top:1px solid #d5d9da;color:#5a6064;width:30%">${label}</td>
          <td valign="top" style="padding:10px 0;border-top:1px solid #d5d9da">${value}</td>
        </tr>`,
      )}
  </table>`;

/** The plain version of a message, one line each. Leave a line out with null; "" is a gap. */
export const lines = (...list: (string | null)[]) => list.filter((line) => line !== null).join("\n");

const page = (body: Html) => html`<!doctype html>
  <html lang="en">
    <body style="margin:0;background:#f5f6f6">
      <div style="max-width:560px;margin:0 auto;padding:28px 20px 40px;font:16px/1.5 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#16181a">
        ${body}
      </div>
    </body>
  </html>`;

export const title = (text: string) =>
  html`<h1 style="margin:0 0 8px;font:400 28px/1.2 Georgia,'Times New Roman',serif">${text}</h1>`;

export const button = (href: string, label: string) =>
  html`<p style="margin:24px 0"><a href="${href}" style="display:inline-block;padding:14px 24px;background:#16181a;color:#f5f6f6;text-decoration:none">${label}</a></p>`;
