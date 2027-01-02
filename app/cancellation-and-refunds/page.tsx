import type { Metadata } from "next";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Cancellation and refunds",
  description: "When you can cancel an EzyHotels.com booking and what you get back.",
};

// Draft wording. The rules follow the server's refund calculation
// (ezyhotelserver calculateBookingRefund); the business still has to approve
// the final text before launch.
export default function CancellationPage() {
  return (
    <main className="mx-auto w-full max-w-page px-8 pt-10 max-[640px]:px-5">
      <h1 className="text-[2.125rem] leading-tight font-extrabold tracking-[-0.025em] text-ink">Cancellation and refunds</h1>
      <div className="mt-6 max-w-[65ch] space-y-6 text-ink">
        <section>
          <h2 className="text-[1.4375rem] font-extrabold tracking-[-0.025em]">Stays under 24 hours</h2>
          <p className="mt-2">
            Cancel at least 2 hours before your arrival time and you get a full refund. After that, the booking
            can&apos;t be refunded.
          </p>
        </section>
        <section>
          <h2 className="text-[1.4375rem] font-extrabold tracking-[-0.025em]">Stays of 24 hours or more</h2>
          <p className="mt-2">
            Cancel at least 24 hours before your arrival time and you get a full refund. After that, you get half
            of what you paid back.
          </p>
        </section>
        <section>
          <h2 className="text-[1.4375rem] font-extrabold tracking-[-0.025em]">How refunds are paid</h2>
          <p className="mt-2">
            Refunds go back to the way you paid.
          </p>
        </section>
        <p className="text-muted">
          Questions? Call <a className="font-semibold text-ink underline" href={CONTACT.phoneHref}>{CONTACT.phoneDisplay}</a> or
          email <a className="font-semibold text-ink underline" href={CONTACT.emailHref}>{CONTACT.email}</a>.
        </p>
      </div>
    </main>
  );
}
