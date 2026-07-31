import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twelve — Case Intelligence",
  description: "Every fact, sourced.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        <style>{`:root{--font-geist:'Geist';--font-geist-mono:'Geist Mono'} body{font-family:'Geist',system-ui,sans-serif}`}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}
