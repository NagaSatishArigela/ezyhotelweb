"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Minus, Plus } from "lucide-react";
import { stayApi, type PublicBookingPolicy, type PublicRoomType, type StayQuote } from "@/lib/api";
import { festivalLine, rupees } from "@/lib/stay-price";
import {
  checkInInstant,
  forStay,
  istDate,
  searchQuery,
  stayLabel,
  type Search,
} from "@/lib/search";
import {
  bookingTimeParam,
  buildRuler,
  compareLengths,
  leaveAt,
  longestLine,
  nextStartFor,
  refundLine,
  startTimeAt,
  stayLengths,
  whenLabel,
  type ServerStartTime,
} from "@/lib/stay-picker";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const ROOM_LABELS: Record<string, string> = { ac: "AC room", nonac: "Non-AC room", suite: "Suite", dorm: "Dorm bed" };

const h2 = "text-[1.4375rem] font-extrabold tracking-[-0.025em] text-ink";
const selectClass =
  "min-h-control w-full min-w-0 rounded-none border-y-[1.5px] border-control-edge bg-paper px-3 font-semibold text-ink";
const stepButton =
  "grid min-h-control w-11 flex-none cursor-pointer place-items-center border-[1.5px] border-control-edge bg-paper text-ink hover:bg-tint aria-disabled:cursor-not-allowed aria-disabled:text-muted";

type Load<T> = { key: string; state: "ok"; value: T } | { key: string; state: "error" };

interface Props {
  propertyId: string;
  hotelName: string;
  roomTypes: PublicRoomType[];
  bookingPolicy: PublicBookingPolicy | null;
  couplesWelcome: boolean;
  initial: Search;
  nowIso: string;
  /** Server-rendered parts of the page, placed around the picker. */
  intro: ReactNode;
  after: ReactNode;
}

/**
 * Arrive and Stay lists (which do the whole job), a day ruler, length
 * comparison and the booking box. Free times come from the server's
 * availability and every price from its quote: nothing is worked out here.
 */
