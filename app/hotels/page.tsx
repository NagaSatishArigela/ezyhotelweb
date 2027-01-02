import type { Metadata } from "next";
import Link from "next/link";
import { SearchPanel } from "@/components/client/SearchPanel";
import { ResultsControls } from "@/components/client/ResultsControls";
import { HotelCard } from "@/components/server/hotels/HotelCard";
import { ezButton } from "@/components/ui/ez-button";
import { loadSearchResults } from "@/modules/hotels/search-results";
import {
  checkInInstant,
  dayLabel,
  forStay,
  parseSearch,
  searchPlace,
  searchQuery,
  timeLabel,
} from "@/lib/search";
import { CITIES, cityHref } from "@/lib/site";

interface HotelsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// Free times change by the minute, so this page is rendered for each request.
export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: HotelsPageProps): Promise<Metadata> {
  const search = parseSearch(await searchParams, new Date());
  const place = searchPlace(search);
  return {
    title: search.q ? `Hotels for “${place}”` : `Hotels in ${place}`,
    description: `Hotel rooms in ${place} by the hour or the full day. Prices include GST.`,
  };
}

/** Under 24 hours, a stay that starts within 2 hours can't be refunded (server rule). */
const NO_REFUND_WITHIN_HOURS = 2;

export default async function HotelsPage({ searchParams }: HotelsPageProps) {
  const now = new Date();
  const search = parseSearch(await searchParams, now);
  const { cards, failed } = await loadSearchResults(search);
  const place = searchPlace(search);
  const when = `${dayLabel(search.date, now)} ${timeLabel(search.time)}`;
  const freeCount = cards.filter((c) => c.free).length;
  const startsSoon =
    search.hours < 24 &&
    checkInInstant(search.date, search.time).getTime() - now.getTime() < NO_REFUND_WITHIN_HOURS * 3_600_000;

  return (
    <main className="mx-auto w-full max-w-page px-page pt-8 max-[640px]:pt-5">
      <h1 id="results-title" className="text-[2.125rem] leading-tight font-extrabold tracking-[-0.025em] text-ink max-[640px]:text-[1.75rem]">
        {search.q ? `Hotels for “${place}”` : `Hotels in ${place}`}
      </h1>
      {!failed && cards.length > 0 && (
        <p className="mt-1 text-ink" role="status">
          {cards.length} shown, {freeCount} free {forStay(search.hours)} from {when}. Prices include GST.
        </p>
      )}
      {startsSoon && !failed && cards.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          {`These stays start within ${NO_REFUND_WITHIN_HOURS} hours, so they can't be cancelled for a refund.`}
        </p>
      )}

      <SearchPanel search={search} nowIso={now.toISOString()} headingId="results-title" className="mt-6 shadow-none ring-1 ring-line" />

      <div className="mt-5">
        <ResultsControls search={search} />
      </div>

      {failed ? (
        <div className="mt-8 rounded-lg border-2 border-danger bg-danger-tint p-5" role="alert">
          <p className="font-semibold text-ink">We couldn&apos;t load hotels just now.</p>
          <p className="mt-1 text-ink">Check your connection, then try again.</p>
          <Link href={`/hotels?${searchQuery(search)}`} className={ezButton({ variant: "secondary" }) + " mt-3"}>
            Try again
          </Link>
        </div>
      ) : cards.length === 0 ? (
        <div className="mt-8 rounded-lg bg-tint p-5">
          {search.freeOnly || search.couplesOnly ? (
            <>
              <p className="font-semibold text-ink">
                No hotels match {search.freeOnly ? `a free room ${forStay(search.hours)} from ${when}` : "your filters"}.
              </p>
              <p className="mt-1 text-ink">Try another time, or turn a filter off.</p>
            </>
          ) : (
            <>
              <p className="font-semibold text-ink">We don&apos;t have hotels in {place} yet.</p>
              <p className="mt-1 text-ink">Try one of these cities:</p>
              <ul className="mt-2 flex flex-wrap gap-x-4">
                {CITIES.filter((c) => c !== search.city).map((c) => (
                  <li key={c}>
                    <Link href={cityHref(c)} className="inline-flex min-h-target-min items-center font-semibold text-ink underline underline-offset-4">
                      {c}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-4 gap-x-6 gap-y-10 max-[1199px]:grid-cols-3 max-[999px]:grid-cols-2 max-[640px]:grid-cols-1 max-[640px]:gap-y-5 min-[2200px]:grid-cols-5 min-[1536px]:gap-x-8">
          {cards.map((card, i) => (
            <li key={card.id} className="max-[640px]:border-b max-[640px]:border-line max-[640px]:pb-5">
              <HotelCard
                card={card}
                priority={i < 2}
                nextFreeHref={
                  card.nextFree
                    ? `/hotels?${searchQuery(search, { date: card.nextFree.date, time: card.nextFree.time })}`
                    : undefined
                }
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
