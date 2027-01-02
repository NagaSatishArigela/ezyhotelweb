// Sample hotels for the old hotel page only (step 3 replaces it). The home and
// results pages list real approved hotels only (modules/hotels/search-results.ts).
import { hotelsData } from "@/data/hotelsData";
import type { FilterParams } from "@/types";
import { normalizeAmenity } from "@/lib/amenity-catalog";

export function filterHotels(params: FilterParams) {
  const q = params.q?.toLowerCase() ?? "";
  const city = params.city?.toLowerCase() ?? "";
  const minPrice = Number(params.minPrice ?? 0);
  const maxPrice = Number(params.maxPrice ?? 999999);
  const rating = Number(params.rating ?? 0);
  const amenities = params.amenities ? params.amenities.split(",").filter(Boolean) : [];

  const filtered = hotelsData.filter((hotel) => {
    if (params.propertyType && params.propertyType !== "hotel") return false;
    const matchesSearch = hotel.name.toLowerCase().includes(q) || hotel.area.toLowerCase().includes(q);
    const matchesCity = !city || hotel.city.toLowerCase() === city;
    const matchesPrice = hotel.price >= minPrice && hotel.price <= maxPrice;
    const matchesRating = hotel.rating >= rating;
    const hotelAmenities = hotel.amenities.map(normalizeAmenity);
    const matchesAmenities = amenities.every((a) => hotelAmenities.includes(normalizeAmenity(a)));
    return matchesSearch && matchesCity && matchesPrice && matchesRating && matchesAmenities;
  });

  switch (params.sort) {
    case "price_asc":  return [...filtered].sort((a, b) => a.price - b.price);
    case "price_desc": return [...filtered].sort((a, b) => b.price - a.price);
    case "rating_desc": return [...filtered].sort((a, b) => b.rating - a.rating);
    default: return filtered;
  }
}

export function getHotelById(id: number) {
  return hotelsData.find((h) => h.id === id) ?? null;
}
