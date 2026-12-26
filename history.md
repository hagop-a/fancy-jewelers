# Fancy Jewelers: project history

This is the record of the chat in which Hagop and Claude Code built this website. It began on December 25, 2026, at 4:32 pm Eastern time. This file was last updated that evening, at 7:56 pm.

Hagop's messages are word for word, and so are Claude Code's full answers. The short status notes it posted while working are folded into the account of what was done. There are two small edits: ad-tracking codes are taken off one link, and the headings inside one answer are bold text here.

**Contents**

1. [Where things stand](#where-things-stand)
2. [The chat, in order](#the-chat-in-order)
3. [Decisions and reasons](#decisions-and-reasons)
4. [What's on the site](#whats-on-the-site)
5. [Where things are in the code](#where-things-are-in-the-code)
6. [Bugs found and fixed](#bugs-found-and-fixed)
7. [What was checked, and what wasn't](#what-was-checked-and-what-wasnt)
8. [What the research found](#what-the-research-found)
9. [Still to do](#still-to-do)

## Where things stand

As of the last update:

- **Built:** all three parts. A ring is made step by step as you scroll the home page, customers can design their own piece, and the shop runs from product page to order confirmation.
- **Not online and not committed:** the site runs only on Hagop's computer.
- **Not connected:** card payments (Stripe), emails (Resend) and the optional language model (Claude) have only been tested against stand-ins, which are pretend versions of those services.
- **Samples:** the 19 pieces and their prices are made up. The checkout refuses real cards until they're replaced.
- **Waiting on Sam:** his logo, photos, store hours and return policy, and a check of his story and the motto.

To run it, use `npm install`, then `npm run dev`, and open http://localhost:3000. http://localhost:3000/setup shows what still needs connecting. The [README](README.md) covers everyday changes such as prices and phone numbers.

## The chat, in order

### 4:32 pm: the first request

**Hagop:**

> Help me make a fancy jewelers website:
>
> https://www.vrai.com/en-GB/fine-jewelry-collection
>
> https://mejuri.com/world/en
>
> Make the design: simple, elegant, modern
>
> main animation as you scroll down: I want it to be a construction of a ring
>
> Ask me questions along the way

Claude Code read both sites and found the project folder empty apart from a git settings file. It noted that both sites use lots of white space, very little copy and big imagery, then asked four questions. Hagop answered them at 4:35 pm:

| Question | Choices offered | Answer |
|---|---|---|
| How should the ring look as it is constructed on scroll? | Real-time 3D, fine line drawing, or sketch into 3D | Real-time 3D |
| Which overall mood and palette do you want? | Light and airy, dark and dramatic, or a dark ring with a light shop | Light and airy |
| How much of a site should the first version be? | Homepage only, homepage + shop pages, or full store | "Option 2, and we will add option 3 later" |
| Is this for a real jeweler, with an existing name and product photos? | Invent a brand; real, I have assets; or real, no photos yet | Real, I have assets |

### 4:34 pm: what the scope question meant

**Hagop**, while the four questions were still open:

> what do you mean how much of a site should be first version?

**Claude Code**, at 4:35 pm:

> I meant how much to build now and how much to leave for later. The three options were:
>
> 1. **Homepage only:** one page with the ring animation, your collections and your story. Visitors can look, but not shop.
> 2. **Homepage + shop pages:** also has a page to browse and filter jewelry, a page for each piece, and a shopping bag. The checkout button wouldn't take real payments yet.
> 3. **Full store:** customers can actually pay, and you can manage orders and products.
>
> You picked 2 now and 3 later, which is what I'd do too. I'll build it so payments can be added without starting over. If that's not what you meant, just tell me.
>
> **The plan so far**
> - **Look:** light and airy, with a near-white background, black text and yellow gold as the only accent.
> - **Main animation:** a realistic 3D ring that builds as you scroll. The gold band forms, the setting rises, the prongs open, the diamond lowers in, and the prongs close around it. The finished ring then turns in the light and leads into the shop.
>
> **What I need from you**
> 1. **What is the jeweler's name?** If there's a tagline, city or existing website, send those too.
> 2. **Can you add your logo and photos to the project?** Make a folder called `assets` inside `fancy-jewelers` and drop them in. Rough filenames are fine.
> 3. **Which ring should the animation build?** If you have a signature ring, tell me which photo it is and I'll model the 3D version on it. Otherwise I'll make a classic round solitaire in yellow gold.
> 4. **Do you have a product list with prices?** A rough list or spreadsheet works. If not, I'll use clearly marked placeholders.
>
> The name is enough for me to start. I can begin with the ring and add the photos and products as you send them.

### 4:37 pm: the shop's details

**Hagop:**

> Sam Alajajian
>
> lookup: fancy jewelers westland mi
>
> Highlights: Repair services · In-store pickup  
> Address: 8339 N Wayne Rd, Westland, MI 48185
>
> Phone: (248) 569-7600
>
> 5-star reviews on Google (80 reviews) check it out

**Claude Code:**

> Thanks, that's enough to start. I'll look up the store first so the site uses real details.

It searched for the shop, tried to read the Google reviews without success, and set up the project. What turned up is under [What the research found](#what-the-research-found).

The logo, photos, signature ring and price list it had asked for haven't come yet. Pictures made from the site's own 3D models, a ring of its own design and sample prices stand in for them.

### 4:38 pm: the Instagram

**Hagop:**

> the instagram: https://www.instagram.com/fancyjewelers/

The bio gave the number for texts, (248) 722-0413. The posts showed what Sam makes: names in script set with diamonds, crowned initials, framed gold bars, crosses and tennis chains. Those became the sample pieces. None of the shop's photos are used on the site.

### 4:39 pm: keep going without waiting

**Hagop:**

> If I dont answer in the next two minutes if you have a question, continue iterating, make this the best website ever, make the animations amazing and continue looking for bugs:
>
> Story:

The message ended there, and the story came five minutes later. From this point on, Claude Code made choices itself instead of stopping to ask. They're listed under [Decisions and reasons](#decisions-and-reasons).

### 4:44 pm: Sam's story, and a motto

**Hagop:**

> Story: (make this sound better, this is a quick run of consciousness type description):  
> Sam is a jeweler that does everything in-house. He does all types of repairs, custom designs, makes rings himself, laser cuts, polishes, benchwork, etc. He is an immigrant from Lebanon who moved to Canada as a refugee escaping the war and leaving his family behind. He started working in Toronto for ten years, until he met the love of his life and moved to metro Detroit, where he started a family and took on the family business. Interestingly, his father in law was a long time person in jewelry as well, so they ran the store together, and Sam takes over. Recently there was a fire in the Advance building where they lost everything and had to rebuild, Sam has experience persevering so he just rennovated and moved locations at his new place in Westland. He looks forward to serving the wonderful community here. Sam has integrity, honest, and has amazing prices. He always works with everyone whenever he can. Highest quality with the best pricest to make sure everyone who wants jewelry, can have jewelry;
>
> next make a motto for the jewelry store

**The story as it reads on the site**, under the heading "Sam has started over before.":

> **Lebanon.** Sam left Lebanon as a refugee of the war. He had to leave his family behind.
>
> **Toronto.** He landed in Canada and worked in Toronto for ten years. Then he met the love of his life.
>
> **Metro Detroit.** He moved here and they started a family. His father-in-law had spent a long career in jewelry, and the two of them ran the family store together until Sam took it over.
>
> **The fire.** Then a fire in the Advance Building took everything in the store.
>
> **Westland.** Sam rebuilt. He renovated a new place on North Wayne Road, set up his bench again and opened the doors.
>
> He'll be honest about what a piece needs, he keeps his prices low, and he works with people whenever he can. If you want jewelry, Sam wants you to have it.

**The motto:** "Fancy is for everyone." It uses the shop's name and sums up the end of the story, that everyone who wants jewelry can have it. It's the headline of the home page. It's also in the footer and on the picture that shows when someone shares a link to the site.

### 4:40 to 5:29 pm: building the first version

In the order it was built:

1. **The 3D engine.** It was written for this site on top of three.js. Light is traced through every facet of a diamond, so the stones flash the way real ones do. Metal can glow, cool and take a polish. The first ring appeared at 4:49 pm.
2. **The scroll animation.** In this first version a gold bar bent into a band, heat joined the ends, the setting rose, the diamond dropped in and the prongs closed. At the end, visitors could change the cut and the metal.
3. **The pieces.** 19 sample pieces were modeled, then pictured in three golds from two angles. That made 114 pictures.
4. **The name pendant maker.** A name is cast in 3D as you type it. It was tried with names such as Christopher, José, سامي in Arabic and Հակոբ in Armenian.
5. **The pages.** Home, shop, product, bag and "not found". A gold line runs down Sam's story and breaks at the fire.
6. **Fixes.** The lighting, lettering and edges of the gold pieces were reworked. The first production build passed at 5:19 pm.

### 5:29 pm: a richer ring, "customize your own piece" and checkout

**Hagop:**

> Some current notes: make the ring design more intricate in the animation, maybe show an animation of also making diamonds smaller,
>
> At the bottom, have "customize your own piece option":  
> similar (use as reference): https://jewelry-studio.ai/sketch-to-design/  
> https://jewelerstudio.ai
>
> However make sure that it is in our customization
>
> Use basic free model for now but later I will add llms
>
> Next add part 3 where we add a shopping feature checkout end to end (all I have to do is add various admin links

**The ring (5:37 to 5:53 pm).** The ring and its animation were rewritten. There are now seven steps, each with a caption:

1. Sam starts with a straight bar of gold.
2. Heat joins the ends.
3. A diamond starts out rough.
4. Then it gets smaller, and brighter.
5. Next comes the setting.
6. The small diamonds go in one by one.
7. The big one goes in last.

The rough crystal is sawn, and the piece that comes off becomes the small stones. The rest is ground down one flat face at a time. The ring itself gained arches up to the stone, small diamonds along the band held by beads of gold, a beaded edge, and a hidden circle of stones under the big one. In the shop, all six solitaires can have this diamond band for a sample price of $950 more.

**Customize your own piece (5:55 to 6:28 pm).** Both reference sites follow the same path: describe a piece, adjust it, see a picture, then refine it or ask for a price. This site does the same in its own design, with one difference. The preview is a live 3D piece to turn and change, not a generated picture.

- Customers start with words, a drawing or an uploaded picture. A drawing or picture is cast in gold.
- They adjust the piece, then ask Sam for a price or copy a link to the design.
- The "basic free model" is a reader built into the site. It works from rules, so it needs no account and costs nothing.
- For language models later, there's one place to plug one in: [lib/server/readers.ts](lib/server/readers.ts). An option for Claude is already written there, and it switches on when a key is added.

**Checkout (6:28 to 6:36 pm).** The shop now runs from bag to confirmation, with order emails to Sam and the customer.

- Customers pay by card on Stripe's own page, or at the store. They can pick up for free or have it shipped, insured, for $35.
- The server works out every price from the catalog, so a total can't be altered in the browser.
- With no accounts connected, checkout runs a practice payment on Hagop's computer. On a live site, the order becomes a ready-made text to Sam.
- The "admin links" are all in one file, [.env.example](.env.example), with the address where each value comes from.

### 6:34 pm: a build error

**Hagop** pasted this from the browser:

<details>
<summary>Build Error: Export describeName doesn't exist in target module</summary>

```text
Build Error



Export describeName doesn't exist in target module
./lib/order.ts (3:1)

Open in Editor
Error: Export describeName doesn't exist in target module
  1 | import { findProduct, isMetal, METAL_LABEL, priceOf, type Made, type Metal } from "./catalog";
  2 | import { isEmail, isPhone, showPhone, tidy, tidyLines } from "./contact";
> 3 | import { cleanName, describeName, type NameStyle } from "./jewel/names";
    | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  4 | import { selling, shop } from "./shop";
  5 |
  6 | /**

The export describeName was not found in module [project]/lib/jewel/names.ts [app-client] (ecmascript).
Did you mean to import lettersIn?
All exports of the module are statically known (It doesn't have dynamic exports). So it's known statically that the requested export doesn't exist.

Import traces:
  Client Component Browser:
    ./lib/order.ts [Client Component Browser]
    ./lib/bag.ts [Client Component Browser]
    ./components/header.tsx [Client Component Browser]
    ./components/header.tsx [Server Component]
    ./app/layout.tsx [Server Component]

  Client Component SSR:
    ./lib/order.ts [Client Component SSR]
    ./lib/bag.ts [Client Component SSR]
    ./components/header.tsx [Client Component SSR]
    ./components/header.tsx [Server Component]
    ./app/layout.tsx [Server Component]
```

</details>

**Claude Code**, at 6:35 pm:

> You caught the site mid-edit: `lib/order.ts` was saved before the matching change to `lib/jewel/names.ts`. I'm applying that half now, then checking that the page builds.

All pages loaded again within the minute.

### 6:36 to 7:02 pm: the last round of checks and fixes

- All the product pictures were taken again. With the diamond bands there are now 150.
- The site got its icon, share picture, README and setup page.
- A tour of the finished build turned up the most serious bug of the day: the customize preview was blank. After the fix, every kind of page was compared between the finished and development sites, at desktop and phone sizes.
- Visitors who turn motion off, or whose browser can't draw 3D, got proper versions of the pages.
- Two animations were added. Pieces glide into place when you filter the shop, and fly into the bag when you add them.

### 7:03 pm: the handover

**Claude Code:**

> Written for: people around metro Detroit looking for jewelry or repairs.
>
> All three parts of the site are built, and it's running at http://localhost:3000. Card payments and emails are ready but not connected, so I've only tested them against stand-ins for Stripe, Resend and Claude. Nothing is committed yet.
>
> **What's there**
> - **Ring animation:** scrolling now bends and solders the band, then saws and grinds a rough diamond smaller. The offcut becomes the small stones, which are set one by one before the big one goes in.
> - **Customize your own piece:** customers describe it, draw it or upload a picture, see it in 3D, and send it to Sam for a price. A free built-in reader handles descriptions for now.
> - **Shop and checkout:** customers can pay by card or at the store, with pickup or shipping. Pieces now glide into place when you filter, and fly into the bag when you add them.
>
> This last round also caught a serious bug: the customize preview was completely blank in the finished build, though it worked in development. It's fixed, and every page now matches between the two, apart from the practice-payment option that only development shows. I tested in Chrome only, so try it on a real iPhone.
>
> **What you need to add**
>
> Copy [.env.example](.env.example) to `.env.local` and fill these in. http://localhost:3000/setup shows what's still missing.
>
> | For | Add | Until then |
> |---|---|---|
> | Card payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Pay at the store, or text the order |
> | Emails to Sam | `RESEND_API_KEY`, `ORDERS_EMAIL` | Customers get a ready-made text to send |
> | Emails to customers | `MAIL_FROM` (needs your own domain) | No email copy |
> | Links in emails | `SITE_URL` | Uses the address the visitor is on |
> | Claude, later | `ANTHROPIC_API_KEY` | The free reader |
>
> With Claude on, each description costs a little and Anthropic keeps it for 30 days. If Claude declines one, another Claude model or the free reader answers.
>
> **Before taking real money**
> - **Pieces and prices are samples.** Live cards stay blocked until you replace them in [lib/catalog.ts](lib/catalog.ts) and set `CATALOG_IS_SAMPLE` to `false`.
> - **Tax and shipping are my guesses:** 6% Michigan tax and $35 shipping, set in [lib/shop.ts](lib/shop.ts). Shipping isn't taxed, because [Michigan stopped taxing separately charged delivery in 2023](https://www.michigan.gov/taxes/business-taxes/sales-use-tax/delivery-and-installation-charges). Check both with his accountant.
>
> **Questions for Sam**
> 1. Can he send his logo, photos of real pieces, store hours and return policy?
> 2. Is his story right, and does he like the motto, "Fancy is for everyone."?
> 3. Is the Google rating still 5.0 from 80 reviews? I couldn't read the reviews, so the site uses your numbers.
> 4. Does he know about two confusing listings? [Discount Jewelry Center](https://www.yellowpages.com/westland-mi/mip/discount-jewelry-center-4744273) shows his Westland address, and an [old Fancy Jewelers listing](https://www.yellowpages.com/southfield-mi/mip/fancy-jewelers-475741509) still says Southfield.

### 7:07 pm: other mottos

**Hagop:**

> give me a list of other mottos

**Claude Code:**

> Written for: people around metro Detroit looking for jewelry or repairs.
>
> **Jewelry for everyone, at a good price**
> - Come as you are. Leave Fancy.
> - Fancy without the fancy price.
> - Everyone deserves a little Fancy.
> - Go ahead, be Fancy.
>
> **Made by Sam**
> - From Sam's bench to your hand.
> - Your idea. Sam's hands.
> - If you can picture it, Sam can make it.
> - Made by someone you can meet.
>
> **Honest work and repairs**
> - Good gold. Honest price.
> - Bring it in broken. Take it home Fancy.
> - Know your jeweler.
>
> **His story**
> - Tested by fire.
> - Gold survives fire. So did we.
>
> I'd still keep **"Fancy is for everyone."** It uses the shop's name and says what you told me matters most to Sam: anyone who wants jewelry should be able to have it. If you want a change, my pick is **"Come as you are. Leave Fancy."** It makes the same promise with more personality.
>
> The two fire lines are strong, but ask Sam first, since he lost everything in that fire. They'd also suit his story section better than the top of the home page.
>
> I haven't checked whether another jeweler already uses any of these. Tell me which one you like and I'll change it across the site, including the picture that shows when someone shares the link.

No new motto has been picked, so the site still says "Fancy is for everyone."

### 7:07 pm: this file

**Hagop:**

> make sure to write everything from this chat in history.md

While writing it, Claude Code looked up the shop's old listing and fancyjewelers.com again. What that showed is under [What the research found](#what-the-research-found).

**Claude Code**, at 7:18 pm:

> Written for: you, and anyone who picks this project up later.
>
> The whole chat is now in [history.md](history.md). I checked it against the saved chat: every message you sent is there word for word, and so are my full answers. My short status updates are summarized, not copied.
>
> After the conversation, it covers:
> - decisions and the reasons for them
> - what's on the site and where it lives in the code
> - bugs fixed, and what was and wasn't tested
> - research with links, and what's left to do
>
> **New questions for Sam:** I found two things I hadn't told you about his [old Southfield listing](https://www.yellowpages.com/southfield-mi/mip/fancy-jewelers-475741509). I couldn't open the listing itself, so both come from search results.
> - **Does he own fancyjewelers.com?** The listing mentions it. If he does, the site and its emails could use it. It came back as an empty page when I tried it.
> - **Can he get the listing fixed?** Its main website link seems to go to a prank address.
>
> **Before you push to GitHub:** the file isn't part of the website, but anyone who can open your repo will be able to read it, including Sam's story in your original words. Nothing is committed yet.
>
> If we keep going in this chat, I'll keep adding to the file.

### 7:53 pm: the prank link on the old listing

**Hagop**, quoting one of those questions:

> Can he get the listing fixed? Its main website link seems to go to a prank address.  
> show me

**Claude Code:**

> I've opened the listing in your browser. If no new tab appeared, [here it is](https://www.yellowpages.com/southfield-mi/mip/fancy-jewelers-475741509).
>
> **What to look for:** hover over the website button without clicking it, and read the address at the bottom of the window. (In Safari, turn on View > Show Status Bar first.) It should say `deeznuts.com`, which is what search results give as the listing's main website. Yellow Pages blocks automated browsers, so I couldn't see the page myself or take a picture of it. If yours shows something else, tell me.
>
> **How Sam can fix it for free:**
> 1. Go to [yellowpages.com](https://www.yellowpages.com/) and choose **Claim Your Listing**, or call 1-866-794-0889.
> 2. Confirm it with the code they send to the phone number on the listing. That's (248) 569-7600, the shop's current number, so he should get it.
> 3. Replace the website link, and change the address to 8339 N Wayne Rd, Westland.
>
> I'd correct the listing rather than remove it, because it already has his working number. I haven't tried these steps myself, so the screens may look a little different, and he may get a sales pitch for paid ads.
>
> The same search turned up a second directory that gives fancyjewelers.com as the shop's site, so it's worth asking him whether he still has that address.
>
> I've added all of this to [history.md](history.md).
>
> Sources: [Yellow Pages](https://www.yellowpages.com/), [how claiming works](https://www.mostlyblogging.com/superpages-business-listing/), [editing a claimed listing](https://rank-rebels.com/knowledgebase/business-directory/yellow-pages/edit-yellow-pages-listing/)

## Decisions and reasons

| Decision | Made by | Why |
|---|---|---|
| A real-time 3D ring | Hagop | Picked from three options |
| Near-white pages, black text, and gold as the only warm color | Hagop | Picked "light and airy", the closest to VRAI and Mejuri |
| The shop first, checkout after | Hagop | "Option 2, and we will add option 3 later" |
| A free reader now, language models later | Hagop | From the 5:29 pm message |
| Marcellus for headings, Albert Sans for text, buttons with cut corners | Claude Code | Marcellus echoes the lettering in the shop's logo, and the corners echo an emerald-cut stone |
| Pictures made from the site's 3D models | Claude Code | No photos had been sent. A real photo replaces them once it's added to a piece |
| Samples are labeled, kept out of search engines, and can't be bought with a real card | Claude Code | Nobody should be charged a made-up price |
| Card payments on Stripe's own page | Claude Code | Card numbers never touch this site |
| Emails through Resend, with a ready-made text when it isn't connected | Claude Code | An order or a design can always reach Sam |
| A practice payment when there's no Stripe account | Claude Code | The whole purchase can be tried before any account exists |
| 6% tax on pickups and Michigan addresses, none on other states, and $35 shipping as its own untaxed line | Claude Code | Starting points to check with Sam and his accountant |
| Sam prices custom designs, not the site | Claude Code | The preview is a starting point, and he works out the details with the customer |
| Claude (`claude-opus-5-6`) as the first language model | Claude Code | It stays off until there's a key, and the free reader answers whenever it can't |
| The Google rating is plain text on the page, not marked up for search engines | Claude Code | It couldn't be checked, and a shop shouldn't vouch for its own rating |

## What's on the site

| Page | What's there |
|---|---|
| `/` | The ring animation, eight pieces from the case, the name pendant maker, the fancy diamond cuts, Sam's story, his bench, Customize your own piece, and how to visit |
| `/shop` | All 19 pieces, by kind and metal. Sample prices run from $540 for gold hoops to $6,400 for a tennis necklace |
| `/shop/…` | A page for each piece, with a 3D model to turn, a close-up view, its options, and a price that follows them |
| `/custom` | Customize your own piece on its own page. A shared link opens straight on a design |
| `/bag`, `/checkout`, `/order` | The bag, the checkout form and the confirmation |
| `/checkout/practice` | The practice payment, for when Stripe isn't connected |
| `/setup` | What's connected and what's missing. It only exists while developing |
| `/studio` | The photo booth that takes the product pictures. It only exists while developing |

**What customers can customize:** rings, bands, pendants, earrings, bracelets and necklaces, in yellow, white or rose gold.

- **Stones:** diamond, sapphire, ruby, emerald, amethyst, aquamarine, garnet, peridot, pink tourmaline or citrine. The main stone comes in six cuts, from about ½ to 3 carats.
- **Rings:** a plain or diamond band, with or without a halo around the stone.
- **Pendants and earrings:** 14 ready-made shapes (heart, star, moon, sun, cross, crown, cedar, evil eye, butterfly, flower, clover, infinity, paw and lightning), a letter, or the customer's own drawing. Pendants can also spell a name in script or block letters.

## Where things are in the code

The site is built with Next.js 16.5.3, React 19.3.1, TypeScript and three.js 0.188. It also uses stripe 23.4.0 for payments, @anthropic-ai/sdk 1.25.0 for Claude, and zod 4.6.7 to check Claude's answers.

| To find | Look in |
|---|---|
| Phone numbers, address, motto, tax, shipping and return policy | [lib/shop.ts](lib/shop.ts) |
| The pieces, prices and sizes, and the `CATALOG_IS_SAMPLE` switch | [lib/catalog.ts](lib/catalog.ts) |
| Sam's story and most home page sections | [components/home-sections.tsx](components/home-sections.tsx) |
| The ring animation's captions | [components/ring-story.tsx](components/ring-story.tsx) |
| The ring animation's timing and camera | [lib/jewel/story.ts](lib/jewel/story.ts) |
| The ring, the diamond being cut, and the rest of the 3D engine | [lib/jewel/](lib/jewel/) |
| Customize your own piece: what's on screen | [components/custom/](components/custom/) |
| Customize your own piece: designs, the free reader, drawing and picture tracing | [lib/custom/](lib/custom/) |
| Order rules, totals and tax | [lib/order.ts](lib/order.ts) |
| Payments, emails, form limits and the choice of reader | [lib/server/](lib/server/) |
| The addresses that forms and Stripe talk to | [app/api/](app/api/) |
| The product pictures, and the script that takes them | [public/pieces/](public/pieces/), [scripts/render-pieces.mjs](scripts/render-pieces.mjs) |

**Good to know before changing the code**

- Read the guides in `node_modules/next/dist/docs/` before writing Next.js code. This version differs from older ones, as [AGENTS.md](AGENTS.md) says.
- The finished site loads its styles in a different order than `npm run dev`. Page styles still win, because shared components keep their outer styles inside `:where(...)` and `app/globals.css` is in `@layer base`. Keep both habits, and look at `npm run build` with `npm start` before going live.
- Pages stay alive in the background after you leave them. 3D scenes are set up in effects and removed in their cleanup for that reason.
- A page that reads settings or the time as it opens needs `await connection()` inside `<Suspense>` first.
- Product pictures come from the 3D models. After changing a model, run `npm run pieces` while the site is running.
- The development site updates as each file is saved. Save changes that depend on each other together, or the page breaks in between.

## Bugs found and fixed

**Found by Hagop**

- The build error at 6:34 pm, described above.

**Only in the finished build, not while developing**

- The Customize your own piece preview was blank. Two stylesheets both positioned it, and the finished build loaded them in the other order, which left it with no height. The product page had the same conflict without showing it. Both were fixed at the source.
- Made-up product addresses returned status 200 instead of 404, so search engines would have taken them for real pages.
- The order page logged an error, because Stripe's library read the clock before the page allowed it.

**The ring animation**

- The line drawings of the diamond cuts differed between server and browser, and their lines came out dashed. They're now one fixed file.
- The waiting diamond was cut off at the top of the screen, and captions covered the ring on phones.
- The heated seam glowed pink instead of orange, and the sawn-off tip flashed white as it faded.
- The circle of small stones crossed the menu.
- Two short stutters came from graphics being prepared mid-scroll. They're now prepared beforehand.
- Keyboard users couldn't reach the buttons at the end, and the headings skipped a level.
- On very wide screens, the opening gold bar stopped short of the margins.

**The 3D pieces**

- Flat gold faces looked brown from the front. Hanging pieces now have their own lighting.
- Rounded edges folded over themselves, leaving stray triangles and missing lines. The code that turns drawings into metal was rewritten.
- A faint line crossed pendants as they turned, because they swung through the wall behind them. The wall now moves back.
- The block letter F read as an E, so the sample letter is now S.
- The crown floated above letters such as M and U. It now stands on their tallest parts.
- When a browser drops its graphics, the pieces now rebuild themselves. Cleaning up after that used to print 426 warnings and now prints none.

**Customize your own piece**

- The free reader kept the old halo and sapphires for a new idea, turned a ring into a band when someone wrote "the band", and took "forever" as a name when it was an engraving.
- Mirror and Fill it in did nothing on an empty drawing pad.
- The caption overlapped the view buttons, and on phones the heading hid under the preview.
- Halos sat too far from the stone, the cedar looked like a Christmas tree, the clover's stem left a hole, and the posts on moon earrings floated.
- Visitors without 3D saw an empty box. They now get the design in words.
- Names stop at 12 letters, and any extra ones vanished without a word. A message now says so.

**Shop and checkout**

- "Everything" opened with six similar rings. The order is now mixed.
- Changing the metal blanked every photo until the new ones loaded.
- The first version of the fly-to-bag animation missed the bag and showed a pale box around the piece.
- The chosen option at checkout showed a "+" instead of a dot.
- The checkout said customers' details went "nowhere else", but Stripe and the email service see them too. It now says they're only used to fill the order.
- The letter pendant said "From" although it has one price. The bench section promised repairs "fixed on the spot", which nobody had said. Both were taken out.

**With motion turned off, or without 3D**

- The headline was cut off on short laptop screens, the ring was out of sight while choosing its cut and metal, and text slid under the see-through menu. That version has a new layout.
- The photo that stands in for the ring didn't follow the chosen cut and metal. Now it does.

**The instructions**

- The README said that signing in was enough to turn Claude on. The site only looks for a key, so that was corrected.

One warning in the development log doesn't come from the site. A browser extension was changing the page.

## What was checked, and what wasn't

The checks were one-off scripts run during the chat. They aren't part of the project, so there's no test suite to run again.

**Passed on the final version**

- Type checks, lint and the production build. The build prints a warning until `SITE_URL` is set.
- 33 server checks, with stand-ins for Stripe, Resend and Claude. Among other things, they confirmed that:
  - altered totals, forged payment notices and forms sent from other sites are refused
  - the amounts charged come from the catalog, and only the pieces are taxed
  - Sam and the customer each get one email per order
  - a custom design reaches Sam with its picture
  - the free reader takes over when Claude declines
  - everything still works with no accounts connected
- A practice purchase in the browser. A $9,340 order came to $9,900.40 picked up, $9,935.40 shipped within Michigan, and $9,375.00 shipped to Ohio.
- The layout of every kind of page. The development and finished sites match at desktop and phone widths, apart from the practice payment.

**Passed shortly before the last two animations went in, and not repeated after**

- Customize your own piece by words, drawing, picture and phone. Drawing and phone were run again at the end. The free reader had also handled 45 sample descriptions sensibly.
- Links to designs, reloading the page, nonsense links, Arabic and Armenian names, and the phone menu.
- Getting through the home page by keyboard. All 65 stops were in order and visible.
- Wide screens, recovery after a graphics failure, and the versions without motion or 3D.
- Scrolling the whole home page at 60 frames a second on Hagop's computer, with three pauses of up to 0.1 second.

**Not checked**

- Real Stripe, Resend or Claude accounts. No paid service was contacted.
- Any browser except Chrome, or a real phone.
- The Google rating, the store's hours, and the facts in Sam's story.
- Whether another jeweler already uses any of the mottos.

## What the research found

**The shop**

- [Instagram](https://www.instagram.com/fancyjewelers/) had 946 followers. The bio reads "Custom Designs, Pendants, & Engagement Rings", with the Westland address, (248) 722-0413 for texts and (248) 569-7600 for calls. The logo is a diamond over the shop's name in gold serif letters, on a black circle.
- [Yahoo Local](https://local.yahoo.com/retail-shopping/jewelry-retailers/mi/westland/2/) lists Fancy Jewelers at 8339 N Wayne Rd with the same phone number.
- [Discount Jewelry Center](https://www.yellowpages.com/westland-mi/mip/discount-jewelry-center-4744273) is listed at the same address, with the number (734) 266-8200. Nothing explains how the two are connected.
- An [old Fancy Jewelers listing](https://www.yellowpages.com/southfield-mi/mip/fancy-jewelers-475741509) gives 23077 Greenfield Rd, Southfield. A search result places that in the Advance Building, the one that burned in Sam's story.
- Search results give that old listing's main website as deeznuts.com, a joke address, with fancyjewelers.com only among its extra links. Yellow Pages blocks automated browsers, so Claude Code hasn't seen the page itself.
- A second directory, [Manta](https://www.manta.com/c/mm51d61/fancy-jewelers), also gives fancyjewelers.com as the shop's site, according to a search. That address came back as an empty page.
- The Google reviews couldn't be read. The 5.0 rating from 80 reviews comes from Hagop.

**The reference sites**

- [VRAI](https://www.vrai.com/en-GB/fine-jewelry-collection) opens with a video, alternates pictures and text, and describes each piece in one sentence. [Mejuri](https://mejuri.com/world/en) opens with a full-width picture and uses short, playful headlines.
- [Jewelry Studio](https://jewelry-studio.ai/sketch-to-design/) is a free tool that turns descriptions and reference pictures into generated images.
- [Jeweler Studio](https://jewelerstudio.ai) is a paid service that jewelers put on their own websites, from $149 to $849 a month. It also collects customers' names, designs and budgets.

**Tax on shipping**

- Michigan hasn't taxed delivery that's charged on its own line since April 26, 2023. Sources: [Michigan Treasury](https://www.michigan.gov/taxes/business-taxes/sales-use-tax/delivery-and-installation-charges) and the [House Fiscal Agency](https://legislature.mi.gov/documents/2023-2024/billanalysis/House/pdf/2023-HLA-4039-66C5E9EE.pdf).

**Guides followed for payments and email**

- Stripe on [shipping charges](https://docs.stripe.com/payments/during-payment/charge-shipping) and [filling orders](https://docs.stripe.com/checkout/fulfillment), and Resend on [sending email](https://resend.com/docs/api-reference/emails/send-email).

## Still to do

**Ask Sam**

- The four questions in [the handover](#703-pm-the-handover).
- For a list of real pieces with prices.
- Whether he has a signature ring the animation should build instead.
- Whether he owns fancyjewelers.com. If he does, the site and its emails could use it.
- To have the old Southfield listing corrected. The steps are in [the 7:53 pm answer](#753-pm-the-prank-link-on-the-old-listing).

**Before going live**

1. Replace the sample pieces and prices, then set `CATALOG_IS_SAMPLE` to `false`.
2. Connect the accounts in the handover's table. Try payments with Stripe's test key first.
3. Go over tax and shipping with Sam's accountant, including the choice to charge no tax on orders to other states.
4. Choose a host and a domain. Neither has been picked.
5. Try the site on a real iPhone, and in Safari and Firefox.
6. Commit the project.

**If the motto changes**

- Change `motto` in [lib/shop.ts](lib/shop.ts). The home page and footer follow.
- Make a new share picture, [app/opengraph-image.png](app/opengraph-image.png), because the words are part of the image. Update its description in [app/opengraph-image.alt.txt](app/opengraph-image.alt.txt) too. The script that drew it isn't in the project.
- Check the home page headline, since a longer motto may wrap.

**Ideas that weren't built**

- Product pictures that drift slightly as you scroll.
- A line drawing of a laser cut in the bench section.
