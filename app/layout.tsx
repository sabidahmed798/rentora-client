import { Geist, Geist_Mono } from "next/font/google";
import type { Metadata } from "next";

import "./globals.css";
// import { ThemeProvider } from "@/components/theme-provider";
// import { Navbar } from "@/components/navbar"
// import { cn } from "@/lib/utils";
import { Navbar } from "../components/navbar";
import { Footer } from "../components/footer";
import { cn } from "../lib/utils";
import { ThemeProvider } from "../components/theme-provider";
import { Toaster } from "../components/ui/toast";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

// Every page without its own `metadata` (homepage, login, most dashboard
// routes) inherits this title; pages that set one get the " | Rentora" tail
// from the template.
export const metadata: Metadata = {
  title: {
    default: "Rentora — Rent equipment near you",
    template: "%s | Rentora",
  },
  description:
    "Rentora is a rental marketplace: browse approved equipment to rent by the day, week or month, or list your own gear and earn.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "antialiased",
        fontMono.variable,
        "font-sans",
        geist.variable,
      )}
    >
      <body>
        <ThemeProvider>
          <Navbar />
          {children}

          <Footer />

          {/* Mounted once at the root so toast.add() works on every route,
              not just inside the dashboard. */}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
