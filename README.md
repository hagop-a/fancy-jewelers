# Fancy Jewelers

The website for Fancy Jewelers in Westland, Michigan. Next.js, React and three.js.

```bash
npm install
npm run dev      # then open http://localhost:3000
```

Open [/setup](http://localhost:3000/setup) while it runs to see what is connected and what is missing.

## Changing things

| To change | Edit |
| --- | --- |
| Phone, address, motto, tax, shipping price, return policy | `lib/shop.ts` |
| Pieces, prices, sizes, descriptions | `lib/catalog.ts` |
| Our story and the home page sections | `components/home-sections.tsx` |
| Customer reviews | `components/reviews.tsx` |
| The words during the ring animation | `STEPS` in `components/ring-story.tsx` |

The catalog is a **sample**. When the pieces and prices are real, set `CATALOG_IS_SAMPLE` to `false` in
`lib/catalog.ts`. The "sample" notices go away and live card payments are allowed.

To use a real photo of a piece, put it in `public/` and add `photo: "/its-name.jpg"` to that product. Pieces without
one use pictures of their 3D model. To redo those, leave `npm run dev` running and run `npm run pieces` in another
terminal. It needs Google Chrome. Add names to redo only some: `npm run pieces oval-solitaire`.

## Connecting accounts

Copy `.env.example` to `.env.local` and fill in what you have. It says where each value comes from.

- **Without Stripe**, checkout is a rehearsal on your computer. On the live site, customers can pay at the store or text the order.
- **Without Resend**, orders and custom designs are offered to the customer as a ready-made text to Sam.
- **Without `SITE_URL`**, links use whatever address the visitor is on.

Try payments with a Stripe test key first: card 4242 4242 4242 4242, any future date, any code.

## Customize your own piece

A free reader built into the site (`lib/custom/read.ts`) turns descriptions into designs.

To use Claude instead, create a key in the [Claude Console](https://platform.claude.com) and set `ANTHROPIC_API_KEY`. Each
description then costs a little. If Claude can't answer, the free reader does. To use a different model, write another
`Reader` in `lib/server/readers.ts`.

## Before going live

Run `npm run build` and `npm start`, and look at the pages there too. The finished site loads its styles in a different
order than `npm run dev`, so a layout can look right in one and wrong in the other.
