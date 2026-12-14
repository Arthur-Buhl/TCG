import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import Nav from "@/components/Nav";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const display = Playfair_Display({ variable: "--font-display", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Code Omerta",
  description: "3 Légendaires, 0,1 %, entre potes.",
};

export const viewport: Viewport = { themeColor: "#0a0908" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {/* Next 16 : les accès cookies (session Supabase) doivent être sous Suspense pour le streaming. */}
        <Suspense fallback={null}><Nav /></Suspense>
        <Suspense fallback={<p className="p-8 text-center text-sm text-zinc-500">Chargement…</p>}>{children}</Suspense>
      </body>
    </html>
  );
}
