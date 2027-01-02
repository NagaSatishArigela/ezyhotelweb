import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PassView } from "./PassView";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata: Metadata = { title: "Your booking pass", robots: { index: false } };

export default async function PassPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  if (!UUID_RE.test(bookingId)) notFound();
  return <PassView bookingId={bookingId} />;
}
