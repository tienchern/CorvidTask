import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wishboard — Focus & Quest Ledger",
  description:
    "Server-authoritative gamified wishboard, Notion sync ledger, and Loom focus timer.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Wishboard",
  },
  icons: {
    icon: "/icons/icon-192.svg",
    apple: "/icons/icon-192.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#08090d",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#08090d] text-[#ece6d8] selection:bg-[#c9384a]/40 selection:text-[#ece6d8]">
        {children}
      </body>
    </html>
  );
}
