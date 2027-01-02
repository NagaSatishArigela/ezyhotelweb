"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import QRCode from "react-qr-code";
import { publicPropertiesApi, type Booking, type PublicPropertyDetail } from "@/lib/api";
import { bookingCalls, type BookingAccess } from "@/lib/booking-access";
import { deskPass } from "@/lib/checkin";
import { istDate, stayLabel } from "@/lib/search";
import { refundLine, whenLabel } from "@/lib/stay-picker";
import { rupees } from "@/lib/stay-price";
import { CONTACT } from "@/lib/site";
import { useBookingAccess } from "@/components/client/useBookingAccess";
import { useOnline } from "@/components/client/useOnline";
import { PassActions } from "@/components/client/PassActions";
import { KeepOnPhone } from "@/components/client/InstallAppButton";
import { useSavedPass } from "@/components/client/useSavedPass";
import { savePass, type SavedPass } from "@/lib/saved-passes";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const h1 = "text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]";
const h2 = "text-[1.4375rem] font-extrabold tracking-[-0.025em] text-ink";

export function PassView({ bookingId }: { bookingId: string }) {
  const access = useBookingAccess(bookingId);
  const saved = useSavedPass(bookingId);
  const online = useOnline();
  // Offline the saved copy is the pass (a signed-in session can't be restored offline).
  if (saved && !online) return <SavedOnly saved={saved} />;
  if (access === "checking") return <Shell><p className="text-muted">Opening your pass…</p></Shell>;
  if (access === "none") return saved ? <SavedOnly saved={saved} /> : <NotHere />;
  return <Pass bookingId={bookingId} access={access} saved={saved} />;
}

