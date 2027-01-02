import {
  bookingsApi,
  guestBookingsApi,
  type Booking,
  type CancelPreview,
  type ExtensionOrder,
  type ExtensionQuote,
  type PaymentOrder,
  type SandboxCheckoutResult,
  type VerifyPaymentDto,
} from "@/lib/api";

/**
 * Who is opening a booking: a signed-in guest (their session) or a guest with
 * no account (the booking's private token). Pages use these calls and don't
 * care which.
 */
export type BookingAccess = { kind: "account"; accessToken: string } | { kind: "guest"; token: string };

export interface BookingCalls {
  get(signal?: AbortSignal): Promise<Booking>;
  createPaymentOrder(): Promise<PaymentOrder>;
  simulatePayment(orderId: string): Promise<SandboxCheckoutResult>;
  verifyPayment(dto: VerifyPaymentDto): Promise<Booking>;
  cancelPreview(): Promise<CancelPreview>;
  cancel(reason?: string): Promise<Booking>;
  extendQuote(hours: number): Promise<ExtensionQuote>;
  extendOrder(hours: number): Promise<ExtensionOrder>;
  extendSimulate(orderId: string): Promise<SandboxCheckoutResult>;
  extendVerify(dto: VerifyPaymentDto): Promise<Booking>;
}

export function bookingCalls(bookingId: string, access: BookingAccess): BookingCalls {
  if (access.kind === "guest") {
    const t = access.token;
    return {
      get: (signal) => guestBookingsApi.get(bookingId, t, signal),
      createPaymentOrder: () => guestBookingsApi.createPaymentOrder(bookingId, t),
      simulatePayment: (orderId) => guestBookingsApi.simulatePayment(bookingId, t, orderId),
      verifyPayment: (dto) => guestBookingsApi.verifyPayment(bookingId, t, dto),
      cancelPreview: () => guestBookingsApi.cancelPreview(bookingId, t),
      cancel: (reason) => guestBookingsApi.cancel(bookingId, t, reason ? { reason } : {}),
      extendQuote: (hours) => guestBookingsApi.extendQuote(bookingId, t, hours),
      extendOrder: (hours) => guestBookingsApi.extendOrder(bookingId, t, hours),
      extendSimulate: (orderId) => guestBookingsApi.extendSimulate(bookingId, t, orderId),
      extendVerify: (dto) => guestBookingsApi.extendVerify(bookingId, t, dto),
    };
  }
  const a = access.accessToken;
  return {
    get: () => bookingsApi.get(a, bookingId),
    createPaymentOrder: () => bookingsApi.createPaymentOrder(a, bookingId),
    simulatePayment: (orderId) => bookingsApi.simulatePayment(a, bookingId, orderId),
    verifyPayment: (dto) => bookingsApi.verifyPayment(a, bookingId, dto),
    cancelPreview: () => bookingsApi.cancelPreview(a, bookingId),
    cancel: (reason) => bookingsApi.cancel(a, bookingId, reason ? { reason } : {}),
    extendQuote: (hours) => bookingsApi.extendQuote(a, bookingId, hours),
    extendOrder: (hours) => bookingsApi.extendOrder(a, bookingId, hours),
    extendSimulate: (orderId) => bookingsApi.extendSimulate(a, bookingId, orderId),
    extendVerify: (dto) => bookingsApi.extendVerify(a, bookingId, dto),
  };
}
