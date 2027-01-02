import Link from "next/link";
import type { PropertyRatingSummary, PublicPropertyDetail } from "@/lib/api";
import { amenityLabel } from "@/lib/amenity-catalog";
import { detailGroups } from "@/lib/property-details";
import { searchQuery, type Search } from "@/lib/search";
import { StayPicker } from "@/components/client/StayPicker";
import HotelLocationMap from "@/components/client/HotelLocationMap";
import { HotelPhotos } from "@/components/server/hotels/HotelPhotos";

/** The server shows a rating only once a hotel has this many published reviews. */
const MIN_REVIEWS_FOR_RATING = 5;

const h2 = "text-[1.4375rem] font-extrabold tracking-[-0.025em] text-ink";

function detailValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export function HotelPage({
  property,
  rating,
  search,
  nowIso,
}: {
  property: PublicPropertyDetail;
  rating: PropertyRatingSummary | null;
  search: Search;
  nowIso: string;
}) {
  const images = property.photos.length
    ? [...property.photos].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((p) => p.url)
    : property.primaryImageUrl
      ? [property.primaryImageUrl]
      : [];
  const address = [property.addressLine1, property.area, property.city].filter(Boolean).join(", ");
  const couples = property.couplesWelcome !== false;
  const localId = property.localIdAccepted === true;
  const shownRating =
    rating && rating.averageRating != null && rating.totalReviews >= MIN_REVIEWS_FOR_RATING ? rating : null;
  const details = detailGroups(property.propertyType ?? "")
    .flatMap((g) => g.fields)
    .filter((f) => property.propertyDetails?.[f.id] !== undefined && property.propertyDetails?.[f.id] !== "");

  const intro = (
    <div>
      <h1 className="text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]">
        {property.name}
      </h1>
      {address && <p className="mt-1 text-muted">{address}</p>}
      {property.landmark && <p className="text-muted">Near {property.landmark}</p>}
      {shownRating && (
        <p className="mt-2 font-semibold text-ink">
          Rated {shownRating.averageRating!.toFixed(1)} by {shownRating.totalReviews} guests
        </p>
      )}
      {property.description && <p className="mt-2 max-w-prose text-ink">{property.description}</p>}
      <p className="mt-1 text-ink">{couples ? "Couples are welcome." : "This hotel doesn't accept unmarried couples."}</p>
    </div>
  );

  const after = (
    <>
      <section className="mt-10" aria-labelledby="before-title">
        <h2 id="before-title" className={h2}>
          Before you book
        </h2>
        <ul className="mt-3 space-y-2.5 text-ink">
          <li>
            <b>Bring photo ID.</b> Every guest needs one.{" "}
            {localId ? "Local IDs are accepted." : "This hotel may not accept an ID with a local address."}
          </li>
          <li>
            <b>{couples ? "Couples are welcome." : "Unmarried couples aren't accepted here."}</b>
          </li>
          <li>
            <b>Paying:</b> online by UPI or card when you book.
          </li>
          <li>
            <b>Cancelling:</b> for stays under a day, cancel at least 2 hours before you arrive for a full refund. For a day or
            more, cancel at least 24 hours before for a full refund, or later for half back.{" "}
            <Link href="/cancellation-and-refunds" className="font-semibold underline underline-offset-4">
              Cancellation and refunds
            </Link>
          </li>
          {property.amenities.length > 0 && (
            <li>
              <b>At the hotel:</b> {property.amenities.map(amenityLabel).join(", ")}.
            </li>
          )}
        </ul>
      </section>

      {details.length > 0 && (
        <section className="mt-10" aria-labelledby="about-title">
          <h2 id="about-title" className={h2}>
            About the hotel
          </h2>
          <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {details.map((f) => (
              <div key={f.id}>
                <dt className="text-sm text-muted">{f.label}</dt>
                <dd className="font-semibold text-ink">{detailValue(property.propertyDetails?.[f.id])}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {property.latitude != null && property.longitude != null && (
        <section className="mt-10" aria-labelledby="where-title">
          <h2 id="where-title" className={h2}>
            Where it is
          </h2>
          <div className="relative z-0 mt-3 h-80 overflow-hidden rounded-lg border border-line">
            <HotelLocationMap hotelName={property.name} lat={property.latitude} lng={property.longitude} />
          </div>
        </section>
      )}
    </>
  );

  return (
    <main className="mx-auto w-full max-w-page px-8 pt-6 pb-16 max-[640px]:px-5">
      <Link
        href={`/hotels?${searchQuery(search)}`}
        className="inline-flex min-h-target-min items-center font-semibold text-ink underline underline-offset-4"
      >
        Back to hotels
      </Link>
      <div className="mt-2 mb-6">
        <HotelPhotos images={images} name={property.name} />
      </div>
      <StayPicker
        key={property.id}
        propertyId={property.id}
        hotelName={property.name}
        roomTypes={property.roomTypes}
        bookingPolicy={property.bookingPolicy}
        couplesWelcome={couples}
        initial={search}
        nowIso={nowIso}
        intro={intro}
        after={after}
      />
    </main>
  );
}
