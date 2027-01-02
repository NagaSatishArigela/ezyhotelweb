import type { PublicPropertyType, OtherAccommodation, DormitoryDetails } from "./accommodation";
export type { PublicPropertyType } from "./accommodation";
/** The API's address with no trailing slash, so `${API_BASE_URL}/path` never doubles it. */
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() || "https://ezyhotelserver-production.up.railway.app"
).replace(/\/+$/, "");
const BASE_URL = API_BASE_URL;

// ── Request helper ──────────────────────────────────────────────────────────

async function request<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string
): Promise<T> {
  const callerHeaders = Object.fromEntries(new Headers(options.headers).entries());
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...callerHeaders,
  };

  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options, headers, signal: options.signal ?? AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // NestJS can return message as a string or string[] (validation errors)
    const raw = body?.error?.message ?? body?.message ?? body?.error;
    const message = typeof raw === 'string' ? raw : Array.isArray(raw)
      ? raw.filter((item: unknown) => typeof item === 'string').join(', ')
      : `Request failed: ${res.status}`;
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ── Response types (matching ezyhotelsserver contract) ─────────────────────

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number; // seconds — 900 for access token
}

export type GlobalRole = "USER" | "ADMIN" | "SUPER_ADMIN" | "SUPPORT";

export interface ServerUser {
  id: string;
  phone: string;
  /** Null for a guest who signed up with a mobile number only. */
  email: string | null;
  name?: string | null;
  globalRole: GlobalRole;
  isPhoneVerified: boolean;
  isEmailVerified: boolean;
  status: "active" | "suspended" | "deleted";
  refreshTokenExpiresAt: string;
  createdAt: string;
  updatedAt: string;
}

// POST /auth/send-otp
export interface SendOtpResponse {
  message: string;
  expiresIn: number;
  resendAfter: number;
  otp?: string;
}

// POST /auth/verify-otp — two possible shapes
export type VerifyOtpResponse =
  | {
      needsRegistration: true;
      message: string;
      verificationToken: string;
      verificationType: "OTP";
    }
  | {
      needsRegistration: false;
      user: ServerUser;
      tokens: AuthTokens;
    };

// POST /auth/register
export interface RegisterResponse {
  user: ServerUser;
  tokens: AuthTokens;
}

// POST /auth/login
export interface LoginResponse {
  user: ServerUser;
  tokens: AuthTokens;
}

// GET /auth/me — returns a subset of ServerUser (no token/session fields)
export interface MeResponse {
  id: string;
  phone: string;
  email: string | null;
  globalRole: GlobalRole;
}

// ── Auth API ───────────────────────────────────────────────────────────────