/** The saved copy alone: no internet, or no way to reach the booking from here. */
function SavedOnly({ saved }: { saved: SavedPass }) {
  return (
    <Shell>
      <PassBody booking={saved.booking as Booking} hotelName={saved.hotel?.name ?? null} address={saved.hotel?.address ?? ""} offline />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-page px-page pt-8 pb-16 max-[640px]:pt-6">{children}</main>;
}

function NotHere() {
  return (
    <Shell>
      <h1 className={h1}>We can&apos;t open this pass here</h1>
      <p className="mt-3 max-w-prose text-ink">
        It was booked on another phone or browser, or you&apos;re not logged in. Log in with the mobile number you booked
        with to see it in My bookings. At the hotel, your booking reference works too.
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

function Pass({ bookingId, access, saved }: { bookingId: string; access: BookingAccess; saved: SavedPass | null }) {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [property, setProperty] = useState<PublicPropertyDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => new Date());
  const online = useOnline();

  useEffect(() => {
    let live = true;
    bookingCalls(bookingId, access)
      .get()
      .then((b) => {
        if (!live) return;
        setBooking(b);
        savePass(b, null);
        publicPropertiesApi
          .getById(b.propertyId)
          .then((p) => {
            if (!live) return;
            setProperty(p);
            savePass(b, { name: p.name, address: [p.addressLine1, p.area, p.city].filter(Boolean).join(", ") });
          })
          .catch(() => {});
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // The access object is rebuilt each render; the booking id and kind decide what to load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, access.kind]);

  // Keep the saved copy in step with changes made here (extra hours, a cancel).
  useEffect(() => {
    if (booking) savePass(booking, null);
  }, [booking]);

  if (failed && saved) return <SavedOnly saved={saved} />;
  if (failed) return <NotHere />;
  if (!booking) return <Shell><p className="text-muted">Opening your pass…</p></Shell>;

  const address = property ? [property.addressLine1, property.area, property.city].filter(Boolean).join(", ") : "";
  const photo = property?.photos.find((p) => p.isPrimary)?.url ?? property?.photos[0]?.url ?? property?.primaryImageUrl ?? null;
  const directions =
    property?.latitude != null && property?.longitude != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${property.latitude},${property.longitude}`
      : address
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${property?.name ?? ""}, ${address}`)}`
        : null;

  return (
    <Shell>
      <PassBody
        booking={booking}
        hotelName={property?.name ?? saved?.hotel?.name ?? null}
        address={address || saved?.hotel?.address || ""}
        photo={photo}
        directions={directions}
        offline={!online}
        guest={access.kind === "guest"}
        now={now}
        actions={<PassActions booking={booking} calls={bookingCalls(bookingId, access)} onChange={setBooking} offline={!online} />}
      />
    </Shell>
  );
}

function PassBody({
  booking,
  hotelName,
  address,
  photo = null,
  directions = null,
  offline,
  guest = false,
  now = new Date(),
  actions = null,
}: {
  booking: Booking;
  hotelName: string | null;
  address: string;
  photo?: string | null;
  directions?: string | null;
  offline: boolean;
  guest?: boolean;
  now?: Date;
  actions?: React.ReactNode;
}) {
  const checkIn = new Date(booking.checkInAt);
  const checkOut = new Date(booking.checkOutAt);
  const pass = deskPass(booking);

  const heading =
    booking.status === "confirmed"
      ? "Your room is booked"
      : booking.status === "checked_in"
        ? "You're checked in"
        : booking.status === "completed"
          ? "Thanks for staying"
          : booking.status === "pending_payment"
            ? "This booking isn't paid yet"
            : "This booking was cancelled";

  const ref = booking.bookingRef;

  const card = (
    <div className="rounded-lg bg-ink p-5 text-paper motion-safe:animate-ez-in" data-testid="pass-card">
      <div className="flex items-start gap-6 max-[640px]:flex-col max-[640px]:items-stretch">
        {pass.kind === "qr" && (
          <div className="self-center rounded-md bg-paper p-3">
            <QRCode value={pass.value} size={136} aria-label={`Check-in code for booking ${ref}`} />
          </div>
        )}
        <dl className="space-y-2">
          <div>
            <dt className="text-sm opacity-85">Booking</dt>
            <dd className="text-xl font-extrabold tracking-[-0.01em]" data-testid="pass-ref">
              {ref}
            </dd>
          </div>
          <div>
            <dt className="text-sm opacity-85">Arrive</dt>
            <dd className="text-xl font-extrabold text-brand">{whenLabel(checkIn)}</dd>
          </div>
          <div>
            <dt className="text-sm opacity-85">Leave by</dt>
            <dd className="text-xl font-extrabold text-brand">{whenLabel(checkOut, istDate(checkIn))}</dd>
          </div>
        </dl>
      </div>
      {pass.kind === "reference" && (
        <p className="mt-4 text-sm">Give this booking reference at the front desk.</p>
      )}
    </div>
  );

  const hotel = hotelName && (
    <section aria-labelledby="hotel-title">
      {photo && (
        <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-sunk">
          <Image src={photo} alt="" fill sizes="(max-width: 999px) 100vw, 340px" className="object-cover" />
        </div>
      )}
      <h2 id="hotel-title" className="mt-3 text-xl font-extrabold tracking-[-0.02em] text-ink">
        {hotelName}
      </h2>
      {address && <p className="text-muted">{address}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {directions && (
          <a href={directions} target="_blank" rel="noopener noreferrer" className={ezButton({ variant: "secondary" })}>
            Get directions
          </a>
        )}
        <a href={CONTACT.phoneHref} className={ezButton({ variant: "secondary" })}>
          Call us
        </a>
      </div>
    </section>
  );

  const paid = booking.paymentStatus === "paid" || ["confirmed", "checked_in", "completed"].includes(booking.status);
  const refunding =
    (booking.refundAmountPaise != null && booking.refundAmountPaise > 0) ||
    booking.paymentStatus === "refunded";
  const moneyTitle = refunding ? "Refund" : paid ? "Paid" : "Not paid";
  const money = (
    <section aria-labelledby="paid-title" className="border-t border-line pt-5">
      <h2 id="paid-title" className="text-lg font-extrabold text-ink">
        {moneyTitle}
      </h2>
      <p className="mt-1 flex justify-between text-muted">
        <span>{stayLabel(booking.durationHours)}, GST included</span>
        <span className="font-semibold text-ink">{rupees(booking.totalAmountPaise)}</span>
      </p>
      {booking.status === "confirmed" && (
        <p className="mt-1 text-sm text-muted">{refundLine(checkIn, booking.durationHours, now)}</p>
      )}
      {booking.refundAmountPaise != null && booking.refundAmountPaise > 0 && (
        <p className="mt-1 text-sm text-ink">{rupees(booking.refundAmountPaise)} is being refunded to how you paid.</p>
      )}
    </section>
  );

  return (
    <>
      {offline && (
        <p className="-mx-8 -mt-8 mb-6 bg-ink px-8 py-3 text-paper max-[640px]:-mx-5 max-[640px]:-mt-6 max-[640px]:px-5" role="status">
          <b>You&apos;re offline.</b> This pass still works at the front desk.
        </p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_340px] gap-12 max-[999px]:grid-cols-1 max-[999px]:gap-8">
        <div>
          <h1 className={h1}>{heading}</h1>
          {booking.status === "confirmed" && (
            <p className="mt-1 text-muted">Show this code and your photo ID at the front desk.</p>
          )}
          {booking.status === "pending_payment" && (
            <p className="mt-2">
              <Link href={`/pay/${booking.id}`} className="font-semibold underline underline-offset-4">
                Finish paying
              </Link>
            </p>
          )}
          <div className="mt-5">{["confirmed", "checked_in"].includes(booking.status) && card}</div>

          {["confirmed", "checked_in"].includes(booking.status) && (
            <p className="mt-3 text-ink">
              <b>Saved on this device.</b> It opens without internet.
            </p>
          )}

          {actions ?? (offline && ["confirmed", "checked_in"].includes(booking.status) && (
            <section className="mt-8" aria-labelledby="more-time-title">
              <h2 id="more-time-title" className={cn(h2, "text-xl")}>
                Need more time?
              </h2>
              <p className="mt-1 text-ink">Connect to the internet to add time or cancel.</p>
            </section>
          ))}

          {guest && !offline && (
            <section className="mt-8 rounded-lg bg-tint p-5" aria-labelledby="again-title">
              <h2 id="again-title" className={cn(h2, "text-xl")}>
                Booking again?
              </h2>
              <p className="mt-1 text-ink">
                Log in with the mobile number you booked with to see all your stays on any phone.
              </p>
              <Link
                href={`/login?redirect=${encodeURIComponent(`/pass/${booking.id}`)}`}
                className={cn(ezButton({ variant: "secondary" }), "mt-3")}
              >
                Log in
              </Link>
            </section>
          )}

          <div className="mt-8 min-[1000px]:hidden space-y-6">
            {hotel}
            {money}
            <KeepOnPhone />
          </div>
        </div>
        <aside className="space-y-6 max-[999px]:hidden">
          {hotel}
          {money}
          <KeepOnPhone />
        </aside>
      </div>
    </>
  );
}
