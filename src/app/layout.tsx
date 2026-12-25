import type { Metadata, Viewport } from "next";
// Self-hosted type: Figtree for the interface, Fraunces for names and titles.
import "@fontsource-variable/figtree";
import "@fontsource-variable/fraunces/opsz.css";
import "./globals.css";
import { TripPersistence } from "@/components/TripPersistence";

export const metadata: Metadata = {
  title: "Vazhi · Tamil Nadu trip planner",
  description:
    "A map-first trip planner for Tamil Nadu: save the places you want to see, plan each visit, see how far they are from home and review the ones you have been to.",
  applicationName: "Vazhi",
};

export const viewport: Viewport = {
  themeColor: "#fdfcf9",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <TripPersistence />
      </body>
    </html>
  );
}
