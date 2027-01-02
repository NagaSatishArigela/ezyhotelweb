import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import type { HotelCardView } from "@/lib/hotel-card";
import { ezButton } from "@/components/ui/ez-button";
import { AvailabilityStrip } from "./AvailabilityStrip";

/**
 * One hotel (design-system HotelCard). The name's link covers the whole card;
 * the price always names its hours, and the couples policy shows on the card.
 * On phones the photo moves to the left.
 */
export function HotelCard({
  card,
  nextFreeHref,
  priority = false,
}: {
  card: HotelCardView;
  nextFreeHref?: string;
  priority?: boolean;
}) {
  return (
    <article className="relative grid grid-cols-1 gap-3 max-[640px]:grid-cols-[124px_minmax(0,1fr)] max-[640px]:gap-3.5 max-[340px]:grid-cols-[96px_minmax(0,1fr)]">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-line max-[640px]:aspect-auto max-[640px]:h-[124px] max-[340px]:h-24">
        {card.photoUrl && (
          <Image
            src={card.photoUrl}
            alt=""
            fill
            priority={priority}
            sizes="(max-width: 640px) 124px, (max-width: 1000px) 50vw, 400px"
            className="object-cover"
          />
        )}
        <span
          className={
            "absolute top-3 left-3 rounded-sm bg-paper px-[11px] py-[5px] text-[13px] font-semibold max-[640px]:hidden " +
            (card.couplesWelcome ? "text-success" : "text-on-tint")
          }
        >
          {card.couplesWelcome ? "Couples welcome" : "No unmarried couples"}
        </span>
      </div>

      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[1.0625rem] leading-tight font-bold text-ink">
            <Link
              href={card.href}
              className="text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:outline-3 focus-visible:after:outline-ink"
            >
              {card.name}
            </Link>
          </h3>
          {card.rating && (
            <span className="inline-flex flex-none items-center gap-1 text-sm text-ink">
              <Star aria-hidden="true" className="size-3.5 fill-brand text-brand" />
              <span>
                <span className="sr-only">Rated </span>
                {card.rating.average.toFixed(1)}
                <span className="text-muted">
                  {" "}
                  ({card.rating.count}
                  <span className="sr-only"> reviews</span>)
                </span>
              </span>
            </span>
          )}
        </div>
        {card.place && <p className="text-sm text-muted">{card.place}</p>}

        <AvailabilityStrip strip={card.strip} clash={!card.free && card.strip.pick != null} />
        <p className="text-sm text-ink">{card.status}</p>

        {card.priceText && (
          <p className="mt-1 text-ink">
            <strong className="text-xl font-extrabold tracking-[-0.02em]">{card.priceText.split(" ")[0]}</strong>{" "}
            <span className="text-sm text-muted">{card.priceText.split(" ").slice(1).join(" ")}</span>
          </p>
        )}

        {card.nextFree && nextFreeHref && (
          <Link
            href={nextFreeHref}
            className={ezButton({ variant: "secondary" }) + " relative z-10 mt-2"}
          >
            Arrive {card.nextFree.label}
          </Link>
        )}

        <p className={"mt-1 text-sm font-semibold " + (card.couplesWelcome ? "text-success" : "text-on-tint")}>
          {card.couplesWelcome ? "Couples welcome" : "Unmarried couples not accepted"}
          {card.localIdAccepted ? ", local IDs accepted" : ""}
        </p>
      </div>
    </article>
  );
}