export function StayPicker({ propertyId, hotelName, roomTypes, bookingPolicy, couplesWelcome, initial, nowIso, intro, after }: Props) {
  const pathname = usePathname();
  const now = new Date(nowIso);
  const rooms = roomTypes.filter((r) => r.count > 0 && (r.hourlyRatePaise != null || r.fulldayRatePaise != null));
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  // Arrive lists the search day and the next one, so a late arrival can run past midnight.
  const baseDate = initial.date;
  const [pick, setPick] = useState({ date: initial.date, time: initial.time });
  const [hours, setHours] = useState(initial.hours);

  const nextDate = istDate(new Date(`${baseDate}T12:00:00+05:30`), 1);
  const slotsKey = `${roomId}|${baseDate}`;
  const [slotsLoad, setSlotsLoad] = useState<Load<{ slots: ServerStartTime[]; minHours: number; maxHours: number }> | null>(null);

  // Free start times for the chosen day and the next (for the ruler and "arrive instead").
  useEffect(() => {
    if (!roomId) return;
    const controller = new AbortController();
    Promise.all([
      stayApi.startTimes(propertyId, roomId, baseDate, controller.signal),
      stayApi.startTimes(propertyId, roomId, nextDate, controller.signal).catch(() => null),
    ])
      .then(([a, b]) =>
        setSlotsLoad({
          key: slotsKey,
          state: "ok",
          value: { slots: [...a.slots, ...(b?.slots ?? [])], minHours: a.minHours, maxHours: a.maxHours },
        }),
      )
      .catch(() => {
        if (!controller.signal.aborted) setSlotsLoad({ key: slotsKey, state: "error" });
      });
    return () => controller.abort();
  }, [propertyId, roomId, baseDate, nextDate, slotsKey]);

  const avail = slotsLoad?.key === slotsKey ? slotsLoad : null;
  const slots = avail?.state === "ok" ? avail.value.slots : [];
  const lengths = avail?.state === "ok" ? stayLengths(avail.value.minHours, avail.value.maxHours, bookingPolicy) : [];
  const stay = lengths.length === 0 || lengths.includes(hours) ? hours : lengths.reduce((a, b) => (Math.abs(b - hours) < Math.abs(a - hours) ? b : a));
  const arriveOptions = slots.map((s) => {
    const iso = new Date(Date.parse(s.startAt) + 330 * 60_000).toISOString();
    return { value: `${iso.slice(0, 10)}T${iso.slice(11, 16)}`, label: whenLabel(new Date(s.startAt)) };
  });
  const picked = `${pick.date}T${pick.time}`;
  const chosen = arriveOptions.some((o) => o.value === picked) || arriveOptions.length === 0 ? picked : arriveOptions[0].value;
  const [date, arrive] = chosen.split("T");
  const setArrive = (value: string) => {
    const [d, t] = value.split("T");
    setPick({ date: d, time: t });
  };
  const slot = startTimeAt(slots, date, arrive);
  const fits = slot != null && slot.maxHours >= stay;
  const checkIn = checkInInstant(date, arrive);
  const leave = leaveAt(date, arrive, stay);
  const instead = !fits && avail?.state === "ok" ? nextStartFor(slots, checkIn, stay) : null;

  // Keep the address in step, so a reload or a shared link keeps the choice.
  // history.replaceState updates Next's router without asking the server again.
  useEffect(() => {
    const q = searchQuery({ ...initial, date, time: arrive, hours: stay, mode: stay >= 24 ? "day" : "hour" });
    window.history.replaceState(window.history.state, "", `${pathname}?${q}`);
  }, [date, arrive, stay, initial, pathname]);

  // The server's quote for the chosen stay and for the comparison tiles.
  const compare = compareLengths(lengths, stay);
  const checkInIso = checkIn.toISOString();
  const compareKey = compare.join(",");
  const quoteKey = `${roomId}|${checkInIso}|${compareKey}|${stay}`;
  const [quotes, setQuotes] = useState<{ key: string; byHours: Map<number, StayQuote | null> } | null>(null);
  useEffect(() => {
    if (!roomId || avail?.state !== "ok") return;
    const controller = new AbortController();
    const wanted = [...new Set([stay, ...compareKey.split(",").map(Number)])].filter((h) => h > 0);
    const timer = setTimeout(() => {
      Promise.all(
        wanted.map((h) =>
          stayApi
            .quote(propertyId, roomId, h, controller.signal, checkInIso)
            .then((q) => [h, q] as const)
            .catch(() => [h, null] as const),
        ),
      ).then((pairs) => {
        if (!controller.signal.aborted) setQuotes({ key: quoteKey, byHours: new Map(pairs) });
      });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [propertyId, roomId, checkInIso, compareKey, stay, quoteKey, avail?.state]);

  const quoteMap = quotes?.key === quoteKey ? quotes.byHours : null;
  const quote = quoteMap?.get(stay) ?? null;
  const quoteFailed = quoteMap != null && quote == null;
  const loadedUntil = new Date(`${istDate(new Date(`${nextDate}T12:00:00+05:30`), 1)}T00:00:00+05:30`);
  const ruler = avail?.state === "ok" ? buildRuler(slots, date, arrive, stay, now, loadedUntil) : null;

  // A quiet status line for screen readers, a moment after the last change.
  const statusText =
    avail?.state === "error"
      ? "We couldn't check free times just now."
      : quote && fits
        ? `${rupees(quote.totalPaise)} ${forStay(stay)}, ${whenLabel(checkIn)} to ${whenLabel(leave, istDate(checkIn))}.`
        : !fits && slot
          ? `Not free for ${stayLabel(stay).toLowerCase()} from ${slot.label}.`
          : "";
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setAnnounce(statusText), 500);
    return () => clearTimeout(t);
  }, [statusText]);

  // The booking page is signed-in only and checks the session on every request,
  // so it isn't prefetched each time the guest changes the time.
  const canBook = fits && quote != null;
  const bookHref = canBook
    ? `/booking/${propertyId}?${new URLSearchParams({
        roomTypeId: roomId,
        bookingType: stay >= 24 ? "fullday" : "hourly",
        date,
        time: bookingTimeParam(arrive),
        hours: String(stay),
        guests: String(Math.min(2, rooms.find((r) => r.id === roomId)?.maxOccupancy ?? 2)),
      }).toString()}`
    : null;
  const bookLabel = stay >= 24 ? `Book ${stayLabel(stay).toLowerCase()}` : `Book ${stayLabel(stay)}`;

  const stepArrive = (dir: 1 | -1) => {
    const i = arriveOptions.findIndex((o) => o.value === chosen);
    const next = arriveOptions[i + dir];
    if (next) setArrive(next.value);
  };
  const stepStay = (dir: 1 | -1) => {
    const i = lengths.indexOf(stay);
    const next = lengths[i + dir];
    if (next) setHours(next);
  };

  if (rooms.length === 0) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_340px] gap-12 max-[999px]:grid-cols-1">
        <div>
          {intro}
          <p className="mt-6 rounded-lg bg-tint p-4 text-ink">{hotelName} has no rooms to book right now.</p>
          {after}
        </div>
      </div>
    );
  }

  const box = (
    <div className="rounded-lg border border-line bg-paper p-4 shadow-2">
      <p className="font-semibold text-ink">
        {whenLabel(checkIn)} to {whenLabel(leave, istDate(checkIn))}
      </p>
      {avail?.state === "error" ? (
        <p className="mt-2 text-ink">We couldn&apos;t check free times just now. Please try again in a moment.</p>
      ) : !avail || (!quoteMap && fits) ? (
        <p className="mt-2 text-muted">Checking the price…</p>
      ) : quoteFailed ? (
        <p className="mt-2 text-ink">We couldn&apos;t get the price just now. Please try again in a moment.</p>
      ) : (
        quote && (
          <>
            <p data-testid="stay-total" className="mt-2 text-[1.75rem] leading-none font-extrabold tracking-[-0.02em] text-ink">
              {rupees(quote.totalPaise)}
            </p>
            <p className="mt-1 text-sm text-muted">{stayLabel(stay)}, GST included</p>
            {festivalLine(quote) && (
              <p data-testid="festival-price" className="mt-1 text-sm font-semibold text-on-tint">
                {festivalLine(quote)}
              </p>
            )}
          </>
        )
      )}
      {fits && <p className="mt-2 text-sm font-semibold text-ink">{refundLine(checkIn, stay, now)}</p>}
      {!couplesWelcome && <p className="mt-2 text-sm font-semibold text-on-tint">This hotel doesn&apos;t accept unmarried couples.</p>}
      {bookHref ? (
        <Link href={bookHref} prefetch={false} className={cn(ezButton({ variant: "primary", block: true }), "mt-4")}>
          {bookLabel}
        </Link>
      ) : instead ? (
        <button
          type="button"
          onClick={() => {
            setPick(instead);
          }}
          className={cn(ezButton({ variant: "primary", block: true }), "mt-4")}
        >
          Arrive {whenLabel(checkInInstant(instead.date, instead.time))} instead
        </button>
      ) : (
        <span role="link" aria-disabled="true" className={cn(ezButton({ variant: "primary", block: true }), "mt-4")}>
          {avail?.state === "error" || quoteFailed ? "Can't book right now" : !avail || fits ? "Checking…" : "Pick another time"}
        </span>
      )}
    </div>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_340px] gap-12 max-[999px]:grid-cols-1 max-[999px]:gap-6">
      <div className="min-w-0">
        {intro}

        <section className="mt-8" aria-labelledby="when-title">
          <h2 id="when-title" className={h2}>
            When are you staying?
          </h2>
          <p role="status" className="sr-only">
            {announce}
          </p>

          {rooms.length > 1 && (
            <div className="mt-4 max-w-sm">
              <label htmlFor="sp-room" className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
                Room
              </label>
              <select
                id="sp-room"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="min-h-control w-full rounded-md border-[1.5px] border-control-edge bg-paper px-3 font-semibold text-ink"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.dormitory?.roomName ?? ROOM_LABELS[r.type] ?? r.type}
                    {r.maxOccupancy ? `, up to ${r.maxOccupancy} guests` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-4 max-[640px]:grid-cols-2">
            <div>
              <label htmlFor="sp-arrive" className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
                Arrive
              </label>
              <div className="flex">
                <button
                  type="button"
                  className={cn(stepButton, "rounded-l-md")}
                  aria-label="Arrive 30 minutes earlier"
                  aria-disabled={arriveOptions[0]?.value === chosen}
                  onClick={() => stepArrive(-1)}
                >
                  <Minus aria-hidden="true" className="size-4" />
                </button>
                <select
                  id="sp-arrive"
                  value={chosen}
                  disabled={arriveOptions.length === 0}
                  onChange={(e) => setArrive(e.target.value)}
                  className={selectClass}
                >
                  {arriveOptions.length === 0 ? (
                    <option value={chosen}>{avail ? "No times left" : "Checking…"}</option>
                  ) : (
                    arriveOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  className={cn(stepButton, "rounded-r-md")}
                  aria-label="Arrive 30 minutes later"
                  aria-disabled={arriveOptions[arriveOptions.length - 1]?.value === chosen}
                  onClick={() => stepArrive(1)}
                >
                  <Plus aria-hidden="true" className="size-4" />
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sp-stay" className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
                Stay for
              </label>
              <div className="flex">
                <button
                  type="button"
                  className={cn(stepButton, "rounded-l-md")}
                  aria-label="Stay a shorter time"
                  aria-disabled={lengths[0] === stay}
                  onClick={() => stepStay(-1)}
                >
                  <Minus aria-hidden="true" className="size-4" />
                </button>
                <select id="sp-stay" value={stay} onChange={(e) => setHours(Number(e.target.value))} className={selectClass}>
                  {(lengths.length ? lengths : [stay]).map((h) => (
                    <option key={h} value={h}>
                      {stayLabel(h)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={cn(stepButton, "rounded-r-md")}
                  aria-label="Stay longer"
                  aria-disabled={lengths[lengths.length - 1] === stay}
                  onClick={() => stepStay(1)}
                >
                  <Plus aria-hidden="true" className="size-4" />
                </button>
              </div>
            </div>

            <div className="max-[640px]:col-span-2">
              <p className="mb-1.5 text-[0.9375rem] font-semibold text-ink">Leave</p>
              <p className="flex min-h-control items-center font-bold whitespace-nowrap text-ink">{whenLabel(leave)}</p>
            </div>
          </div>

          {ruler && (
            <div className="mt-5" aria-hidden="true">
              <div className="relative mx-2.5 h-[60px] overflow-visible rounded-md bg-free">
                <div className="absolute inset-0 flex overflow-hidden rounded-md">
                  {ruler.cells.map((c, i) => (
                    <span
                      key={i}
                      className={cn(
                        "h-full flex-1",
                        c === "past" && "bg-[#CBD5E1]",
                        c === "unknown" && "bg-sunk",
                        c === "closed" && "bg-[repeating-linear-gradient(135deg,var(--color-control-edge)_0_2px,var(--color-sunk)_2px_8px)]",
                      )}
                    />
                  ))}
                </div>
                <div
                  className={cn(
                    "absolute -top-[5px] -bottom-[5px] grid place-items-center rounded-md border-[2.5px] border-ink font-bold text-ink",
                    fits ? "bg-brand" : "bg-transparent",
                  )}
                  style={{ left: `${ruler.pick.left}%`, width: `${Math.max(ruler.pick.width, 2)}%` }}
                >
                  <span className="truncate px-1 text-sm">{stay >= 24 ? stayLabel(stay) : `${stay} h`}</span>
                </div>
              </div>
              <div className="relative mx-2.5 mt-3 h-[22px] text-[13px] text-muted">
                {ruler.ticks.map((t, i) => (
                  <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0 last:-translate-x-full" style={{ left: `${t.left}%` }}>
                    {t.label}
                  </span>
                ))}
              </div>
              <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <i className="inline-block size-3 rounded-sm border border-control-edge bg-free" /> You can arrive
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i className="inline-block size-3 rounded-sm border border-control-edge bg-[repeating-linear-gradient(135deg,var(--color-control-edge)_0_2px,var(--color-sunk)_2px_5px)]" />{" "}
                  Booked, cleaning or desk closed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i className="inline-block size-3 rounded-sm border border-control-edge bg-[#CBD5E1]" /> Already past
                </span>
              </p>
            </div>
          )}

          {avail?.state === "ok" && (
            <p className={cn("mt-3", fits ? "text-ink" : "font-semibold text-ink")}>
              {!slot
                ? "No stay can start at this time. Pick another arrival time."
                : fits
                  ? longestLine(slot)
                  : `This room isn't free for ${stayLabel(stay).toLowerCase()} from ${slot.label}. ${longestLine(slot)}`}
            </p>
          )}
          {avail?.state === "error" && (
            <p className="mt-3 font-semibold text-ink">We couldn&apos;t check free times just now. Please try again in a moment.</p>
          )}
        </section>

        {compare.length > 1 && (
          <section className="mt-8" aria-labelledby="compare-title">
            <h2 id="compare-title" className={h2}>
              Compare lengths
            </h2>
            <div role="group" aria-labelledby="compare-title" className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2">
              {compare.map((h) => {
                const q = quoteMap?.get(h);
                const free = slot != null && slot.maxHours >= h;
                return (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={h === stay}
                    onClick={() => setHours(h)}
                    className="min-h-[88px] cursor-pointer rounded-md border-[1.5px] border-control-edge bg-paper px-3.5 py-3 text-left text-ink aria-pressed:border-action aria-pressed:bg-tint-strong aria-pressed:shadow-[inset_0_0_0_1.5px_var(--color-action)]"
                  >
                    <span className="block text-sm">{stayLabel(h)}</span>
                    <b className="block text-xl font-bold" data-testid={`compare-${h}`}>{q ? rupees(q.totalPaise) : quoteMap ? "—" : "…"}</b>
                    <span className="block text-sm">{free ? "Free" : "Not free from your time"}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-sm text-muted">Prices include GST. More hours never cost more than the full-day price.</p>
          </section>
        )}

        {after}
      </div>

      <aside className="max-[999px]:hidden">
        <div className="sticky top-6">{box}</div>
      </aside>

      {/* Phones: the price and Book button stay at the bottom of the screen. */}
      <div className="sticky bottom-0 z-20 -mx-5 hidden border-t border-line bg-paper px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] max-[999px]:block">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xl font-extrabold text-ink">{quote && fits ? rupees(quote.totalPaise) : "—"}</p>
            <p className="truncate text-sm text-muted">
              {whenLabel(checkIn)}, {stayLabel(stay).toLowerCase()}
            </p>
          </div>
          {bookHref ? (
            <Link href={bookHref} prefetch={false} className={ezButton({ variant: "primary" })}>
              {bookLabel}
            </Link>
          ) : instead ? (
            <button
              type="button"
              onClick={() => {
                setPick(instead);
              }}
              className={ezButton({ variant: "primary" })}
            >
              Arrive {whenLabel(checkInInstant(instead.date, instead.time))}
            </button>
          ) : (
            <span role="link" aria-disabled="true" className={ezButton({ variant: "primary" })}>
              {avail?.state === "error" || quoteFailed ? "Can't book now" : !avail || fits ? "Checking…" : "Pick another time"}
            </span>
          )}
        </div>
        {fits && <p className="mt-1 text-[13px] text-ink">{refundLine(checkIn, stay, now)}</p>}
      </div>
    </div>
  );
}
