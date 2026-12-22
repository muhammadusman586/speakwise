import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import Script from "next/script";
import { themeScript } from "@/lib/theme-script";
import { ClearOnSignOut } from "@/components/app/clear-on-sign-out";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Speakwise — Practise the conversations that get you hired",
  description:
    "Live voice practice for interviews, client calls and vivas. Talk to an AI that stays in role, then get a report on fillers, pace, pauses, grammar and structure.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} h-full scroll-smooth antialiased`} suppressHydrationWarning>
      <head>
        <Script id="theme" strategy="beforeInteractive">{themeScript}</Script>
      </head>
      <body className="min-h-full flex flex-col">
        <ClerkProvider appearance={{ theme: shadcn, userProfile: { elements: { profileSection__danger: { display: "none" } } } }}>
          <ClearOnSignOut />
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
