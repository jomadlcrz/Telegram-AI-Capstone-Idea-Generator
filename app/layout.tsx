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

export const metadata: Metadata = {
  title: "AI Capstone Idea Generator — Telegram Bot",
  description:
    "Generate thesis-ready IT & CS capstone ideas in Telegram with problem statements, UN SDG alignment, Chapter 1 proposal starters, 3NF DB schemas, and Markdown export.",
  openGraph: {
    title: "AI Capstone Idea Generator — Telegram Bot",
    description:
      "Thesis-ready IT & CS capstone ideas in Telegram with Chapter 1 proposal starters, 3NF DB schemas, and Markdown export.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "AI Capstone Idea Generator — Telegram Bot",
    description:
      "Generate thesis-ready IT & CS capstone ideas right inside Telegram.",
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
