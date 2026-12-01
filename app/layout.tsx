import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Stylo — Affiliate video studio",
  description: "Turn one product link into a styling video brief."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
