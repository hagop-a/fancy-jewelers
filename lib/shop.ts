/** Everything about the business itself. Change details here and the whole site follows. */
export const shop = {
  name: "Fancy Jewelers",
  motto: "Fancy is for everyone.",
  owner: "Sam Alajajian",
  address: { street: "8339 N Wayne Rd", city: "Westland", state: "MI", zip: "48185" },
  call: { label: "(248) 569-7600", href: "tel:+12485697600" },
  text: { label: "(248) 722-0413", number: "+12487220413" },
  instagram: { label: "@fancyjewelers", href: "https://www.instagram.com/fancyjewelers/" },
  google: { rating: "5.0", reviews: 80 },
} as const;

/**
 * How things are sold. CHECK THESE WITH SAM, and the tax with his accountant,
 * before taking real payments. They are sensible starting points, not his answers.
 */
export const selling: {
  /** Sales tax on pieces picked up in the store or sent to an address in the shop's own state. */
  taxRate: number;
  /** Insured shipping within the US, in whole dollars. Set it to null to offer pickup only. */
  shipping: number | null;
  /** The return policy, shown at checkout once there is one. */
  returns: string;
} = {
  taxRate: 0.06,
  shipping: 35,
  returns: "",
};

const place = `${shop.name}, ${shop.address.street}, ${shop.address.city}, ${shop.address.state} ${shop.address.zip}`;

export const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
export const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;

/** Opens a text to Sam. `?&body=` is the form both iPhone and Android accept. */
export const textHref = (message?: string) =>
  `sms:${shop.text.number}${message ? `?&body=${encodeURIComponent(message)}` : ""}`;

/** Opens the shop's reviews on Google. The id is the shop's Google place ID, so it changes only if the listing does. */
export const reviewsHref = "https://search.google.com/local/reviews?placeid=ChIJBe4sKQTJJIgRhAbiBKLwsXk";
