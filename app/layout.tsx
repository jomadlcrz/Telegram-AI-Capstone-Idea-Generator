import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://telegram-ai-capstone-idea-generator.vercel.app"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "AI Capstone Idea Generator for Telegram — BSIT & BSCS Thesis Tool",
    template: "%s | AI Capstone Idea Generator",
  },
  description:
    "Free Telegram bot for BSIT and BSCS students. Generate capstone project ideas, Chapter 1 Statement of the Problem starters, 3NF database schemas, UN SDG alignment, and Markdown exports.",
  keywords: [
    "capstone idea generator",
    "telegram capstone bot",
    "BSIT capstone project ideas",
    "BSCS thesis title generator",
    "AI capstone proposal generator",
    "Chapter 1 statement of the problem generator",
    "3NF database schema generator",
    "IT capstone project ideas with tech stack",
  ],
  authors: [{ name: "jomadlcrz", url: "https://github.com/jomadlcrz" }],
  creator: "jomadlcrz",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
    },
  },
  openGraph: {
    title: "AI Capstone Idea Generator for Telegram — BSIT & BSCS Thesis Tool",
    description:
      "Generate BSIT and BSCS capstone project ideas, Chapter 1 proposal starters, 3NF database schemas, and Markdown files right inside Telegram.",
    url: SITE_URL,
    siteName: "AI Capstone Idea Generator",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Capstone Idea Generator for Telegram",
    description:
      "Free Telegram bot for BSIT & BSCS capstone ideas, Chapter 1 SOP starters, 3NF schemas, and Markdown export.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
