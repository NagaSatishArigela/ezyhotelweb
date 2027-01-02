import type { HotelCardView } from "@/lib/hotel-card";

/**
 * Read-only line of the next day on a hotel card: green is free, stripes are
 * booked, the orange block is the guest's time. Hidden from screen readers:
 * the card's sentence under it says the same, and is always shown.
 */
export function AvailabilityStrip({ strip, clash }: { strip: HotelCardView["strip"]; clash: boolean }) {
  return (
    <div aria-hidden="true" className="relative my-2.5 h-2 overflow-hidden rounded-[4px] bg-free forced-colors:border forced-colors:border-[CanvasText]">
      {strip.segments.map((s, i) => (
        <i
          key={i}
          className="absolute inset-y-0 bg-[repeating-linear-gradient(115deg,var(--color-control-edge)_0_3px,var(--color-sunk)_3px_6px)]"
          style={{ left: `${s.left}%`, width: `${s.width}%` }}
        />
      ))}
      {strip.pick && (
        <i
          className={
            clash
              ? "absolute inset-y-0 rounded-[4px] shadow-[inset_0_0_0_2px_var(--color-ink)]"
              : "absolute inset-y-0 rounded-[4px] bg-brand shadow-[0_0_0_1px_var(--color-ink)]"
          }
          style={{ left: `${strip.pick.left}%`, width: `${Math.max(strip.pick.width, 2)}%` }}
        />
      )}
    </div>
  );
}
