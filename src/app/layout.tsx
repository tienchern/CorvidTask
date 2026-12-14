import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Silkbound — Pharloom Wishboard & Focus Ledger",
  description:
    "Server-authoritative gamified quest board, Notion sync ledger, and Silk-thread Pomodoro system.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Silkbound",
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
