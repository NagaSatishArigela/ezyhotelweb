import type { Metadata } from "next";
import { OfflinePasses } from "./OfflinePasses";

export const metadata: Metadata = { title: "You're offline", robots: { index: false } };

/** Shown by the service worker for pages it hasn't kept, when there's no internet. */
export default function OfflinePage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-8 pt-10 pb-16 max-[640px]:px-5 max-[640px]:pt-6">
      <h1 className="text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]">
        You&apos;re offline
      </h1>
      <p className="mt-2 text-ink">This page needs the internet. Your saved booking passes still open.</p>
      <OfflinePasses />
    </main>
  );
}
