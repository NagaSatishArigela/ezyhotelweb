"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, type Booking, type CancelPreview, type ExtensionOrder, type ExtensionQuote } from "@/lib/api";
import type { BookingCalls } from "@/lib/booking-access";
import { refundSentence, stateAfterPayError } from "@/lib/payment-state";
import { istDate } from "@/lib/search";
import { whenLabel } from "@/lib/stay-picker";
import { rupees } from "@/lib/stay-price";
import { CONTACT } from "@/lib/site";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const h2 = "text-[1.4375rem] font-extrabold tracking-[-0.025em] text-ink";

type Extend =
  | { kind: "loading" }
  | { kind: "offer"; quote: ExtensionQuote }
  | { kind: "full" }
  | { kind: "error" }
  | { kind: "approve"; order: ExtensionOrder }
  | { kind: "declined"; quote: ExtensionQuote }
  | { kind: "unsure" };

type Cancel =
  | { kind: "closed" }
  | { kind: "loading" }
  | { kind: "confirm"; preview: CancelPreview }
  | { kind: "error"; message: string };

/**
 * "Need more time?" and "Cancel booking" on the pass. Every price and refund
 * comes from the server: the extra hour's quote (capped at the full-day price)
 * and the cancel preview (the same rule the server cancels by).
 */
