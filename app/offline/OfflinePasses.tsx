"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { savedPasses } from "@/lib/saved-passes";
import { istDate } from "@/lib/search";
import { whenLabel } from "@/lib/stay-picker";
import { ezButton } from "@/components/ui/ez-button";

const noop = () => () => {};

export function OfflinePasses() {
  const raw = useSyncExternalStore(noop, () => window.localStorage.getItem("ezy_saved_passes") ?? "", () => "");
  // Read through the helper so expired passes are left out; `raw` re-renders on change.
  const passes = raw ? savedPasses() : [];
  if (passes.length === 0) return <p className="mt-4 text-muted">No passes are saved on this device.</p>;
  return (
    <ul className="mt-6 space-y-3">
      {passes.map((p) => (
        <li key={p.booking.id} className="rounded-lg border border-line bg-paper p-4">
          <p className="font-semibold text-ink">{p.hotel?.name ?? "Your booking"}</p>
          <p className="text-muted">
            {whenLabel(new Date(p.booking.checkInAt))} to {whenLabel(new Date(p.booking.checkOutAt), istDate(new Date(p.booking.checkInAt)))} ·{" "}
            {p.booking.bookingRef}
          </p>
          <Link href={`/pass/${p.booking.id}`} className={`${ezButton({ variant: "secondary" })} mt-3`}>
            Open pass
          </Link>
        </li>
      ))}
    </ul>
  );
}
