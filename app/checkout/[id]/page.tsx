import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { publicPropertiesApi, ApiError, type PublicPropertyDetail } from "@/lib/api";
import { Checkout } from "./Checkout";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):(00|30)$/;

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm and pay", robots: { index: false } };

function one(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

async function loadHotel(id: string): Promise<PublicPropertyDetail> {
  if (!UUID_RE.test(id)) notFound();
  try {
    return await publicPropertiesApi.getById(id);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
}

/**
 * "Confirm and pay" for one stay picked on the hotel page. Open to everyone:
 * a guest with no account books with a name and mobile number.
 */
export default async function CheckoutPage({ params, searchParams }: PageProps) {
  const [{ id }, raw] = await Promise.all([params, searchParams]);
  const property = await loadHotel(id);
  const date = one(raw.date);
  const time = one(raw.time);
  const hours = Number(one(raw.hours));
  const room = property.roomTypes.find((r) => r.id === one(raw.room)) ?? null;
  const valid = DATE_RE.test(date) && TIME_RE.test(time) && Number.isInteger(hours) && hours >= 1 && hours <= 720;
  return (
    <Checkout
      property={property}
      room={room}
      stay={valid ? { date, time, hours } : null}
    />
  );
}
