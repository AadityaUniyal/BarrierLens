import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "BarrierLens — Make every next step possible",
  description:
    "Find and reproduce keyboard accessibility barriers in real user journeys.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
