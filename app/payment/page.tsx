import { redirect } from "next/navigation";

/** Old payment links (/payment?bookingId=…): payment now lives at /pay/[bookingId]. */
export default async function OldPaymentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { bookingId } = await searchParams;
  redirect(typeof bookingId === "string" && bookingId ? `/pay/${encodeURIComponent(bookingId)}` : "/my-bookings");
}
