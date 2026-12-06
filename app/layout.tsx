import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: "Scousi | Social Listening and AI Outreach",
  description: "Real-time social listening, AI lead qualification, and tailored outreach drafting by Scousi.",
  icons: {
    icon: "/assets/scousi-logo-v2-dark.png",
    shortcut: "/assets/scousi-logo-v2-dark.png",
    apple: "/assets/scousi-logo-v2-dark.png",
  },
  openGraph: {
    siteName: "Scousi",
    title: "Scousi | Social Listening and AI Outreach",
    description: "Real-time social listening, AI lead qualification, and tailored outreach drafting by Scousi.",
    images: [{ url: "/assets/scousi-logo-v2-dark.png", alt: "Scousi logo" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
