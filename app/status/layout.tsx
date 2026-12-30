import type { Metadata } from "next";

export const metadata: Metadata = { title: "Connection check | EzyHotels.com", robots: { index: false, follow: false } };

export default function StatusLayout({ children }: { children: React.ReactNode }) {
  return children;
}
