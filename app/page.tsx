import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { IdCard, RotateCcw, Users } from "lucide-react";
import { SearchPanel } from "@/components/client/SearchPanel";
import { HotelCard } from "@/components/server/hotels/HotelCard";
import { ezButton } from "@/components/ui/ez-button";
import { loadSearchResults } from "@/modules/hotels/search-results";
import { rupees } from "@/lib/stay-price";
import { forStay, istDate, parseSearch, searchPlace, searchQuery, stayLabel, timeLabel } from "@/lib/search";
import { PARTNER_LINKS } from "@/lib/site";

export const metadata: Metadata = {
  title: "EzyHotels.com — Hotel rooms by the hour. Pay Less, Stay More",
  description:
    "Book a good hotel room for just the hours you need, or the full day. Prices include GST. Pay Less, Stay More.",
  openGraph: { url: "https://ezyhotels.com", title: "EzyHotels.com — Hotel rooms by the hour" },
};

// Prices and free rooms change through the day, so the home page is rendered per request.
export const dynamic = "force-dynamic";

/** Stay lengths on the "Hotels for today" switch. */
const TODAY_STAYS = [3, 6, 12, 24] as const;

/** "What do you need a room for?": each opens tomorrow's free rooms for those hours. */
const USES = [
  { title: "Off an early train", text: "Shower and sleep before the 11 o'clock meeting.", at: "06:00", hours: 5, label: "6 AM to 11 AM", photo: "/images/home/bath.jpg" },
  { title: "Between meetings", text: "A desk, Wi-Fi and a door that shuts.", at: "10:00", hours: 8, label: "10 AM to 6 PM", photo: "/images/home/junc2.jpg" },
  { title: "Before a flight", text: "Somewhere to leave your bags and lie down.", at: "14:00", hours: 4, label: "2 PM to 6 PM", photo: "/images/home/tide2.jpg" },
  { title: "One short night", text: "Arrive late, leave after breakfast.", at: "21:00", hours: 12, label: "9 PM to 9 AM", photo: "/images/home/harb.jpg" },
] as const;

/** Answers follow the server's rules; see Cancellation and refunds for the refund rule. */
const FAQ = [
  {
    q: "Can couples book?",
    a: "Yes, at hotels marked “Couples welcome”. If a hotel doesn't accept unmarried couples, we say so on its card and before you pay.",
  },
  {
    q: "Is the room cleaned between guests?",
    a: "Yes. Every hotel keeps a room free for cleaning after each stay, from 15 minutes to an hour, before the next guest arrives.",
  },
  {
    q: "Which ID do I need?",
    a: "Each guest shows a government photo ID at the front desk. Some hotels also accept local IDs, and their cards say so.",
  },
  {
    q: "Can I stay longer once I'm there?",
    a: "Yes, if the room is free after you. You pay for the extra hours, and the total never goes above the full-day price.",
  },
  {
    q: "What if I cancel?",
    a: "For stays under 24 hours, cancel at least 2 hours before you arrive for a full refund. For 24 hours or more, cancel at least 24 hours before for a full refund, or get half back after that.",
  },
  {
    q: "What if I have no signal when I arrive?",
    a: "Open your booking pass once while you're online. It's saved on your phone and opens without internet, so you can show its code at the front desk.",
  },
] as const;

const section = "mx-auto w-full max-w-page px-page";
const h2 = "text-[clamp(1.6rem,1.15rem+1.1vw,2.5rem)] leading-tight font-bold tracking-[-0.025em] text-ink";

interface HomeProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomeProps) {
  const raw = await searchParams;
  const now = new Date();
  const stayParam = Number(Array.isArray(raw.stay) ? raw.stay[0] : raw.stay);
  const todayHours = (TODAY_STAYS as readonly number[]).includes(stayParam) ? stayParam : 3;
  const search = parseSearch({ hours: String(todayHours), mode: todayHours >= 24 ? "day" : undefined }, now);
  const place = searchPlace(search);
  const { cards, failed } = await loadSearchResults(search, 24);
  // Six cards on laptops, eight in four columns on desktop monitors, ten in five on ultra-wide.
  const shown = cards.slice(0, 10);
  const freeCount = cards.filter((c) => c.free).length;
  const priced = cards.filter((c) => c.pricePaise != null);
  const cheapest = priced.length ? Math.min(...priced.map((c) => c.pricePaise!)) : null;

  // "Stay near where you need to be": areas of real hotels, with their lowest price for these hours.
  const areas = new Map<string, number>();
  for (const c of priced) {
    const area = c.place.split(",")[0]?.trim();
    if (!area || area === place) continue;
    areas.set(area, Math.min(areas.get(area) ?? Infinity, c.pricePaise!));
  }
  const tomorrow = istDate(now, 1);

