import type { Metadata } from "next";
import { Anton, DM_Sans } from "next/font/google";
import "./globals.css";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "STUMPIPL — All-Time IPL Draft & Season Simulator",
  description:
    "StumpVerse-inspired All-Time IPL (2008–2026) Draft, Custom Deck Builder & 74-Match Season Simulator with Impact Player Rules.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${anton.variable} ${dmSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#070d12] text-slate-100 font-sans">
        {children}
      </body>
    </html>
  );
}