export const authApi = {
  sendOtp(phone: string): Promise<SendOtpResponse> {
    return request("/auth/send-otp", {
      method: "POST",
      body: JSON.stringify({ phone }),
    });
  },

  verifyOtp(phone: string, otp: string): Promise<VerifyOtpResponse> {
    return request("/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ phone, otp }),
    });
  },

  register(
    verificationToken: string,
    email: string,
    password: string
  ): Promise<RegisterResponse> {
    return request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ verificationToken, email, password }),
    });
  },

  /**
   * Signs up a new guest with the token from verifyOtp (needsRegistration) and,
   * if they gave one, the name on their photo ID. No email or password.
   */
  registerGuest(verificationToken: string, name?: string): Promise<RegisterResponse> {
    const trimmed = name?.trim();
    return request("/auth/register-guest", {
      method: "POST",
      body: JSON.stringify(trimmed ? { verificationToken, name: trimmed } : { verificationToken }),
    });
  },

  login(email: string, password: string): Promise<LoginResponse> {
    return request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  /** Staging only: the server answers 404 elsewhere, so this resolves false. */
  async demoAvailable(): Promise<boolean> {
    try {
      const roles = await request<unknown[]>("/demo/roles", { method: "GET" });
      return Array.isArray(roles);
    } catch {
      return false;
    }
  },

  /** Staging only: signs in as the seeded demo guest. */
  demoGuestLogin(): Promise<LoginResponse> {
    return request("/demo/login", {
      method: "POST",
      body: JSON.stringify({ role: "guest" }),
    });
  },

  me(accessToken: string): Promise<MeResponse> {
    return request("/auth/me", { method: "GET" }, accessToken);
  },

  // Response is flat AuthTokens (not wrapped in { tokens: ... })
  refreshToken(refreshToken: string): Promise<AuthTokens> {
    return request("/auth/refresh-token", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
  },

  logout(refreshToken: string, accessToken: string): Promise<{ message: string }> {
    return request(
      "/auth/logout",
      { method: "POST", body: JSON.stringify({ refreshToken }) },
      accessToken
    );
  },
};

// ── Public Properties (guest discovery) API ────────────────────────────────

export type PublicPropertyCategory = "budget" | "mid" | "premium";

export type PublicBookingPolicy = "hourly" | "fullday" | "both";

export type RoomTypeCategory = "ac" | "nonac" | "dorm" | "suite";

export interface PublicPropertySummary {
  id: string;
  name: string;
  city: string | null;
  area: string | null;
  description: string | null;
  propertyType: PublicPropertyType | null;
  category: PublicPropertyCategory | null;
  bookingPolicy: PublicBookingPolicy | null;
  amenities: string[];
  minBookingHours: number | null;
  primaryImageUrl: string | null;
  startingHourlyRatePaise: number | null;
  startingFulldayRatePaise: number | null;
  /** Hotel minimum stay in hours (server default 3). */
  minStayHours?: number;
  /** "From" price before GST; cards show the server's card price with GST instead. */
  fromPricePaise?: number | null;
  fromHours?: number | null;
  nightDesk?: boolean;
  couplesWelcome?: boolean;
  localIdAccepted?: boolean;
}

export interface PublicRoomType {
  dormitory?: DormitoryDetails | null;
  id: string;
  type: RoomTypeCategory;
  count: number;
  hourlyRatePaise: number | null;
  fulldayRatePaise: number | null;
  maxOccupancy: number | null;
}

export interface PublicPhoto {
  url: string;
  category: string;
  isPrimary: boolean;
}

export interface PublicPropertyDetail extends PublicPropertySummary {
  otherAccommodation?: OtherAccommodation | null;
  propertyDetails?: Record<string, unknown> | null;
  addressLine1: string | null;
  addressLine2: string | null;
  state: string | null;
  pincode: string | null;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  defaultCheckinTime: string | null;
  defaultCheckoutTime: string | null;
  roomTypes: PublicRoomType[];
  photos: PublicPhoto[];
}

// GET /properties/public
export interface PublicPropertyListResult {
  items: PublicPropertySummary[];
  total: number;
  page: number;
  limit: number;
}

export type PublicPropertySort = "relevance" | "price_asc" | "price_desc" | "newest";

export interface PublicPropertyListParams {
  propertyType?: PublicPropertyType;
  page?: number;
  limit?: number;
  q?: string;
  city?: string;
  minPrice?: number; // paise
  maxPrice?: number; // paise
  amenities?: string;
  sort?: PublicPropertySort;
  /** Only hotels with a room free from checkInAt for durationHours. */
  checkInAt?: string;
  durationHours?: number;
  bookingType?: "hourly" | "fullday";
}

export const publicPropertiesApi = {
  list(params: PublicPropertyListParams = {}): Promise<PublicPropertyListResult> {
    const query = new URLSearchParams();
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    if (params.q) query.set("q", params.q);
    if (params.city) query.set("city", params.city);
    if (params.minPrice != null) query.set("minPrice", String(params.minPrice));
    if (params.maxPrice != null) query.set("maxPrice", String(params.maxPrice));
    if (params.propertyType) query.set("propertyType", params.propertyType);
    if (params.amenities) query.set("amenities", params.amenities);
    if (params.sort) query.set("sort", params.sort);
    if (params.checkInAt && params.durationHours) {
      query.set("checkInAt", params.checkInAt);
      query.set("durationHours", String(params.durationHours));
      if (params.bookingType) query.set("bookingType", params.bookingType);
    }
    const qs = query.toString();
    return request(`/properties/public${qs ? `?${qs}` : ""}`, { method: "GET" });
  },

  getById(propertyId: string): Promise<PublicPropertyDetail> {
    return request(`/properties/public/${propertyId}`, { method: "GET" });
  },

  /** Card data for up to 24 hotels: policies, rating, price with GST and free times. */
  cards(propertyIds: string[], checkInAt: string, hours: number): Promise<PublicCardsResult> {
    return request(`/public/properties/cards`, {
      method: "POST",
      body: JSON.stringify({ propertyIds, checkInAt, hours }),
    });
  },
};

export interface PublicCardStay {
  roomTypeId: string | null;
  free: boolean;
  /** Price for the stay with GST, from the server's quote. */
  totalPaise: number | null;
  problem: string | null;
  nextFreeAt: string | null;
}

export interface PublicCard {
  propertyId: string;
  couplesWelcome: boolean;
  localIdAccepted: boolean;
  minStayHours: number;
  rating: { average: number | null; count: number };
  stay: PublicCardStay;
  strip: { from: string; to: string; full: { start: string; end: string }[] };
}

export interface PublicCardsResult {
  checkInAt: string;
  hours: number;
  cards: PublicCard[];
}

// ── Bookings API ─────────────────────────────────────────────────────────────

export type BookingType = "hourly" | "fullday";

export type BookingStatus =
  | "pending_payment"
  | "confirmed"
  | "checked_in"
  | "completed"
  | "cancelled"
  | "no_show"
  | "voided";

export type PaymentStatus = "pending" | "paid" | "refunded" | "failed";

export interface Booking {
  id: string;
  bookingRef: string;
  propertyId: string;
  roomTypeId: string;
  ownerId?: string;
  /** Null for a website guest with no account, and for walk-ins. */
  guestId: string | null;
  bookingType: BookingType;
  checkInAt: string;
  checkOutAt: string;
  durationHours: number;
  guestCount: number;
  baseAmountPaise: number;
  gstAmountPaise: number;
  /** Who charges and pays the GST: the hotel, or EzyHotels for the hotel (section 9(5)). */
  gstPaidBy?: "hotel" | "ezyhotels" | null;
  platformFeePaise: number;
  totalAmountPaise: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentRef: string | null;
  qrCode: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  refundAmountPaise: number | null;
  noShowAt: string | null;
  createdAt: string;
  updatedAt: string;
  guestName?: string | null;
  guestPhone?: string | null;
  blockedUntil?: string;
  /** Guest routes only: when an unpaid booking stops holding the room. */
  holdUntil?: string | null;
}

// POST /bookings
export interface CreateBookingDto {
  propertyId: string;
  roomTypeId: string;
  bookingType: BookingType;
  checkInAt: string;
  durationHours?: number;
  guestCount: number;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  specialRequests?: string;
}

// POST /bookings/:id/payment/order
export interface PaymentOrder {
  bookingId: string;
  bookingRef: string;
  provider: string;
  orderId: string;
  amountPaise: number;
  keyId: string;
}

// POST /bookings/:id/payment/simulate (sandbox only)
export interface SandboxCheckoutResult {
  paymentId: string;
  signature: string;
}

// POST /bookings/:id/payment/verify
export interface VerifyPaymentDto {
  orderId: string;
  paymentId: string;
  signature: string;
}

// POST /bookings/:id/cancel
export interface CancelBookingDto {
  reason?: string;
}

// GET /bookings/:id/cancel-preview: the refund by the server's own rule.
export interface CancelPreview {
  canCancel: boolean;
  refundAmountPaise: number;
  totalAmountPaise: number;
}

// POST /bookings/:id/extend/quote
export interface ExtensionQuote {
  hoursAdded: number;
  newTotalHours: number;
  amountPaise: number;
  gstRatePct: number;
  gstPaise: number;
  totalPaise: number;
  capApplied: boolean;
  currentCheckOutAt: string;
  newCheckOutAt: string;
  /** False when the next guest needs the room. */
  available: boolean;
}

// POST /bookings/:id/extend/order: free extensions are applied at once.
export interface ExtensionOrder {
  requiresPayment: boolean;
  applied: boolean;
  provider?: string;
  orderId?: string;
  amountPaise?: number;
  quote: ExtensionQuote;
  booking?: Booking;
}

// GET /properties/:propertyId/availability
export interface AvailabilityResult {
  roomTypeId: string;
  date: string;
  totalRooms: number;
  bookedIntervals: { checkInAt: string; checkOutAt: string }[];
}

// GET /me/bookings
export interface MyBookingsResult {
  items: Booking[];
  total: number;
  page: number;
  limit: number;
}

export const bookingsApi = {
  getAvailability(propertyId: string, roomTypeId: string, date: string): Promise<AvailabilityResult> {
    const query = new URLSearchParams({ roomTypeId, date });
    return request(`/properties/${propertyId}/availability?${query.toString()}`, { method: "GET" });
  },

  create(accessToken: string, dto: CreateBookingDto): Promise<Booking> {
    return request("/bookings", { method: "POST", body: JSON.stringify(dto) }, accessToken);
  },

  get(accessToken: string, bookingId: string): Promise<Booking> {
    return request(`/bookings/${bookingId}`, { method: "GET" }, accessToken);
  },

  // Layer C payment flow: order → (sandbox) checkout → verify.
  createPaymentOrder(accessToken: string, bookingId: string): Promise<PaymentOrder> {
    return request(`/bookings/${bookingId}/payment/order`, { method: "POST" }, accessToken);
  },

  simulatePayment(accessToken: string, bookingId: string, orderId: string): Promise<SandboxCheckoutResult> {
    return request(
      `/bookings/${bookingId}/payment/simulate`,
      { method: "POST", body: JSON.stringify({ orderId }) },
      accessToken
    );
  },

  verifyPayment(accessToken: string, bookingId: string, dto: VerifyPaymentDto): Promise<Booking> {
    return request(
      `/bookings/${bookingId}/payment/verify`,
      { method: "POST", body: JSON.stringify(dto) },
      accessToken
    );
  },

  // No checkIn / checkOut here: guests never check themselves in or out.
  // The hotel desk scans the booking QR (see lib/checkin.ts deskPass).

  cancel(accessToken: string, bookingId: string, dto: CancelBookingDto = {}): Promise<Booking> {
    return request(`/bookings/${bookingId}/cancel`, { method: "POST", body: JSON.stringify(dto) }, accessToken);
  },

  cancelPreview(accessToken: string, bookingId: string): Promise<CancelPreview> {
    return request(`/bookings/${bookingId}/cancel-preview`, { method: "GET" }, accessToken);
  },

  extendQuote(accessToken: string, bookingId: string, hours: number): Promise<ExtensionQuote> {
    return request(`/bookings/${bookingId}/extend/quote`, { method: "POST", body: JSON.stringify({ hours }) }, accessToken);
  },

  extendOrder(accessToken: string, bookingId: string, hours: number): Promise<ExtensionOrder> {
    return request(`/bookings/${bookingId}/extend/order`, { method: "POST", body: JSON.stringify({ hours }) }, accessToken);
  },

  extendSimulate(accessToken: string, bookingId: string, orderId: string): Promise<SandboxCheckoutResult> {
    return request(`/bookings/${bookingId}/extend/simulate`, { method: "POST", body: JSON.stringify({ orderId }) }, accessToken);
  },

  extendVerify(accessToken: string, bookingId: string, dto: VerifyPaymentDto): Promise<Booking> {
    return request(`/bookings/${bookingId}/extend/verify`, { method: "POST", body: JSON.stringify(dto) }, accessToken);
  },

  myBookings(
    accessToken: string,
    params: { status?: BookingStatus; page?: number; limit?: number } = {}
  ): Promise<MyBookingsResult> {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    return request(`/me/bookings${qs ? `?${qs}` : ""}`, { method: "GET" }, accessToken);
  },
};

// ── My profile (GET /me/account …) ─────────────────────────────────────────

export interface AccountView {
  id: string;
  name: string | null;
  email: string | null;
  phone: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  globalRole: GlobalRole;
  createdAt: string;
}

export const accountApi = {
  get(accessToken: string): Promise<AccountView> {
    return request("/me/account", { method: "GET" }, accessToken);
  },

  updateName(accessToken: string, name: string): Promise<AccountView> {
    return request("/me/account", { method: "PATCH", body: JSON.stringify({ name }) }, accessToken);
  },

  /** Accounts made with a code have no password, so none is asked for. */
  changeEmail(accessToken: string, email: string, currentPassword?: string): Promise<AccountView> {
    return request(
      "/me/account/email",
      { method: "POST", body: JSON.stringify(currentPassword ? { email, currentPassword } : { email }) },
      accessToken,
    );
  },

  sendPhoneCode(accessToken: string, phone: string): Promise<SendOtpResponse> {
    return request("/me/account/phone/send-otp", { method: "POST", body: JSON.stringify({ phone }) }, accessToken);
  },

  verifyPhone(accessToken: string, phone: string, otp: string): Promise<AccountView> {
    return request("/me/account/phone/verify", { method: "POST", body: JSON.stringify({ phone, otp }) }, accessToken);
  },
};

// ── Guest checkout with no account (POST /guest/bookings …) ────────────────

/** POST /guest/bookings: the lead guest's name and mobile are required. */
export interface CreateGuestBookingDto extends Omit<CreateBookingDto, "bookingType" | "guestName" | "guestPhone"> {
  guestName: string;
  guestPhone: string;
}

export interface GuestBookingCreated {
  /** The private token for this one booking. Shown once. */
  accessToken: string;
  booking: Booking;
}

/** The private booking token goes in this header, never in a URL. */
const BOOKING_TOKEN_HEADER = "X-Booking-Token";

export const guestBookingsApi = {
  /** The same idempotency key for a retried or double-tapped Pay gets the same booking back. */
  create(dto: CreateGuestBookingDto, idempotencyKey: string): Promise<GuestBookingCreated> {
    return request("/guest/bookings", {
      method: "POST",
      body: JSON.stringify(dto),
      headers: { "Idempotency-Key": idempotencyKey },
    });
  },

  get(bookingId: string, token: string, signal?: AbortSignal): Promise<Booking> {
    return request(`/guest/bookings/${bookingId}`, { method: "GET", headers: { [BOOKING_TOKEN_HEADER]: token }, signal });
  },

  createPaymentOrder(bookingId: string, token: string): Promise<PaymentOrder> {
    return request(`/guest/bookings/${bookingId}/payment/order`, { method: "POST", headers: { [BOOKING_TOKEN_HEADER]: token } });
  },

  simulatePayment(bookingId: string, token: string, orderId: string): Promise<SandboxCheckoutResult> {
    return request(`/guest/bookings/${bookingId}/payment/simulate`, {
      method: "POST",
      body: JSON.stringify({ orderId }),
      headers: { [BOOKING_TOKEN_HEADER]: token },
    });
  },

  verifyPayment(bookingId: string, token: string, dto: VerifyPaymentDto): Promise<Booking> {
    return request(`/guest/bookings/${bookingId}/payment/verify`, {
      method: "POST",
      body: JSON.stringify(dto),
      headers: { [BOOKING_TOKEN_HEADER]: token },
    });
  },

  cancelPreview(bookingId: string, token: string): Promise<CancelPreview> {
    return request(`/guest/bookings/${bookingId}/cancel-preview`, { method: "GET", headers: { [BOOKING_TOKEN_HEADER]: token } });
  },

  cancel(bookingId: string, token: string, dto: CancelBookingDto = {}): Promise<Booking> {
    return request(`/guest/bookings/${bookingId}/cancel`, {
      method: "POST",
      body: JSON.stringify(dto),
      headers: { [BOOKING_TOKEN_HEADER]: token },
    });
  },

  extendQuote(bookingId: string, token: string, hours: number): Promise<ExtensionQuote> {
    return request(`/guest/bookings/${bookingId}/extend/quote`, {
      method: "POST",
      body: JSON.stringify({ hours }),
      headers: { [BOOKING_TOKEN_HEADER]: token },
    });
  },

  extendOrder(bookingId: string, token: string, hours: number): Promise<ExtensionOrder> {
    return request(`/guest/bookings/${bookingId}/extend/order`, {
      method: "POST",
      body: JSON.stringify({ hours }),
      headers: { [BOOKING_TOKEN_HEADER]: token },
    });
  },

  extendSimulate(bookingId: string, token: string, orderId: string): Promise<SandboxCheckoutResult> {
    return request(`/guest/bookings/${bookingId}/extend/simulate`, {
      method: "POST",
      body: JSON.stringify({ orderId }),
      headers: { [BOOKING_TOKEN_HEADER]: token },
    });
  },

  extendVerify(bookingId: string, token: string, dto: VerifyPaymentDto): Promise<Booking> {
    return request(`/guest/bookings/${bookingId}/extend/verify`, {
      method: "POST",
      body: JSON.stringify(dto),
      headers: { [BOOKING_TOKEN_HEADER]: token },
    });
  },
};

// ── Public stay quote and start times (server M11) ─────────────────────────

/** POST /public/properties/:propertyId/quote: price for N hours, capped at the day price, with GST. */
export interface StayQuote {
  hours: number;
  fullDays: number;
  extraHours: number;
  basePaise: number;
  capApplied: boolean;
  label: "hourly" | "fullday";
  gstRatePct: number;
  gstPaise: number;
  totalPaise: number;
  capFromHours: number | null;
  minHours?: number;
  maxHours?: number;
  /** Festival price set by the hotel for the check-in date, if any. */
  festival?: { name: string } | null;
  /** The same stay at the normal price, when a festival price applies. */
  normalTotalPaise?: number | null;
}

/** GET /public/properties/:propertyId/availability: 30-minute IST start times. */
export interface StartTimesResult {
  date: string;
  roomTypeId: string;
  minHours: number;
  maxHours: number;
  festival?: { name: string } | null;
  slots: { startAt: string; label: string; maxHours: number; fromPricePaise: number }[];
}

export const stayApi = {
  /** Festival prices go by the check-in date, so pass it when known. */
  quote(propertyId: string, roomTypeId: string, hours: number, signal?: AbortSignal, checkInAt?: string): Promise<StayQuote> {
    const body = checkInAt ? { roomTypeId, hours, checkInAt } : { roomTypeId, hours };
    return request(`/public/properties/${propertyId}/quote`, { method: "POST", body: JSON.stringify(body), signal });
  },

  startTimes(propertyId: string, roomTypeId: string, date: string, signal?: AbortSignal): Promise<StartTimesResult> {
    const query = new URLSearchParams({ roomTypeId, date });
    return request(`/public/properties/${propertyId}/availability?${query.toString()}`, { method: "GET", signal });
  },
};

// ── Guest Reviews API ────────────────────────────────────────────────────────

export interface GuestReview {
  id: string;
  bookingId: string;
  propertyId: string;
  guestId: string;
  rating: number;
  reviewText: string | null;
  status: "published" | "flagged" | "removed";
  createdAt: string;
  guest?: { name: string | null };
}

export interface ReviewListResult {
  items: GuestReview[];
  total: number;
  page: number;
  limit: number;
}

export interface PropertyRatingSummary {
  propertyId: string;
  averageRating: number | null;
  totalReviews: number;
  distribution: Record<string, number>;
}

export interface SubmitReviewDto {
  bookingId: string;
  rating: number;
  reviewText?: string;
}

export const guestReviewsApi = {
  listForProperty(propertyId: string, page = 1, limit = 10): Promise<ReviewListResult> {
    const query = new URLSearchParams({ page: String(page), limit: String(limit) });
    return request(`/properties/${propertyId}/reviews?${query}`, { method: "GET" });
  },

  summary(propertyId: string): Promise<PropertyRatingSummary> {
    return request(`/properties/${propertyId}/reviews/summary`, { method: "GET" });
  },

  submit(accessToken: string, dto: SubmitReviewDto): Promise<GuestReview> {
    return request("/reviews", { method: "POST", body: JSON.stringify(dto) }, accessToken);
  },

  pending(accessToken: string): Promise<{ bookings: { bookingId: string; propertyId: string; propertyName: string; checkOutAt: string }[] }> {
    return request("/reviews/pending", { method: "GET" }, accessToken);
  },
};

// ── Guest Disputes API ───────────────────────────────────────────────────────

export interface FileDisputeDto {
  category: "room_quality" | "cleanliness" | "amenities" | "staff" | "safety" | "charges" | "other";
  description: string;
  requestedResolution: "full_refund" | "partial_refund" | "replacement" | "apology" | "other";
  evidence?: string[];
}

export const guestDisputesApi = {
  file(accessToken: string, bookingId: string, dto: FileDisputeDto): Promise<{ id: string; disputeRef: string }> {
    return request(`/bookings/${bookingId}/disputes`, { method: "POST", body: JSON.stringify(dto) }, accessToken);
  },
};
