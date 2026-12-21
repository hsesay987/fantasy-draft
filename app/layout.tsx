// app/layout.tsx
import "./globals.css";
import type { Metadata } from "next";
import Providers from "./providers";
import TopBar from "./components/TopBar";
import BottomNav from "./components/BottomNav";
import SiteFooter from "./components/SiteFooter";
import FeedbackWidget from "./components/FeedbackWidget";
import AdShell from "./components/AdShell";
import Script from "next/script";
import localFont from "next/font/local";
import { LimitSheet } from "./components/LimitSheet";

// Two typefaces for the whole app: Outfit for headings, Inter for everything read. The pixel faces below belong to the in-game pixel worlds only.
// All of them are served from app/fonts (OFL, from the @fontsource packages): Google sometimes serves font files from a URL
// with a query string that the Turbopack build can't resolve, which fails the whole build.
const outfit = localFont({
  src: [{ path: "./fonts/outfit-latin-600-normal.woff2", weight: "600" }, { path: "./fonts/outfit-latin-700-normal.woff2", weight: "700" }],
  variable: "--font-outfit",
  display: "swap",
});
const press = localFont({
  src: "./fonts/press-start-2p-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-press",
  display: "swap",
});
const pixelify = localFont({
  src: [{ path: "./fonts/pixelify-sans-latin-500-normal.woff2", weight: "500" }, { path: "./fonts/pixelify-sans-latin-700-normal.woff2", weight: "700" }],
  variable: "--font-pixelify",
  display: "swap",
});
const vt = localFont({
  src: "./fonts/vt323-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-vt",
  display: "swap",
});
const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

// Accented letters outside the latin files (Jokić, Şengün, Shōgun). Each joins the family above by name and is fetched only
// when a page shows one of its characters. next/font needs literal options, so the range is repeated.
/* eslint-disable @typescript-eslint/no-unused-vars -- next/font needs each call assigned to a const */
const pressExt = localFont({
  src: "./fonts/press-start-2p-latin-ext-400-normal.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "press" },
    { prop: "unicode-range", value: "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF" },
  ],
});
const pixelifyExt = localFont({
  src: [{ path: "./fonts/pixelify-sans-latin-ext-500-normal.woff2", weight: "500" }, { path: "./fonts/pixelify-sans-latin-ext-700-normal.woff2", weight: "700" }],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "pixelify" },
    { prop: "unicode-range", value: "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF" },
  ],
});
const vtExt = localFont({
  src: "./fonts/vt323-latin-ext-400-normal.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "vt" },
    { prop: "unicode-range", value: "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF" },
  ],
});
const interExt = localFont({
  src: "./fonts/inter-latin-ext-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "inter" },
    { prop: "unicode-range", value: "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF" },
  ],
});
/* eslint-enable @typescript-eslint/no-unused-vars */

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://toppic.io"),
  title: { default: "TopPic", template: "%s · TopPic" },
  description: "Draft games, daily quizzes and party games for any topic, alone or with friends. Make your own and share it.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adsenseClient =
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "ca-pub-3005130388684291";

  return (
    <html lang="en" className={`h-full ${outfit.variable} ${inter.variable} ${press.variable} ${vt.variable} ${pixelify.variable}`}>
      {adsenseClient && (
        <Script
          id="adsense-loader"
          strategy="afterInteractive"
          data-ad-client={adsenseClient}
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`}
          crossOrigin="anonymous"
        />
      )}
      <body className="h-full">
        <Providers>
          <div className="min-h-screen flex flex-col">
            <TopBar />

            <div className="flex-1 pb-20 md:pb-0">
              <AdShell>{children}</AdShell>
            </div>
            <SiteFooter />
            <BottomNav />

            <FeedbackWidget />
            <LimitSheet />
          </div>
        </Providers>
      </body>
    </html>
  );
}
