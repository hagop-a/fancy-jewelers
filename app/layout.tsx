import type { Metadata, Viewport } from "next";
import { Albert_Sans, Marcellus } from "next/font/google";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { TextDialog } from "@/components/text-dialog";
import { MOTION_SCRIPT } from "@/lib/motion";
import { FILES_ONLY } from "@/lib/base";
import { siteUrl } from "@/lib/server/links";
import { directionsHref, shop } from "@/lib/shop";
import "./globals.css";

const display = Marcellus({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const text = Albert_Sans({ subsets: ["latin"], variable: "--font-text" });

const address = siteUrl();

/** Tells search engines this is a real shop, and where it is. */
const business = {
  "@context": "https://schema.org",
  "@type": "JewelryStore",
  "@id": address ? `${address}/#shop` : undefined,
  name: shop.name,
  slogan: shop.motto,
  description: "Custom rings, name pendants, fine jewelry and repairs, made in-house.",
  founder: { "@type": "Person", name: shop.owner, jobTitle: "Jeweler" },
  image: address ? `${address}/opengraph-image.png` : undefined,
  telephone: shop.call.label,
  url: address ?? undefined,
  hasMap: directionsHref,
  sameAs: [shop.instagram.href],
  address: {
    "@type": "PostalAddress",
    streetAddress: shop.address.street,
    addressLocality: shop.address.city,
    addressRegion: shop.address.state,
    postalCode: shop.address.zip,
    addressCountry: "US",
  },
};

export const metadata: Metadata = {
  metadataBase: address ? new URL(address) : undefined,
  // The copy on GitHub Pages is for showing people, not for finding in a search.
  robots: FILES_ONLY ? { index: false } : undefined,
  title: { default: "Fancy Jewelers, Westland MI", template: "%s | Fancy Jewelers" },
  description: "Custom rings, name pendants, fine jewelry and repairs, all done in-house by Sam Alajajian in Westland, Michigan.",
};

export const viewport: Viewport = { themeColor: "#f5f6f6" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below marks this element before React starts, so React has to be told not to mind.
    <html lang="en" data-scroll-behavior="smooth" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: MOTION_SCRIPT }} />
        <Header />
        {children}
        <Footer />
        <TextDialog />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, "\\u003c") }} />
      </body>
    </html>
  );
}
