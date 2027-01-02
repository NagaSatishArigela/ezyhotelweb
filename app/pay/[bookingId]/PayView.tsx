"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { publicPropertiesApi, type Booking, type PaymentOrder, type PublicPropertyDetail } from "@/lib/api";
import { bookingCalls, type BookingAccess } from "@/lib/booking-access";
import { stateAfterPayError, stateOfBooking, type PayState } from "@/lib/payment-state";
import { istDate } from "@/lib/search";
import { whenLabel } from "@/lib/stay-picker";
import { rupees } from "@/lib/stay-price";
import { CONTACT } from "@/lib/site";
import { useBookingAccess } from "@/components/client/useBookingAccess";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const h1 = "text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]";
const POLL_MS = 5000;

type Method = "upi" | "card";
type Shown = PayState | "loading" | "missing";

export function PayView({ bookingId, initialMethod }: { bookingId: string; initialMethod: Method }) {
  const access = useBookingAccess(bookingId);
  if (access === "checking") return <Shell><p className="text-muted">Opening your booking…</p></Shell>;
  if (access === "none") return <Missing />;
  return <Pay bookingId={bookingId} access={access} initialMethod={initialMethod} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-[720px] px-8 pt-10 pb-16 max-[640px]:px-5 max-[640px]:pt-6">{children}</main>;
}

function Missing() {
  return (
    <Shell>
      <h1 className={h1}>We can&apos;t open this booking here</h1>
      <p className="mt-3 text-ink">
        It was made on another phone or browser, or you&apos;re not logged in. Log in with the mobile number you booked with
        to see it in My bookings.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={`/login?redirect=${encodeURIComponent("/my-bookings")}`} className={ezButton({ variant: "primary" })}>
          Log in
        </Link>
        <a href={CONTACT.phoneHref} className={ezButton({ variant: "secondary" })}>
          Call support
        </a>
      </div>
    </Shell>
  );
}