export function PassActions({
  booking,
  calls,
  onChange,
  offline,
}: {
  booking: Booking;
  calls: BookingCalls;
  onChange: (b: Booking) => void;
  offline: boolean;
}) {
  const [extend, setExtend] = useState<Extend>({ kind: "loading" });
  const [cancel, setCancel] = useState<Cancel>({ kind: "closed" });
  const [busy, setBusy] = useState(false);
  // Shown after time is added; the next hour is quoted again underneath.
  const [addedLeave, setAddedLeave] = useState<string | null>(null);
  const checkOut = booking.checkOutAt;
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  // Quote one more hour whenever the stay's end changes.
  useEffect(() => {
    if (offline) return;
    let on = true;
    calls
      .extendQuote(1)
      .then((quote) => on && setExtend(quote.available ? { kind: "offer", quote } : { kind: "full" }))
      .catch((err) => on && setExtend(err instanceof ApiError && err.status === 409 ? { kind: "full" } : { kind: "error" }));
    return () => {
      on = false;
    };
    // calls is rebuilt each render; the stay's end decides when to ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkOut, offline]);

  async function addHour() {
    setBusy(true);
    try {
      const order = await calls.extendOrder(1);
      if (order.applied && order.booking) {
        setAddedLeave(order.booking.checkOutAt);
        setExtend({ kind: "loading" });
        onChange(order.booking);
      } else {
        setExtend({ kind: "approve", order });
      }
    } catch (err) {
      setExtend(err instanceof ApiError && err.status === 409 ? { kind: "full" } : { kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  /** Sandbox only: stands in for the bank approving or declining the extra hour. */
  async function testExtension(order: ExtensionOrder, approve: boolean) {
    if (!order.orderId) return;
    setBusy(true);
    try {
      const signed = approve
        ? await calls.extendSimulate(order.orderId)
        : { paymentId: `pay_test_declined_${Date.now()}`, signature: "declined" };
      const b = await calls.extendVerify({ orderId: order.orderId, ...signed });
      setAddedLeave(b.checkOutAt);
      setExtend({ kind: "loading" });
      onChange(b);
    } catch (err) {
      setExtend(stateAfterPayError(err) === "failed" ? { kind: "declined", quote: order.quote } : { kind: "unsure" });
    } finally {
      if (live.current) setBusy(false);
    }
  }

  async function openCancel() {
    setCancel({ kind: "loading" });
    try {
      const preview = await calls.cancelPreview();
      setCancel(preview.canCancel ? { kind: "confirm", preview } : { kind: "error", message: "This booking can't be cancelled now." });
    } catch {
      setCancel({ kind: "error", message: "We couldn't check the refund just now. Please try again." });
    }
  }

  async function confirmCancel() {
    setBusy(true);
    try {
      onChange(await calls.cancel("Cancelled by the guest on the website"));
      setCancel({ kind: "closed" });
    } catch (err) {
      setCancel({
        kind: "error",
        message:
          err instanceof ApiError && err.status === 409
            ? "This booking can no longer be cancelled."
            : "We couldn't cancel just now. Please try again, or call us.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (!["confirmed", "checked_in"].includes(booking.status)) return null;
  const checkIn = new Date(booking.checkInAt);
  const canCancel = booking.status === "confirmed";

  let body: React.ReactNode;
  if (offline) {
    body = <p className="mt-1 text-ink">Connect to the internet to add time or cancel.</p>;
  } else if (extend.kind === "loading") {
    body = <p className="mt-1 text-muted">Checking the next hour…</p>;
  } else if (extend.kind === "full") {
    body = <p className="mt-1 text-ink">The next guest has the room after you, so you can&apos;t add time here. The front desk may help.</p>;
  } else if (extend.kind === "error") {
    body = <p className="mt-1 text-ink">We couldn&apos;t check the next hour just now. Please reload the page in a moment.</p>;
  } else if (extend.kind === "offer" || extend.kind === "declined") {
    const q = extend.quote;
    const price = q.totalPaise === 0 ? "free" : rupees(q.totalPaise);
    body = (
      <>
        {extend.kind === "declined" ? (
          <p role="alert" className="mt-1 font-semibold text-danger">
            That payment didn&apos;t go through, so no time was added. You can try again.
          </p>
        ) : (
          <p className="mt-1 text-ink">
            The room is free after you. The next hour is {price}
            {q.capApplied ? ", because you've reached the full-day price" : ""}.
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button type="button" onClick={addHour} aria-disabled={busy || undefined} className={ezButton({ variant: "secondary" })}>
            {q.totalPaise === 0 ? "Add 1 hour free" : `Add 1 hour for ${rupees(q.totalPaise)}`}
          </button>
          {canCancel && cancel.kind === "closed" && (
            <button type="button" onClick={openCancel} className={ezButton({ variant: "text" })}>
              Cancel booking
            </button>
          )}
        </div>
      </>
    );
  } else if (extend.kind === "approve") {
    const amount = rupees(extend.order.amountPaise ?? extend.order.quote.totalPaise);
    body = (
      <div className="mt-2" aria-live="polite">
        <p className="font-semibold text-ink">Approve {amount} in your UPI app or bank</p>
        <p className="mt-1 text-ink">You&apos;ll leave by {whenLabel(new Date(extend.order.quote.newCheckOutAt), istDate(checkIn))} once it&apos;s paid.</p>
        {extend.order.provider === "sandbox" && (
          <div className="mt-3 rounded-lg border-[1.5px] border-dashed border-control-edge bg-sunk p-4" data-testid="sandbox-extend">
            <p className="text-sm text-muted">This is the test system, so no money moves. Choose what the bank does.</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => testExtension(extend.order, true)}
                aria-disabled={busy || undefined}
                className={ezButton({ variant: "secondary" })}
              >
                Approve test payment
              </button>
              <button
                type="button"
                onClick={() => testExtension(extend.order, false)}
                aria-disabled={busy || undefined}
                className={ezButton({ variant: "text" })}
              >
                Decline it
              </button>
            </div>
          </div>
        )}
      </div>
    );
  } else {
    body = (
      <p className="mt-1 text-ink" role="alert">
        We couldn&apos;t hear back from your bank. Please don&apos;t pay again: reload this page in a minute to see your new time, or{" "}
        <a href={CONTACT.phoneHref} className="font-semibold underline underline-offset-4">
          call us
        </a>
        .
      </p>
    );
  }

  return (
    <section className="mt-8" aria-labelledby="more-time-title">
      <h2 id="more-time-title" className={cn(h2, "text-xl")}>
        Need more time?
      </h2>
      {addedLeave && (
        <p key={addedLeave} className="mt-1 font-semibold text-success motion-safe:animate-ez-in" role="status">
          Added. You now leave by {whenLabel(new Date(addedLeave), istDate(checkIn))}.
        </p>
      )}
      {body}
      {canCancel && !offline && cancel.kind === "closed" && extend.kind !== "offer" && extend.kind !== "declined" && (
        <button type="button" onClick={openCancel} className={cn(ezButton({ variant: "text" }), "mt-2")}>
          Cancel booking
        </button>
      )}

      {cancel.kind === "loading" && <p className="mt-4 text-muted">Checking your refund…</p>}
      {cancel.kind === "error" && (
        <p role="alert" className="mt-4 font-semibold text-danger">
          {cancel.message}
        </p>
      )}
      {cancel.kind === "confirm" && (
        <div className="mt-4 rounded-lg border-[1.5px] border-ink bg-paper p-4 motion-safe:animate-ez-in" role="group" aria-labelledby="cancel-title">
          <p id="cancel-title" className="font-semibold text-ink">
            Cancel this booking?
          </p>
          <p className="mt-1 text-ink" data-testid="cancel-refund">
            {refundSentence(cancel.preview, rupees)}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={confirmCancel} aria-disabled={busy || undefined} className={ezButton({ variant: "primary" })}>
              Cancel booking
            </button>
            <button type="button" onClick={() => setCancel({ kind: "closed" })} className={ezButton({ variant: "secondary" })}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
