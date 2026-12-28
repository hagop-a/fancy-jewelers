# Gift wrap

The wrapping paper that covered the home page for Christmas 2026. Holding and dragging tears it off.
The site doesn't use it.

To bring it back, put it above `<Home />` in `app/page.tsx`:

```tsx
import { GiftWrap } from "@/archive/gift-wrap/gift-wrap";

<>
  <GiftWrap />
  <Home film={HOME_FILM} />
</>
```

The words on the tag are `GREETING` and `NAME` at the top of `gift-wrap.tsx`.
