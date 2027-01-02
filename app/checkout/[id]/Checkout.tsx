"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ApiError,
  bookingsApi,
  guestBookingsApi,
  stayApi,
  type PublicPropertyDetail,
  type PublicRoomType,
  type StayQuote,
} from "@/lib/api";
import { checkInInstant, istDate, stayLabel } from "@/lib/search";
import { refundLine, whenLabel } from "@/lib/stay-picker";
import { rupees, festivalLine } from "@/lib/stay-price";
import { formatPhone, normalisePhone } from "@/lib/phone";
import { newIdempotencyKey, saveGuestToken } from "@/lib/guest-bookings";
import { useAppSelector } from "@/store/hooks";
import { selectAccessToken, selectUser } from "@/store/selectors/authSelectors";
import { EzField } from "@/components/ui/ez-field";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const h1 = "text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]";
const h2 = "text-[1.4375rem] font-extrabold tracking-[-0.025em] text-ink";

type Method = "upi" | "card";

const METHODS: { id: Method; name: string; note: string }[] = [
  { id: "upi", name: "UPI", note: "Opens your UPI app. On a computer, scan a code." },
  { id: "card", name: "Card or net banking", note: "Visa, Mastercard, RuPay and major banks" },
];

/** Plain words for the server's refusals when booking. */
function bookError(err: unknown): string {
  if (err instanceof ApiError && err.status === 409) {
    return "This room was just taken for that time. Go back to pick another time.";
  }
  if (err instanceof ApiError && err.status === 429) return "Too many tries. Please wait a minute, then try again.";
  if (err instanceof ApiError && err.status === 400) return err.message || "Check the details and try again.";
  return "We couldn't book just now. Please check your connection and try again.";
}

