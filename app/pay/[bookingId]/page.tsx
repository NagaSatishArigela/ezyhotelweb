import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PayView } from "./PayView";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata: Metadata = { title: "Pay for your room", robots: { index: false } };

export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ bookingId }, sp] = await Promise.all([params, searchParams]);
  if (!UUID_RE.test(bookingId)) notFound();
  return <PayView bookingId={bookingId} initialMethod={sp.method === "card" ? "card" : "upi"} />;
}
