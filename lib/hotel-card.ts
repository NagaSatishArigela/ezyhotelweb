import type { PublicCard, PublicPropertySummary } from "@/lib/api";
import { rupees } from "@/lib/stay-price";
import { checkInInstant, forStay, instantTimeLabel, stayLabel, type Search } from "@/lib/search";

/** One hotel card on the home and results pages, built from the server's data only. */
export interface HotelCardView {
  id: string;
  name: string;
  place: string;
  photoUrl: string | null;
  href: string;
  rating: { average: number; count: number } | null;
  couplesWelcome: boolean;
  localIdAccepted: boolean;
  free: boolean;
  /** "₹649 for 3 hours", or null when the server can't price this stay. */
  priceText: string | null;
  pricePaise: number | null;
  /** The sentence under the strip, which says what the strip shows. */
  status: string;
  /** When booked: the time to try instead, as a link to the same search. */
  nextFree: { label: string; time: string; date: string } | null;
  strip: { segments: { left: number; width: number }[]; pick: { left: number; width: number } | null };
}

function pct(value: number): number {
  return Math.round(value * 1000) / 10;
}

export function toHotelCard(
  summary: PublicPropertySummary,
  card: PublicCard | undefined,
  search: Search,
  hrefFor: (id: string) => string,
): HotelCardView {
  const couplesWelcome = card?.couplesWelcome ?? summary.couplesWelcome ?? true;
  const localIdAccepted = card?.localIdAccepted ?? summary.localIdAccepted ?? false;
  const stay = card?.stay;
  const free = stay?.free ?? false;
  const pricePaise = stay?.totalPaise ?? null;
  const priceText = pricePaise != null ? `${rupees(pricePaise)} ${forStay(search.hours)}` : null;

  let status: string;
  let nextFree: HotelCardView["nextFree"] = null;
  if (!card) status = "We couldn't check this hotel's free times just now.";
  else if (stay?.problem) status = stay.problem;
  else if (free) status = `Free for your ${stayLabel(search.hours).toLowerCase()}.`;
  else if (stay?.nextFreeAt) {
    const label = instantTimeLabel(stay.nextFreeAt);
    const at = new Date(stay.nextFreeAt);
    const iso = new Date(at.getTime() + 330 * 60_000).toISOString();
    nextFree = { label, date: iso.slice(0, 10), time: iso.slice(11, 16) };
    const sameDay = nextFree.date === search.date;
    status = `Booked. Next free at ${label}${sameDay ? "" : " the next day"}.`;
  } else status = "Booked, and not free again within a day.";

  const segments: HotelCardView["strip"]["segments"] = [];
  let pick: HotelCardView["strip"]["pick"] = null;
  if (card) {
    const from = new Date(card.strip.from).getTime();
    const span = new Date(card.strip.to).getTime() - from;
    for (const p of card.strip.full) {
      const s = new Date(p.start).getTime() - from;
      const e = new Date(p.end).getTime() - from;
      segments.push({ left: pct(s / span), width: pct((e - s) / span) });
    }
    const start = checkInInstant(search.date, search.time).getTime() - from;
    const end = Math.min(start + search.hours * 3_600_000, span);
    if (start >= 0 && start < span) pick = { left: pct(start / span), width: pct((end - start) / span) };
  }

  const rating =
    card && card.rating.average != null ? { average: card.rating.average, count: card.rating.count } : null;

  return {
    id: summary.id,
    name: summary.name,
    place: [summary.area, summary.city].filter(Boolean).join(", "),
    photoUrl: summary.primaryImageUrl,
    href: hrefFor(summary.id),
    rating,
    couplesWelcome,
    localIdAccepted,
    free,
    priceText,
    pricePaise,
    status,
    nextFree,
    strip: { segments, pick },
  };
}

/** Free first (then cheapest), or by price or rating. Unpriced hotels go last. */
export function sortCards(cards: HotelCardView[], sort: Search["sort"]): HotelCardView[] {
  const price = (c: HotelCardView) => c.pricePaise ?? Number.POSITIVE_INFINITY;
  const out = [...cards];
  if (sort === "price_asc") out.sort((a, b) => price(a) - price(b));
  else if (sort === "price_desc")
    out.sort((a, b) => (b.pricePaise ?? -1) - (a.pricePaise ?? -1));
  else if (sort === "rating") out.sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0));
  else out.sort((a, b) => Number(b.free) - Number(a.free) || price(a) - price(b));
  return out;
}
