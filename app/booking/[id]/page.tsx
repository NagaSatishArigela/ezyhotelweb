import { redirect } from "next/navigation";
import { to24Hour } from "@/lib/time";

/**
 * Old booking links (before checkout moved to /checkout). They carried the
 * time as "hh:mm AM"; checkout takes "HH:MM".
 */
export default async function OldBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = new URLSearchParams();
  if (one("roomTypeId")) q.set("room", one("roomTypeId"));
  if (one("date")) q.set("date", one("date"));
  if (one("time")) q.set("time", to24Hour(one("time")));
  const hours = one("bookingType") === "fullday" && !one("hours") ? "24" : one("hours");
  if (hours) q.set("hours", hours);
  redirect(`/checkout/${encodeURIComponent(id)}?${q.toString()}`);
}
