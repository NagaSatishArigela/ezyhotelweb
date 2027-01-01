import type { Metadata } from "next";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Accessibility",
  description: "How EzyHotels.com works to be usable by everyone.",
};

// Draft wording: the business still has to approve the final text.
export default function AccessibilityPage() {
  return (
    <main className="mx-auto w-full max-w-page px-8 pt-10 max-[640px]:px-5">
      <h1 className="text-[2.125rem] leading-tight font-extrabold tracking-[-0.025em] text-ink">Accessibility</h1>
      <div className="mt-6 max-w-[65ch] space-y-4 text-ink">
        <p>
          We want everyone to be able to find and book a room on EzyHotels.com. We aim to meet the Web Content
          Accessibility Guidelines (WCAG) 2.2 at level AA.
        </p>
        <p>
          The site works with a keyboard, with screen readers, with larger text and on screens from 320 pixels
          wide.
        </p>
        <p>
          If something doesn&apos;t work for you, call{" "}
          <a className="font-semibold underline" href={CONTACT.phoneHref}>{CONTACT.phoneDisplay}</a> or email{" "}
          <a className="font-semibold underline" href={CONTACT.emailHref}>{CONTACT.email}</a> and we&apos;ll help you
          book.
        </p>
      </div>
    </main>
  );
}
