import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import { Suspense } from "react";

import { PageLoadSign } from "@/components/layout/PageLoadSign";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { VisitorCounts } from "@/components/layout/VisitorCounts";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

// Plus Jakarta Sans for text and headings, Geist Mono for numeric data cells.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // "./" is each page's own address without its "?" part.
  alternates: { canonical: "./" },
  // WhatsApp asks for the address too. The picture is opengraph-image.jpg in
  // this folder; keep it under 600 KB or WhatsApp leaves it out.
  openGraph: { siteName: "ThinkFin", type: "website", locale: "en_IN", url: "./" },
  title: "ThinkFin — Free mutual fund information",
  description: "Search any mutual fund and see how it has done, in plain words.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${jakarta.variable} ${geistMono.variable} antialiased`}>
        {children}
        <SiteFooter />
        <VisitorCounts />
        <Suspense fallback={null}>
          <PageLoadSign />
        </Suspense>
      </body>
    </html>
  );
}
