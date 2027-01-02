import type { Metadata } from "next";

/** The website's public address, used in search results, the sitemap and
 * shared links. To move the site, set SITE_URL in Vercel and redeploy. */
export const SITE_URL = (process.env.SITE_URL || "https://frontend-ebon-nu-37.vercel.app").replace(/\/+$/, "");

const PICTURES = {
  "/share.png": "Is your mutual fund really doing well? Bars show months that went up and down.",
  "/share-game.png": "Will the next month go up or down? Five bars show past months and the sixth is a question mark.",
};

/** What WhatsApp and other apps show with a link. A page that sets its own
 * replaces the layout's as a whole, so all of it is built here. The pictures
 * are 1200 by 630 and name no fund. They carry the company's name and ARN:
 * if those change in company.ts, draw the pictures again. */
export function linkPreview(picture: keyof typeof PICTURES): Metadata["openGraph"] {
  return {
    siteName: "ThinkFin",
    type: "website",
    locale: "en_IN",
    images: [{ url: picture, width: 1200, height: 630, alt: PICTURES[picture] }],
  };
}
