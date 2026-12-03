import type { Metadata } from "next";
import { preload } from "react-dom";
import "./fonts.css";
import "./globals.css";
import "./scope-flow-redesign.css";
import "./practice-builder.css";
import "./practice-experience.css";
import "./mobile-practice.css";
import "./scope-syllabus-mobile.css";
import "katex/dist/katex.min.css";
import { PwaRegister } from "./pwa-register";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://upscpuraan.vercel.app"),
  title: {
    default: "UPSC.PYQ.Practise — Official PYQ Practice",
    template: "%s | UPSC.PYQ.Practise",
  },
  description:
    "Practise exact previous-year questions from UPSC CSE, CAPF, CDS and NDA papers.",
  applicationName: "UPSC.PYQ.Practise",
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    title: "UPSC.PYQ.Practise — Official PYQ Practice",
    description:
      "Browse and practise exact previous-year questions by exam, subject and topic.",
    images: [{ url: "/og-upsc-pyq-practise.png", width: 1536, height: 1024, alt: "UPSC.PYQ.Practise official PYQ archive" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "UPSC.PYQ.Practise — Official PYQ Practice",
    description:
      "Browse and practise exact previous-year questions by exam, subject and topic.",
    images: ["/og-upsc-pyq-practise.png"],
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  preload("/fonts/inter-1ab1ad55.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  return (
    <html lang="en">
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
