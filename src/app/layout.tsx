import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { AppShell } from "@/components/shell/AppShell";
import "./globals.css";

const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Seeker", template: "%s · Seeker" },
  description: "Raspberry Pi-based computer monitoring and management: live metrics, probable causes of slowdowns, data-based recommendations and remote control. Demo with simulated data.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = { themeColor: "#05070a" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${grotesk.variable} ${jetbrains.variable} antialiased`}>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
