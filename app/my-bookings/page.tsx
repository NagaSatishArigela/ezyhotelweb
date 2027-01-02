"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { bookingsApi, guestBookingsApi, publicPropertiesApi, type Booking } from "@/lib/api";
import { forgetGuestToken, guestBookingIds, guestToken } from "@/lib/guest-bookings";
import { istDate, stayLabel } from "@/lib/search";
import { whenLabel } from "@/lib/stay-picker";
import { rupees } from "@/lib/stay-price";
import { useHydrated } from "@/modules/auth/hooks/useHydrated";
import { useAppSelector } from "@/store/hooks";
import { selectAccessToken, selectUser } from "@/store/selectors/authSelectors";
import WriteReviewModal from "@/components/client/WriteReviewModal";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const h1 = "text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]";
const h2 = "text-[1.4375rem] font-extrabold tracking-[-0.025em] text-ink";

const STATUS: Record<Booking["status"], string> = {
  pending_payment: "Not paid yet",
  confirmed: "Booked",
  checked_in: "Checked in",
  completed: "Stayed",
  cancelled: "Cancelled",
  no_show: "Missed",
  voided: "Cancelled by the hotel",
};

const UPCOMING = new Set<Booking["status"]>(["pending_payment", "confirmed", "checked_in"]);

/**
 * My bookings: a signed-in guest's stays from their account, plus stays
 * booked in this browser with no account (by their private tokens). Each
 * opens its pass, where the guest adds time or cancels.
 */
export default function MyBookingsPage() {
  const hydrated = useHydrated();
  const user = useAppSelector(selectUser);
  const accessToken = useAppSelector(selectAccessToken);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [accountFailed, setAccountFailed] = useState(false);
  const [review, setReview] = useState<Booking | null>(null);

  useEffect(() => {
    if (!hydrated || (user && !accessToken)) return;
    let live = true;
    (async () => {
      const found = new Map<string, Booking>();
      if (accessToken) {
        try {
          const res = await bookingsApi.myBookings(accessToken, { limit: 50 });
          for (const b of res.items) found.set(b.id, b);
        } catch {
          if (live) setAccountFailed(true);
        }
      }
      const localIds = guestBookingIds();
      const local = await Promise.allSettled(
        localIds.map(async (id) => {
          const token = guestToken(id);
          return token ? guestBookingsApi.get(id, token) : null;
        }),
      );
      local.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value) {
          if (!found.has(r.value.id)) found.set(r.value.id, r.value);
        } else if (r.status === "rejected" && (r.reason as { status?: number })?.status === 404) {
          // The server no longer knows this token: drop it.
          forgetGuestToken(localIds[i]);
        }
      });
      const list = [...found.values()].sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
      if (!live) return;
      setBookings(list);
      const ids = [...new Set(list.map((b) => b.propertyId))];
      const hotels = await Promise.allSettled(ids.map((id) => publicPropertiesApi.getById(id)));
      if (!live) return;
      const m = new Map<string, string>();
      hotels.forEach((h, i) => h.status === "fulfilled" && m.set(ids[i], h.value.name));
      setNames(m);
    })();
    return () => {
      live = false;
    };
  }, [hydrated, user, accessToken]);

  const upcoming = (bookings ?? []).filter((b) => UPCOMING.has(b.status)).reverse();
  const past = (bookings ?? []).filter((b) => !UPCOMING.has(b.status));

  const row = (b: Booking) => {
    const checkIn = new Date(b.checkInAt);
    const name = names.get(b.propertyId) ?? "Your hotel";
    const href = b.status === "pending_payment" ? `/pay/${b.id}` : `/pass/${b.id}`;
    return (
      <li key={b.id} className="flex items-start justify-between gap-4 border-b border-line py-4 max-[640px]:flex-col max-[640px]:gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-ink">
            <Link href={href} className="underline-offset-4 hover:underline">
              {name}
            </Link>
          </p>
          <p className="text-muted">
            {whenLabel(checkIn)}, {stayLabel(b.durationHours).toLowerCase()} · {rupees(b.totalAmountPaise)}
          </p>
          <p className={cn("text-sm font-semibold", b.status === "confirmed" ? "text-success" : "text-ink")}>
            {STATUS[b.status] ?? b.status}
            {b.status === "confirmed" && istDate(checkIn) === istDate(new Date()) ? ", today" : ""}
            <span className="font-normal text-muted"> · {b.bookingRef}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <Link href={href} className={ezButton({ variant: "secondary" })}>
            {b.status === "pending_payment" ? "Finish paying" : UPCOMING.has(b.status) ? "Open pass" : "See booking"}
          </Link>
          {b.status === "completed" && accessToken && b.guestId && (
            <button type="button" onClick={() => setReview(b)} className={ezButton({ variant: "text" })}>
              Write a review
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <main className="mx-auto w-full max-w-page px-8 pt-10 pb-16 max-[640px]:px-5 max-[640px]:pt-6">
      <h1 className={h1}>My bookings</h1>
      {!bookings ? (
        <p className="mt-4 text-muted">Loading your bookings…</p>
      ) : (
        <>
          {accountFailed && (
            <p role="alert" className="mt-4 font-semibold text-danger">
              We couldn&apos;t load your account&apos;s bookings just now. Please reload the page.
            </p>
          )}
          {bookings.length === 0 && (
            <div className="mt-4">
              <p className="text-ink">{user ? "No bookings yet." : "No bookings on this phone or browser yet."}</p>
              <Link href="/hotels" className={cn(ezButton({ variant: "primary" }), "mt-4")}>
                Find a room
              </Link>
            </div>
          )}
          {upcoming.length > 0 && (
            <section className="mt-6" aria-labelledby="upcoming-title">
              <h2 id="upcoming-title" className={h2}>
                Coming up
              </h2>
              <ul className="mt-2">{upcoming.map(row)}</ul>
            </section>
          )}
          {past.length > 0 && (
            <section className="mt-10" aria-labelledby="past-title">
              <h2 id="past-title" className={h2}>
                Earlier
              </h2>
              <ul className="mt-2">{past.map(row)}</ul>
            </section>
          )}
        </>
      )}

      {!user && (
        <section className="mt-10 rounded-lg bg-tint p-5" aria-labelledby="login-title">
          <h2 id="login-title" className={cn(h2, "text-xl")}>
            Booked on another phone?
          </h2>
          <p className="mt-1 text-ink">Log in with the mobile number you booked with to see all your stays on any phone.</p>
          <Link href={`/login?redirect=${encodeURIComponent("/my-bookings")}`} className={cn(ezButton({ variant: "secondary" }), "mt-3")}>
            Log in
          </Link>
        </section>
      )}

      {review && accessToken && (
        <WriteReviewModal
          bookingId={review.id}
          hotelName={names.get(review.propertyId) ?? "the hotel"}
          accessToken={accessToken}
          onClose={() => setReview(null)}
          onSuccess={() => setReview(null)}
        />
      )}
    </main>
  );
}
