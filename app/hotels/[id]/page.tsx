import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { publicPropertiesApi, guestReviewsApi, ApiError, type PublicPropertyDetail } from "@/lib/api";
import { parseSearch } from "@/lib/search";
import { HotelPage } from "./HotelPage";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// Free times and prices change by the minute, so this page is rendered for each request.
export const dynamic = "force-dynamic";

/** Only real hotels from the server have a page. A missing or unlisted hotel is a 404. */
async function loadHotel(id: string): Promise<PublicPropertyDetail> {
  if (!UUID_RE.test(id)) notFound();
  try {
    return await publicPropertiesApi.getById(id);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  if (!UUID_RE.test(id)) return { title: "Hotel not found" };
  try {
    const property = await publicPropertiesApi.getById(id);
    const place = [property.area, property.city].filter(Boolean).join(", ");
    return {
      title: `${property.name}${place ? `, ${place}` : ""}`,
      description: `Book ${property.name} by the hour or the full day. Prices include GST.`,
    };
  } catch {
    return { title: "Hotel not found" };
  }
}

export default async function HotelDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const now = new Date();
  const [property, search] = await Promise.all([loadHotel(id), searchParams.then((raw) => parseSearch(raw, now))]);
  // The rating is a nice-to-have: the page still works if it can't be read.
  const rating = await guestReviewsApi.summary(property.id).catch(() => null);
  return <HotelPage property={property} rating={rating} search={search} nowIso={now.toISOString()} />;
}
