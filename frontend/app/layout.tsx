import type { Metadata } from "next";
import { Geist } from "next/font/google";
import type { ReactNode } from "react";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  applicationName: "CreatorFlow",
  title: {
    default: "CreatorFlow — Workspace Produksi Konten",
    template: "%s · CreatorFlow",
  },
  description:
    "Rencanakan ide, tulis naskah, atur jadwal, kelola aset, dan catat performa konten dalam satu workspace.",
  icons: {
    icon: [{ url: "/brand/icon.svg", type: "image/svg+xml" }],
    shortcut: ["/brand/icon.svg"],
    apple: ["/brand/icon.svg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="min-h-full flex flex-col bg-canvas text-ink font-sans"
        suppressHydrationWarning
      >
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink focus:shadow-sm focus:ring-2 focus:ring-app-accent"
        >
          Lewati ke konten utama
        </a>
        {children}
      </body>
    </html>
  );
}