  return (
    <main>
      {/* Hero and search: the photo runs edge to edge; text and search sit on the page grid. */}
      <section aria-labelledby="home-title">
        <div className="relative isolate overflow-hidden bg-ink">
          <Image
            src="/images/home/hero.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="-z-10 object-cover"
          />
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(15,23,42,0.88),rgba(15,23,42,0.55)_45%,rgba(15,23,42,0.15))] max-[999px]:bg-[linear-gradient(rgba(15,23,42,0.3),rgba(15,23,42,0.86)_55%)]" />
          <div className={section + " pt-[clamp(7rem,12vw,13rem)] pb-[clamp(7.5rem,10vw,11rem)]"}>
            <h1
              id="home-title"
              className="max-w-[15ch] text-[clamp(2.125rem,1.1rem+3.4vw,4.5rem)] leading-[1.04] font-bold tracking-[-0.035em] text-paper"
            >
              A good room, for just the hours you need
            </h1>
            {cheapest != null && (
              <p className="mt-4 text-[clamp(1.0625rem,0.95rem+0.4vw,1.375rem)] text-paper/90">
                From {rupees(cheapest)} {forStay(todayHours)} in {place}
              </p>
            )}
          </div>
        </div>
        <div className={section}>
          <SearchPanel
            search={search}
            nowIso={now.toISOString()}
            headingId="home-title"
            className="relative z-10 -mt-[72px] shadow-3 max-[640px]:-mx-3"
          />

        <ul className="mt-10 grid grid-cols-3 gap-8 max-[999px]:grid-cols-1 max-[999px]:gap-4">
          <li className="flex gap-3">
            <IdCard aria-hidden="true" className="mt-0.5 size-5 flex-none text-action" />
            <p>
              <strong className="block font-bold text-ink">Photo ID for each guest</strong>
              <span className="text-muted">Local IDs accepted where the hotel says so</span>
            </p>
          </li>
          <li className="flex gap-3">
            <RotateCcw aria-hidden="true" className="mt-0.5 size-5 flex-none text-action" />
            <p>
              <strong className="block font-bold text-ink">Free cancellation</strong>
              <span className="text-muted">Up to 2 hours before a stay under 24 hours</span>
            </p>
          </li>
          <li className="flex gap-3">
            <Users aria-hidden="true" className="mt-0.5 size-5 flex-none text-action" />
            <p>
              <strong className="block font-bold text-ink">Couple-friendly hotels</strong>
              <span className="text-muted">Marked before you book</span>
            </p>
          </li>
        </ul>
        </div>
      </section>

      {/* Hotels for today */}
      <section id="today" className={section + " mt-20 scroll-mt-4 max-[640px]:mt-14"} aria-labelledby="today-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="today-title" className={h2}>
              Hotels for today
            </h2>
            {!failed && cards.length > 0 && (
              <p className="mt-1 text-muted">
                {freeCount} of {cards.length} free {forStay(todayHours)} from {timeLabel(search.time)}. Prices include GST.
              </p>
            )}
          </div>
          <nav aria-label="Stay length" className="inline-flex flex-wrap gap-1 rounded-md bg-sunk p-1">
            {TODAY_STAYS.map((h) => (
              <Link
                key={h}
                href={h === 3 ? "/#today" : `/?stay=${h}#today`}
                scroll={false}
                aria-current={h === todayHours ? "true" : undefined}
                className="inline-flex min-h-target-min items-center rounded-md px-[18px] font-semibold text-ink no-underline aria-[current=true]:bg-ink aria-[current=true]:text-paper"
              >
                {stayLabel(h)}
              </Link>
            ))}
          </nav>
        </div>

        {failed ? (
          <p className="mt-6 rounded-lg border-2 border-danger bg-danger-tint p-4 font-semibold text-ink" role="alert">
            We couldn&apos;t load hotels just now. Please try again in a moment.
          </p>
        ) : shown.length === 0 ? (
          <p className="mt-6 rounded-lg bg-tint p-4 text-ink">No hotels are listed in {place} yet.</p>
        ) : (
          <>
            <ul className="mt-8 grid grid-cols-3 gap-x-6 gap-y-10 max-[999px]:grid-cols-2 max-[640px]:grid-cols-1 max-[640px]:gap-y-5 min-[1536px]:grid-cols-4 min-[1536px]:gap-x-8 min-[2200px]:grid-cols-5">
              {shown.map((card, i) => (
                <li
                  key={card.id}
                  className={cn("max-[640px]:border-b max-[640px]:border-line max-[640px]:pb-5", i >= 6 && "max-[1535px]:hidden", i >= 8 && "max-[2199px]:hidden")}
                >
                  <HotelCard
                    card={card}
                    priority={i === 0}
                    nextFreeHref={
                      card.nextFree
                        ? `/hotels?${searchQuery(search, { date: card.nextFree.date, time: card.nextFree.time })}`
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
            <p className="mt-8 text-center">
              <Link href={`/hotels?${searchQuery(search)}`} className={ezButton({ variant: "secondary" })}>
                See all hotels
              </Link>
            </p>
          </>
        )}
      </section>

      {/* What do you need a room for? */}
      <section className={section + " mt-20 max-[640px]:mt-14"} aria-labelledby="uses-title">
        <h2 id="uses-title" className={h2}>
          What do you need a room for?
        </h2>
        <p className="mt-1 text-muted">Each one opens the rooms free for those hours tomorrow. You can change them.</p>
        <ul className="mt-6 grid grid-cols-4 gap-4 max-[999px]:grid-cols-2 max-[380px]:grid-cols-1">
          {USES.map((u) => (
            <li key={u.title} className="relative min-h-[300px] overflow-hidden rounded-lg bg-ink max-[640px]:min-h-[220px]">
              <Image src={u.photo} alt="" fill sizes="(max-width: 640px) 50vw, 300px" className="object-cover" />
              <div className="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0)_35%,rgba(15,23,42,0.9))]" />
              <div className="absolute inset-x-0 bottom-0 p-4">
                <h3 className="text-[1.0625rem] font-bold text-paper">
                  <Link
                    href={`/hotels?${searchQuery(search, { date: tomorrow, time: u.at, hours: u.hours, mode: "hour" })}`}
                    className="text-paper no-underline after:absolute after:inset-0 after:content-[''] hover:underline"
                  >
                    {u.title}
                  </Link>
                </h3>
                <p className="mt-1 text-sm text-paper">{u.text}</p>
                <span className="mt-2 inline-block rounded-sm bg-brand px-2 py-0.5 text-[13px] font-bold text-ink">{u.label}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Price rule, in general words (no sample hotel) */}
      <section className={section + " mt-20 max-[640px]:mt-14"} aria-labelledby="price-title">
        <div className="rounded-xl bg-brand px-14 py-12 max-[640px]:px-6 max-[640px]:py-8">
          <h2 id="price-title" className={h2}>
            Stay 3 hours, pay for 3 hours
          </h2>
          <p className="mt-3 max-w-[60ch] text-ink">
            You pay for the hours you stay. However many hours you book, the price never goes above the hotel&apos;s
            full-day price, and every price you see includes GST.
          </p>
        </div>
      </section>

      {/* Areas of real hotels */}
      {areas.size >= 2 && (
        <section className={section + " mt-20 grid grid-cols-2 items-center gap-12 max-[999px]:grid-cols-1 max-[640px]:mt-14"} aria-labelledby="areas-title">
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg max-[999px]:hidden">
            <Image src="/images/home/vizag.jpg" alt="" fill sizes="600px" className="object-cover" />
          </div>
          <div>
            <h2 id="areas-title" className={h2}>
              Stay near where you need to be
            </h2>
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {[...areas.entries()].map(([area, paise]) => (
                <li key={area}>
                  <Link
                    href={`/hotels?${searchQuery(search, { q: area, city: null })}`}
                    className="flex min-h-12 items-center justify-between gap-4 font-semibold text-ink no-underline hover:underline"
                  >
                    <span>{area}</span>
                    <span className="font-normal text-muted">
                      From {rupees(paise)} {forStay(todayHours)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className={section + " mt-20 grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-12 max-[999px]:grid-cols-1 max-[999px]:gap-4 max-[640px]:mt-14"} aria-labelledby="faq-title">
        <h2 id="faq-title" className={h2}>
          Before your first booking
        </h2>
        <div className="border-t border-line">
          {FAQ.map((item, i) => (
            <details key={item.q} open={i === 0} className="group border-b border-line">
              <summary className="flex min-h-14 cursor-pointer items-center gap-2 font-semibold text-ink">
                {item.q}
              </summary>
              <p className="pb-4 text-ink">{item.a}</p>
            </details>
          ))}
          <p className="pt-4 text-sm text-muted">
            <Link href="/cancellation-and-refunds" className="font-semibold text-ink underline underline-offset-4">
              Cancellation and refunds
            </Link>{" "}
            has the full rule.
          </p>
        </div>
      </section>

      {/* For hotel owners */}
      <section className={section + " mt-20 max-[640px]:mt-14"} aria-labelledby="owners-title">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-xl bg-ink px-14 py-11 max-[640px]:px-6 max-[640px]:py-8">
          <div>
            <h2 id="owners-title" className="text-[2.125rem] leading-tight font-extrabold tracking-[-0.025em] text-paper max-[640px]:text-[1.6rem]">
              Rooms standing empty between guests?
            </h2>
            <p className="mt-2 text-paper">List them by the hour. You choose which rooms and which hours to sell.</p>
          </div>
          <a href={PARTNER_LINKS.listProperty} target="_blank" rel="noopener" className={ezButton({ variant: "primary" })}>
            List your property
          </a>
        </div>
      </section>
    </main>
  );
}
