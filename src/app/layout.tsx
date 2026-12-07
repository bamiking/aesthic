import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aesthetics by Kel | Beauty, thoughtfully yours",
  description: "A thoughtful beauty studio for lashes, manicures and pedicures in Akure, Ondo State, Nigeria.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
