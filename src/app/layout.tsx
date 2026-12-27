import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  JetBrains_Mono,
  Space_Grotesk,
  Syne,
} from "next/font/google";
import { MotionProvider } from "@/components/motion";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["700"],
});

const syne = Syne({
  variable: "--font-display-custom",
  subsets: ["latin"],
  weight: ["700", "800"],
});

export const metadata: Metadata = {
  title: "ZK-Whisper",
  description: "Zero-knowledge whistleblowing platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={[plusJakarta.variable, jetbrainsMono.variable, spaceGrotesk.variable, syne.variable, "h-full antialiased"].join(" ")}
    >
      <body className="min-h-full flex flex-col bg-[var(--warm-platinum)] text-[var(--midnight-navy)]">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}