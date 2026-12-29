import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "PMAR ARENA — 3D Multiplayer Arena Shooter",
  description:
    "PMAR Arena is a complete 3D multiplayer arena shooter with Team Deathmatch, Free For All, Survival and Practice modes, bots, online private rooms, progression and rankings.",
  applicationName: "PMAR ARENA",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#05070c",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="h-screen w-screen overflow-hidden bg-[#05070c] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