function Pay({ bookingId, access, initialMethod }: { bookingId: string; access: BookingAccess; initialMethod: Method }) {
  const router = useRouter();
  const calls = useRef(bookingCalls(bookingId, access));
  // The signed-in session's token is renewed every few minutes.
  useEffect(() => {
    calls.current = bookingCalls(bookingId, access);
  });

  const [booking, setBooking] = useState<Booking | null>(null);
  const [property, setProperty] = useState<PublicPropertyDetail | null>(null);
  const [state, setState] = useState<Shown>("loading");
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [method, setMethod] = useState<Method>(initialMethod);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const paying = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  /** Reads the booking again and shows what it says. */
  const refresh = useCallback(async (): Promise<PayState | null> => {
    try {
      const b = await calls.current.get();
      setBooking(b);
      const s = stateOfBooking(b, new Date());
      setState(s);
      return s;
    } catch {
      return null;
    }
  }, []);

  // First load: the booking, its hotel, and an order to pay.
  useEffect(() => {
    let live = true;
    (async () => {
      let b: Booking;
      try {
        b = await calls.current.get();
      } catch {
        if (live) setState("missing");
        return;
      }
      if (!live) return;
      setBooking(b);
      publicPropertiesApi.getById(b.propertyId).then((p) => live && setProperty(p)).catch(() => {});
      setState(stateOfBooking(b, new Date()));
    })();
    return () => {
      live = false;
    };
  }, [refresh]);

  // Waiting with no order yet (first load, or after a failed try): make one.
  const makingOrder = useRef(false);
  useEffect(() => {
    if (state !== "waiting" || order || makingOrder.current) return;
    makingOrder.current = true;
    calls.current
      .createPaymentOrder()
      .then((o) => setOrder(o))
      .catch(async (err) => {
        const s = await refresh();
        if (s === "waiting" || s === null) setState(stateAfterPayError(err));
      })
      .finally(() => {
        makingOrder.current = false;
      });
  }, [state, order, refresh]);

  // Paid: on to the pass. Replace, so Back doesn't land on the payment page.
  useEffect(() => {
    if (state === "paid") router.replace(`/pass/${bookingId}`);
  }, [state, bookingId, router]);

  // While waiting: watch the clock for the hold, and the booking for a payment
  // confirmed elsewhere (the bank's app, another tab).
  useEffect(() => {
    if (state !== "waiting") return;
    const tick = setInterval(() => setNow(new Date()), 1000);
    const poll = setInterval(() => {
      if (!paying.current) void refresh();
    }, POLL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [state, refresh]);

  const holdOver = booking?.holdUntil != null && new Date(booking.holdUntil).getTime() <= now.getTime();
  const view: Shown = state === "waiting" && holdOver ? "expired" : state;

  // Each new state is a new screen: move focus to its heading for screen readers.
  useEffect(() => {
    if (view !== "loading") heading.current?.focus();
  }, [view]);

  async function newOrder() {
    setBusy(true);
    setNote(null);
    try {
      setOrder(await calls.current.createPaymentOrder());
      setState("waiting");
    } catch (err) {
      const s = await refresh();
      if (s === "waiting" || s === null) setState(stateAfterPayError(err));
    } finally {
      setBusy(false);
    }
  }

  /** Sandbox only: stands in for the bank approving (or declining) the payment. */
  async function testPayment(approve: boolean) {
    if (!order || paying.current) return;
    paying.current = true;
    setBusy(true);
    setNote(null);
    try {
      const signed = approve
        ? await calls.current.simulatePayment(order.orderId)
        : { paymentId: `pay_test_declined_${Date.now()}`, signature: "declined" };
      const b = await calls.current.verifyPayment({ orderId: order.orderId, ...signed });
      setBooking(b);
      setState(stateOfBooking(b, new Date()));
    } catch (err) {
      const s = await refresh();
      if (s === "waiting" || s === null) {
        setOrder(null);
        setState(stateAfterPayError(err));
      }
    } finally {
      paying.current = false;
      setBusy(false);
    }
  }

  async function checkPayment() {
    setBusy(true);
    const s = await refresh();
    setBusy(false);
    if (s === "waiting") setNote("Nothing yet. If you've approved it, give it a minute, then check again.");
    if (s == null) setNote("We couldn't check just now. Please try again in a moment.");
  }

  if (view === "loading" || !booking) return <Shell><p className="text-muted">Opening your booking…</p></Shell>;
  if (view === "missing") return <Missing />;

  const checkIn = new Date(booking.checkInAt);
  const checkOut = new Date(booking.checkOutAt);
  const total = rupees(booking.totalAmountPaise);
  const hotelName = property?.name ?? "Your hotel";
  const held = booking.holdUntil ? `Held until ${whenLabel(new Date(booking.holdUntil), istDate(new Date()))}` : "";
  const otherMethod: Method = method === "upi" ? "card" : "upi";
  const backToHotel = `/hotels/${booking.propertyId}?${new URLSearchParams({
    date: istDate(checkIn),
    // The hotel's clock: IST.
    time: new Date(checkIn.getTime() + 330 * 60_000).toISOString().slice(11, 16),
    hours: String(booking.durationHours),
  })}`;

  const stayRows = (right: string) => (
    <dl className="mt-6 divide-y divide-line border-y border-line text-ink">
      <div className="flex justify-between gap-4 py-3">
        <dt>{hotelName}</dt>
        <dd className="font-semibold">{total}</dd>
      </div>
      <div className="flex justify-between gap-4 py-3">
        <dt>
          {whenLabel(checkIn)} to {whenLabel(checkOut, istDate(checkIn))}
        </dt>
        <dd>{right}</dd>
      </div>
    </dl>
  );

  const title = (text: string) => (
    <h1 ref={heading} tabIndex={-1} className={cn(h1, "outline-none")}>
      {text}
    </h1>
  );

  const sandbox = order?.provider === "sandbox" && view === "waiting" && (
    <div className="mt-6 rounded-lg border-[1.5px] border-dashed border-control-edge bg-sunk p-4" data-testid="sandbox-pay">
      <p className="font-semibold text-ink">Test payment</p>
      <p className="mt-1 text-sm text-muted">This is the test system, so no money moves. Choose what the bank does.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" onClick={() => testPayment(true)} aria-disabled={busy || undefined} className={ezButton({ variant: "secondary" })}>
          Approve test payment
        </button>
        <button type="button" onClick={() => testPayment(false)} aria-disabled={busy || undefined} className={ezButton({ variant: "text" })}>
          Decline it
        </button>
      </div>
    </div>
  );

  return (
    <Shell>
      <div aria-live="polite" key={view} className="motion-safe:animate-ez-in">
        {view === "waiting" && (
          <>
            {title(method === "upi" ? `Approve ${total} in your UPI app` : `Pay ${total} with your card or bank`)}
            <p className="mt-3 text-ink">
              {method === "upi"
                ? "On your phone, the app opens with the amount filled in. Approve it, then come back here. This page updates by itself."
                : "Your bank's page opens. Finish there, then come back here. This page updates by itself."}
            </p>
            <p className="mt-2 text-ink">Nothing there yet? It can take up to a minute.</p>
            {stayRows(held)}
            {sandbox}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={checkPayment} aria-disabled={busy || undefined} className={ezButton({ variant: "primary" })}>
                Check payment
              </button>
              <button
                type="button"
                onClick={() => {
                  setMethod(otherMethod);
                  void newOrder();
                }}
                aria-disabled={busy || undefined}
                className={ezButton({ variant: "secondary" })}
              >
                Pay another way
              </button>
            </div>
          </>
        )}

        {view === "failed" && (
          <>
            {title("Your payment didn't go through")}
            <p className="mt-3 text-ink">The bank declined it, so the room isn&apos;t booked yet. We still have your details.</p>
            <p className="mt-2 text-ink">If your bank shows {total} as taken, it goes back to you automatically.</p>
            {stayRows(held)}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={newOrder} aria-disabled={busy || undefined} className={ezButton({ variant: "primary" })}>
                {method === "upi" ? "Try UPI again" : "Try the card again"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMethod(otherMethod);
                  void newOrder();
                }}
                aria-disabled={busy || undefined}
                className={ezButton({ variant: "secondary" })}
              >
                Pay another way
              </button>
            </div>
          </>
        )}

        {view === "expired" && (
          <>
            {title("Your hold on this room has ended")}
            <p className="mt-3 text-ink">The room may still be free. Check it again and book in a few taps.</p>
            <p className="mt-2 text-ink">You haven&apos;t been charged.</p>
            {stayRows("Not held")}
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={backToHotel} className={ezButton({ variant: "primary" })}>
                Check the room again
              </Link>
              <Link href="/hotels" className={ezButton({ variant: "secondary" })}>
                See other hotels
              </Link>
            </div>
          </>
        )}

        {view === "unsure" && (
          <>
            {title("We're checking with your bank")}
            <p className="mt-3 text-ink">
              Please don&apos;t pay again. {total} may have left your account, but your bank hasn&apos;t confirmed it to us yet.
            </p>
            <p className="mt-2 text-ink">Check again in a minute. If it doesn&apos;t clear, call us and we&apos;ll sort it out.</p>
            {stayRows("Held while we check")}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={checkPayment} aria-disabled={busy || undefined} className={ezButton({ variant: "primary" })}>
                Check again
              </button>
              <a href={CONTACT.phoneHref} className={ezButton({ variant: "secondary" })}>
                Call support
              </a>
            </div>
          </>
        )}

        {view === "cancelled" && (
          <>
            {title("This booking was cancelled")}
            <p className="mt-3 text-ink">Nothing is waiting to be paid. You can book the room again.</p>
            <div className="mt-6">
              <Link href={backToHotel} className={ezButton({ variant: "primary" })}>
                Book again
              </Link>
            </div>
          </>
        )}

        {view === "paid" && title("Payment received. Opening your pass…")}

        {note && (
          <p role="status" className="mt-4 text-ink">
            {note}
          </p>
        )}
      </div>
    </Shell>
  );
}
