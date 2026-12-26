import { isEmail, isPhone, showPhone, tidy, tidyLines } from "@/lib/contact";
import { checkDesign, describeDesign, designQuery } from "@/lib/custom/design";
import { form, inside, Refused } from "@/lib/server/guard";
import { button, canMailShop, html, lines, mailShop, rows, title, type Attachment } from "@/lib/server/mail";
import { reference } from "@/lib/server/reference";

/** A picture sent as a data URL, if that is really what it is. */
function picture(value: unknown, filename: string, id?: string): Attachment | null {
  if (typeof value !== "string") return null;
  const [, content] = /^data:image\/jpeg;base64,(\/9j\/[A-Za-z0-9+/]+={0,2})$/.exec(value) ?? [];
  return content ? { filename, content, content_type: "image/jpeg", content_id: id } : null;
}

/** Sends a customer's design to Sam so he can price it. */
export const POST = form({ name: "quote", size: 3_000_000, each: 8, all: 120 }, async (body, origin) => {
  const name = tidy(body.name, 80);
  const contact = tidy(body.contact, 120);
  if (!name) throw new Refused(400, "Tell Sam who to ask for.");
  if (!isEmail(contact) && !isPhone(contact)) throw new Refused(400, "Enter a full email address, or a phone number with its area code.");

  // Robots fill in the field nobody can see. If a person's browser did it, they can still send a text instead.
  if (!canMailShop() || tidy(body.website, 10)) return { sent: false };

  const design = checkDesign(inside(body.design));
  const what = describeDesign(design);
  const link = `${origin}/custom?${designQuery(design)}`;
  const number = reference("D");
  const noted = (Array.isArray(body.noted) ? body.noted : []).map((n) => tidy(n, 90)).filter((n) => n && !n.startsWith("budget")).slice(0, 8);
  const budget = tidy(body.budget, 40);
  const note = tidyLines(body.note, 1000);
  const reach = isEmail(contact) ? contact : showPhone(contact);
  const preview = picture(body.snapshot, `${number}.jpg`, "preview");
  const uploaded = design.shape === "drawing" ? picture(body.picture, `${number}-their-picture.jpg`) : null;

  await mailShop({
    key: number,
    subject: `Custom piece ${number} for ${name}: ${what}`.slice(0, 180),
    replyTo: isEmail(contact) ? contact : undefined,
    attachments: [preview, uploaded].filter((a) => a !== null),
    body: html`
      ${title(`${name} wants a price`)}
      <p style="margin:0 0 20px">${what}.</p>
      ${preview && html`<img src="cid:preview" alt="${what}" width="520" style="display:block;width:100%;height:auto;margin:0 0 20px">`}
      ${rows([
        ["Reach them at", isEmail(contact) ? html`<a href="mailto:${contact}">${contact}</a>` : html`<a href="tel:${contact.replace(/[^\d+]/g, "")}">${reach}</a>`],
        ["Budget", budget],
        ["Also asked for", noted.join("; ")],
        ["Their note", note],
        ["Their picture", uploaded && "Attached"],
        ["Number", number],
      ])}
      ${button(link, "Turn it around in 3D")}
      <p style="margin:0;color:#5a6064">Nothing has been promised to the customer. The site told them you’ll get back to them with a price.</p>
    `,
    text: lines(
      `${name} wants a price.`,
      `${what}.`,
      "",
      `Reach them at: ${reach}`,
      budget ? `Budget: ${budget}` : null,
      noted.length ? `Also asked for: ${noted.join("; ")}` : null,
      note ? `Their note: ${note}` : null,
      uploaded ? "Their picture is attached." : null,
      `Number: ${number}`,
      "",
      `See it in 3D: ${link}`,
    ),
  });
  return { sent: true, reference: number };
});
