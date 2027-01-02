import { PORTAL_URL } from "@/lib/portal";

/**
 * One place for the site-wide lists the header menu, the mobile menu, the
 * footer and search all share. Change a city or a contact here only.
 */

/** Cities shown in the Cities menu, in the order the design lists them. */
export const CITIES = [
  "Bangalore",
  "Chennai",
  "Delhi",
  "Gurgaon",
  "Hyderabad",
  "Mumbai",
  "Pune",
  "Visakhapatnam",
] as const;

export type City = (typeof CITIES)[number];

export function cityHref(city: string): string {
  return `/hotels?city=${encodeURIComponent(city)}`;
}

export const CONTACT = {
  phoneDisplay: "+91 94926 91010",
  phoneHref: "tel:+919492691010",
  whatsappHref: "https://wa.me/919492691010",
  email: "support@ezyhotels.com",
  emailHref: "mailto:support@ezyhotels.com",
} as const;

export const PARTNER_LINKS = {
  listProperty: `${PORTAL_URL}/list-property`,
  portalLogin: `${PORTAL_URL}/login`,
} as const;

/** Site routes the menus link to. */
export const ROUTES = {
  home: "/",
  hotels: "/hotels",
  myBookings: "/my-bookings",
  profile: "/profile",
  login: "/login",
  cancellation: "/cancellation-and-refunds",
  accessibility: "/accessibility",
  terms: "/terms",
  privacy: "/privacy",
  partnerTerms: "/partner-terms",
} as const;

/**
 * Which top-level menu item a path belongs to, for aria-current="page".
 * Hotel pages and search results count as Hotels.
 */
export function currentSection(pathname: string | null): "hotels" | "my-bookings" | null {
  if (!pathname) return null;
  if (pathname === ROUTES.hotels || pathname.startsWith(`${ROUTES.hotels}/`)) return "hotels";
  if (pathname === ROUTES.myBookings || pathname.startsWith(`${ROUTES.myBookings}/`)) return "my-bookings";
  // A booking's pass and payment belong under My bookings.
  if (pathname.startsWith("/pass/") || pathname.startsWith("/pay/")) return "my-bookings";
  return null;
}

/** Login link that brings the guest back to the page they were on. */
export function loginHref(pathname: string | null): string {
  if (!pathname || pathname === ROUTES.login || pathname === "/register" || pathname === "/") {
    return ROUTES.login;
  }
  return `${ROUTES.login}?redirect=${encodeURIComponent(pathname)}`;
}
