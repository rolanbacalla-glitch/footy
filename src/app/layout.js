import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import PwaProvider from "../components/insights/PwaProvider";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const APP_BASE_URL =
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://footy.rolanbacalla.online";

const APP_TITLE = "Football Insights — Live Tactical Intelligence";
const APP_DESCRIPTION =
  "Live football scores, daily fixtures, Premier League standings, club news, and tactical match analysis in one clean workspace.";

export const metadata = {
  metadataBase: new URL(APP_BASE_URL),
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  manifest: "/manifest.json",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: "Football Insights",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    url: "/",
    images: [
      {
        url: "/pwa-512x512.png",
        width: 512,
        height: 512,
        alt: "Football Insights",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: ["/pwa-512x512.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Football",
  },
  icons: {
    icon: [
      { url: "/favicon-64x64.png", sizes: "64x64", type: "image/png" },
      { url: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/favicon-64x64.png"],
  },
  keywords: [
    "Football Insights",
    "Premier League Analytics",
    "Live Scores",
    "Pass Network",
    "Tactical Data",
    "xG",
    "Football Analysis",
  ],
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#141518",
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Football Insights",
  applicationCategory: "SportsApplication",
  operatingSystem: "All",
  description: APP_DESCRIPTION,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "GBP",
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en-GB"
      className={`dark ${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#141518] text-[#F2F3F5] antialiased selection:bg-[#D2F865]/30 selection:text-[#D2F865]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c"),
          }}
        />
        {children}
        <PwaProvider />
      </body>
    </html>
  );
}
