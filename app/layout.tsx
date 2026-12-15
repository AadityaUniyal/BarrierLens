import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { themeBootstrapScript } from "@/components/ui/theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: "BarrierLens — Make every next step possible",
  description:
    "Find and reproduce keyboard accessibility barriers in real user journeys.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0e12" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // data-theme is set before first paint by the bootstrap script; the server cannot know it.
    <html
      lang="en"
      data-theme="light"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
      </head>
      <body>
        <a
          className="skip-link fixed left-4 top-[-5rem] z-[999] rounded-md bg-accent px-4 py-3 font-semibold text-accent-fg focus:top-3"
          href="#main"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
