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
import { Inter, Press_Start_2P, VT323, Pixelify_Sans } from "next/font/google";
import localFont from "next/font/local";
import { LimitSheet } from "./components/LimitSheet";

// Two typefaces for the whole app: Outfit for headings, Inter for everything read. The pixel faces below belong to the in-game pixel worlds only.
// Outfit is served from app/fonts (OFL, from @fontsource/outfit): Google now serves it from a URL with a query string
// that the Turbopack build can't resolve, which fails the whole build.
const outfit = localFont({
  src: [{ path: "./fonts/outfit-latin-600-normal.woff2", weight: "600" }, { path: "./fonts/outfit-latin-700-normal.woff2", weight: "700" }],
  variable: "--font-outfit",
  display: "swap",
});
const press = Press_Start_2P({ weight: "400", subsets: ["latin"], variable: "--font-press", display: "swap" });
const pixelify = Pixelify_Sans({ weight: ["500", "700"], subsets: ["latin"], variable: "--font-pixelify", display: "swap" });
const vt = VT323({ weight: "400", subsets: ["latin"], variable: "--font-vt", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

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
