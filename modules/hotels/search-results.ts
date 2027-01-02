import { publicPropertiesApi, type PublicCard, type PublicPropertySummary } from "@/lib/api";
import { sortCards, toHotelCard, type HotelCardView } from "@/lib/hotel-card";
import { checkInInstant, searchQuery, type Search } from "@/lib/search";

export interface SearchResults {
  cards: HotelCardView[];
  /** Hotels the server listed for this place, before the couples filter. */
  listed: number;
  /** The hotel list could not be read: show the error state, not "no hotels". */
  failed: boolean;
}

const MAX_CARDS = 24;

/**
 * Real approved hotels for a search, with the server's card data (price with
 * GST, free or next free time, couples and ID policy, rating). Never mixes in
 * sample hotels.
 */
export async function loadSearchResults(search: Search, limit = MAX_CARDS): Promise<SearchResults> {
  const checkInAt = checkInInstant(search.date, search.time).toISOString();
  let items: PublicPropertySummary[];
  try {
    const list = await publicPropertiesApi.list({
      limit: Math.min(limit, MAX_CARDS),
      city: search.q ? undefined : search.city ?? undefined,
      q: search.q ?? undefined,
      ...(search.freeOnly
        ? { checkInAt, durationHours: search.hours, bookingType: search.hours >= 24 ? ("fullday" as const) : ("hourly" as const) }
        : {}),
    });
    items = list.items;
  } catch {
    return { cards: [], listed: 0, failed: true };
  }

  let cards: PublicCard[] = [];
  if (items.length > 0) {
    try {
      cards = (await publicPropertiesApi.cards(items.map((p) => p.id), checkInAt, search.hours)).cards;
    } catch {
      cards = []; // Older server or a blip: show the hotels, say times couldn't be checked.
    }
  }
  const byId = new Map(cards.map((c) => [c.propertyId, c]));
  const query = searchQuery(search);
  let views = items.map((p) => toHotelCard(p, byId.get(p.id), search, (id) => `/hotels/${id}?${query}`));
  if (search.couplesOnly) views = views.filter((v) => v.couplesWelcome);
  if (search.freeOnly) views = views.filter((v) => v.free);
  return { cards: sortCards(views, search.sort), listed: items.length, failed: false };
}
