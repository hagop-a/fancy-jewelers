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
| Which pieces show under "You might like" | `PICKS` in `components/you-might-like.tsx` |
| Sam's story, word by word | `story`, at the end of `lib/films/index.ts` |
| Customer reviews, under Sam's story | `components/reviews.tsx` |
| The Repairs and Visit pages | `app/repairs/page.tsx` and `app/visit/page.tsx` |
| Which animation opens the home page | `HOME_FILM` in `lib/films/index.ts` |
| The words during each animation | `lib/films/index.ts` |

The catalog is a **sample**. When the pieces and prices are real, set `CATALOG_IS_SAMPLE` to `false` in
`lib/catalog.ts`. The "sample" notices go away and live card payments are allowed.

To use a real photo of a piece, put it in `public/` and add `photo: "/its-name.jpg"` to that product. Pieces without
one use pictures of their 3D model. To redo those, leave `npm run dev` running and run `npm run pieces` in another
terminal. It needs Google Chrome. Add names to redo only some: `npm run pieces oval-solitaire`. It also makes the
picture that shows when a link to a piece is texted or posted, in `public/share/`.

If you replace a photo, give the new one a new name. Resized copies of the old one are kept for four hours.

## The animations

The home page opens with number 13, out of thirteen. Open [/animations](http://localhost:3000/animations) to see them side
by side, and open any of them to try the whole home page with it at the top. Then put its id in `HOME_FILM` in
`lib/films/index.ts`. Our story has one of its own, which isn't on that page.

Nothing on the site links to the comparison page, and search engines are told to skip it. The ones that aren't on the home
page are never downloaded there, so they can stay. To drop one for good, delete its lines in `lib/films/index.ts`,
`lib/films/scenes.ts`, `components/film-preview.tsx` and `app/animations/page.tsx`, the file that `scenes.ts` pointed to,
and its pictures in `public/films/`. Then run `npm run build`, which names anything that was missed. The one to be careful
with is number 6: Our story ends on its ring, so keep `lib/films/skyline.ts` and `public/films/skyline-yellow.webp`.

Anyone can turn the animations off at the bottom of every page. The site also holds still by itself on devices set to
reduce motion.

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