export function Checkout({
  property,
  room,
  stay,
}: {
  property: PublicPropertyDetail;
  room: PublicRoomType | null;
  stay: { date: string; time: string; hours: number } | null;
}) {
  const router = useRouter();
  const user = useAppSelector(selectUser);
  const accessToken = useAppSelector(selectAccessToken);
  // A user kept from an earlier visit is only signed in once the session gives a live token.
  // Until then the page waits a moment, then books without an account if no token comes.
  const [restoreGaveUp, setRestoreGaveUp] = useState(false);
  const restoring = user != null && !accessToken && !restoreGaveUp;
  const signedIn = user != null && accessToken != null;
  useEffect(() => {
    if (!user || accessToken) return;
    const id = window.setTimeout(() => setRestoreGaveUp(true), 6000);
    return () => window.clearTimeout(id);
  }, [user, accessToken]);

  // Null until the guest types: a signed-in guest's own name and number show first.
  const [nameTyped, setName] = useState<string | null>(null);
  const [phoneTyped, setPhoneInput] = useState<string | null>(null);
  const name = nameTyped ?? user?.name ?? "";
  const phoneInput = phoneTyped ?? (user?.phone ? formatPhone(user.phone) : "");
  const [guests, setGuests] = useState(() => Math.min(2, room?.maxOccupancy ?? 2));
  const [method, setMethod] = useState<Method>("upi");
  const [quote, setQuote] = useState<StayQuote | null>(null);
  const [quoteState, setQuoteState] = useState<"loading" | "ok" | "error">("loading");
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date());
  // One key for this checkout: a double tap or a retry books once.
  const idempotencyKey = useRef<string>("");
  const inFlight = useRef(false);

  const checkIn = useMemo(() => (stay ? checkInInstant(stay.date, stay.time) : null), [stay]);
  const leave = checkIn && stay ? new Date(checkIn.getTime() + stay.hours * 3_600_000) : null;

  useEffect(() => {
    if (!room || !stay || !checkIn) return;
    const ctrl = new AbortController();
    stayApi
      .quote(property.id, room.id, stay.hours, ctrl.signal, checkIn.toISOString())
      .then((q) => {
        setQuote(q);
        setQuoteState("ok");
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setQuoteState("error");
      });
    return () => ctrl.abort();
  }, [property.id, room, stay, checkIn]);

  const hotelHref = `/hotels/${property.id}${stay ? `?${new URLSearchParams({ date: stay.date, time: stay.time, hours: String(stay.hours) })}` : ""}`;
  const back = (
    <Link href={hotelHref} className="inline-flex min-h-target-min items-center font-semibold text-ink underline underline-offset-4">
      Back to {property.name}
    </Link>
  );

  if (!room || !stay || !checkIn || !leave) {
    return (
      <main className="mx-auto w-full max-w-page px-page pt-8 pb-16">
        {back}
        <h1 className={cn(h1, "mt-4")}>Pick a time first</h1>
        <p className="mt-2 max-w-prose text-ink">
          This link doesn&apos;t say which room or time you want. Go back to {property.name} and choose a time, then tap Book.
        </p>
      </main>
    );
  }

  const started = checkIn.getTime() < now.getTime() - 10 * 60_000;
  const when = `${whenLabel(checkIn)} to ${whenLabel(leave, istDate(checkIn))}`;
  const couples = property.couplesWelcome !== false;
  const maxGuests = Math.max(1, room.maxOccupancy ?? 2);
  const canPay = quoteState === "ok" && quote != null && !started && !restoring;
  const payLabel = quote ? `Pay ${rupees(quote.totalPaise)} by ${method === "upi" ? "UPI" : "card"}` : "Pay";
  const photo = property.photos.find((p) => p.isPrimary)?.url ?? property.photos[0]?.url ?? property.primaryImageUrl ?? null;

  async function pay() {
    if (inFlight.current || !canPay) return;
    const phone = normalisePhone(phoneInput);
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = "Enter the name on your photo ID.";
    if (!phone) next.phone = "Enter a 10-digit mobile number, like 98480 12345.";
    setErrors(next);
    setFormError(null);
    if (next.name || next.phone || !phone || !room || !stay || !checkIn) return;

    inFlight.current = true;
    setBusy(true);
    if (!idempotencyKey.current) idempotencyKey.current = newIdempotencyKey();
    const base = {
      propertyId: property.id,
      roomTypeId: room.id,
      checkInAt: checkIn.toISOString(),
      durationHours: stay.hours,
      guestCount: guests,
      guestName: name.trim(),
      guestPhone: phone,
    };
    try {
      let bookingId: string;
      if (signedIn && accessToken) {
        const b = await bookingsApi.create(accessToken, { ...base, bookingType: stay.hours >= 24 ? "fullday" : "hourly" });
        bookingId = b.id;
      } else {
        const created = await guestBookingsApi.create(base, idempotencyKey.current);
        saveGuestToken(created.booking.id, created.accessToken);
        bookingId = created.booking.id;
      }
      router.push(`/pay/${bookingId}?method=${method}`);
    } catch (err) {
      setFormError(bookError(err));
      inFlight.current = false;
      setBusy(false);
    }
  }

  const summary = (
    <div className="rounded-lg border border-line bg-paper p-4 shadow-2">
      {photo && (
        <div className="relative mb-4 aspect-[16/7] overflow-hidden rounded-md bg-sunk">
          <Image src={photo} alt="" fill sizes="300px" className="object-cover" />
        </div>
      )}
      <p className="text-xl font-extrabold tracking-[-0.02em] text-ink">{property.name}</p>
      <p className="text-muted">{when}</p>
      {quoteState === "loading" && <p className="mt-3 text-muted">Checking the price…</p>}
      {quoteState === "error" && (
        <p className="mt-3 text-ink">We couldn&apos;t get the price just now. Please reload the page in a moment.</p>
      )}
      {quote && quoteState === "ok" && (
        <>
          <dl className="mt-3 divide-y divide-line border-y border-line">
            <div className="flex justify-between py-2.5 text-ink">
              <dt>Room, {stayLabel(stay.hours).toLowerCase()}</dt>
              <dd>{rupees(quote.basePaise)}</dd>
            </div>
            <div className="flex justify-between py-2.5 text-ink">
              <dt>GST ({quote.gstRatePct}%)</dt>
              <dd>{rupees(quote.gstPaise)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-muted">Total</p>
          <p data-testid="checkout-total" className="text-[1.75rem] leading-none font-extrabold tracking-[-0.02em] text-ink">
            <span key={quote.totalPaise} className="-mx-1 rounded-sm px-1 motion-safe:animate-ez-flash">
              {rupees(quote.totalPaise)}
            </span>
          </p>
          {festivalLine(quote) && <p className="mt-1 text-sm font-semibold text-on-tint">{festivalLine(quote)}</p>}
        </>
      )}
      <p className="mt-2 text-sm font-semibold text-ink">{refundLine(checkIn, stay.hours, now)}</p>
    </div>
  );

  const payButton = (block: boolean) => (
    <button
      type="button"
      onClick={pay}
      aria-disabled={!canPay || busy || undefined}
      data-testid="pay-button"
      className={cn(ezButton({ variant: "primary", block }))}
    >
      {busy ? "Holding your room…" : payLabel}
    </button>
  );

  return (
    <main className="mx-auto w-full max-w-page px-page pt-6 pb-16 max-[999px]:pb-0">
      {back}
      <h1 className={cn(h1, "mt-2")}>Confirm and pay</h1>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)_340px] gap-14 max-[999px]:grid-cols-1 max-[999px]:gap-8">
        <div>
          {started ? (
            <p className="rounded-lg bg-tint p-4 text-ink">
              This start time has passed. Go back to {property.name} to pick another time.
            </p>
          ) : (
            <p className="rounded-lg bg-tint p-4 text-ink">
              When you tap Pay, we hold this room for you while you pay. You&apos;ll see how long on the next screen.
            </p>
          )}

          <section className="mt-8" aria-labelledby="who-title">
            <h2 id="who-title" className={h2}>
              Who&apos;s staying?
            </h2>
            {restoring ? (
              <p className="mt-1 text-muted" role="status">Checking your login…</p>
            ) : signedIn ? (
              <p className="mt-1 text-ink">You&apos;re logged in, so this booking goes in My bookings.</p>
            ) : (
              <p className="mt-1 text-ink">
                No account needed.{" "}
                <Link
                  href={`/login?redirect=${encodeURIComponent(`/checkout/${property.id}?${new URLSearchParams({ room: room.id, date: stay.date, time: stay.time, hours: String(stay.hours) })}`)}`}
                  className="font-semibold underline underline-offset-4"
                >
                  Log in
                </Link>{" "}
                if you have one.
              </p>
            )}

            <div className="mt-5 grid grid-cols-2 gap-5 max-[640px]:grid-cols-1">
              <EzField
                label="Name on photo ID"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={errors.name}
                maxLength={100}
              />
              <div>
                <label htmlFor="co-phone" className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
                  Mobile number
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink" aria-hidden="true">
                    +91
                  </span>
                  <input
                    id="co-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    aria-invalid={errors.phone ? true : undefined}
                    aria-describedby={`co-phone-hint${errors.phone ? " co-phone-err" : ""}`}
                    className="min-h-control w-full rounded-md border-[1.5px] border-control-edge bg-paper px-3.5 py-2.5 text-base text-ink aria-invalid:border-2 aria-invalid:border-danger"
                  />
                </div>
                <p id="co-phone-hint" className="mt-1.5 text-sm text-muted">
                  10 digits. The hotel sees it with your booking.
                </p>
                {errors.phone && (
                  <p id="co-phone-err" className="mt-1.5 text-[0.9375rem] font-semibold text-danger">
                    {errors.phone}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="co-guests" className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
                  Guests
                </label>
                <select
                  id="co-guests"
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  className="min-h-control w-full rounded-md border-[1.5px] border-control-edge bg-paper px-3 text-ink"
                >
                  {Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "1 adult" : `${n} adults`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="mt-3 text-ink">Each guest shows photo ID at the front desk.</p>
            {!couples && (
              <p className="mt-2 font-semibold text-on-tint">This hotel doesn&apos;t accept unmarried couples.</p>
            )}
          </section>

          <fieldset className="mt-8">
            <legend className={h2}>How would you like to pay?</legend>
            <div className="mt-4 space-y-3">
              {METHODS.map((m) => (
                <label
                  key={m.id}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-lg border-[1.5px] p-4 motion-safe:transition-colors motion-safe:duration-150",
                    method === m.id ? "border-2 border-ink bg-tint" : "border-control-edge bg-paper",
                  )}
                >
                  <input
                    type="radio"
                    name="method"
                    value={m.id}
                    checked={method === m.id}
                    onChange={() => setMethod(m.id)}
                    className="mt-1 size-5 accent-ink"
                  />
                  <span>
                    <span className="block font-semibold text-ink">{m.name}</span>
                    <span className="block text-sm text-muted">{m.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <p className="mt-6 text-ink">
            <b>Cancelling:</b> {refundLine(checkIn, stay.hours, now)}{" "}
            <Link href="/cancellation-and-refunds" className="font-semibold underline underline-offset-4">
              Cancellation and refunds
            </Link>
          </p>

          {formError && (
            <p role="alert" className="mt-4 font-semibold text-danger">
              {formError}
            </p>
          )}

          <div className="mt-8 min-[1000px]:hidden">{summary}</div>
        </div>

        <aside className="max-[999px]:hidden">
          <div className="sticky top-6 space-y-4">
            {summary}
            {payButton(true)}
          </div>
        </aside>
      </div>

      {/* Phones: the total and the Pay button stay at the bottom of the screen. */}
      <div className="sticky bottom-0 z-20 -mx-5 mt-8 hidden border-t border-line bg-paper px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] max-[999px]:block">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Total</p>
            <p className="text-xl font-extrabold text-ink">{quote ? rupees(quote.totalPaise) : "—"}</p>
          </div>
          {payButton(false)}
        </div>
      </div>
    </main>
  );
}
