"use client";

import { useEffect, useState } from "react";
import { stayApi, type StayQuote } from "@/lib/api";
import { checkinSlots, slotsFromServer } from "@/lib/checkin";
import { estimateQuote, quoteTimeForDate } from "@/lib/stay-price";

interface Room {
  id: string;
  hourlyRatePaise: number | null;
  fulldayRatePaise: number | null;
}

/**
 * Start times and price for one stay. Both come from the server when it can
 * answer (it knows the hotel's check-in hours, the rooms already booked and
 * the GST rules and the hotel's festival prices for that date); otherwise the guest sees half-hour times from 6 AM to 10 PM
 * and a local estimate, and the server still checks everything at booking.
 */
export function useStayOptions(propertyId: string, room: Room | undefined, date: string, hours: number) {
  const roomId = room?.id ?? "";
  const [serverSlots, setServerSlots] = useState<{ key: string; slots: string[] } | null>(null);
  const [serverQuote, setServerQuote] = useState<{ key: string; quote: StayQuote } | null>(null);

  const slotsKey = `${propertyId}|${roomId}|${date}|${hours}`;
  const quoteKey = `${propertyId}|${roomId}|${hours}|${date}`;

  useEffect(() => {
    if (!roomId || !date) return;
    const controller = new AbortController();
    stayApi
      .startTimes(propertyId, roomId, date, controller.signal)
      .then((res) => setServerSlots({ key: slotsKey, slots: slotsFromServer(res.slots, hours) }))
      .catch(() => { if (!controller.signal.aborted) setServerSlots(null); });
    return () => controller.abort();
  }, [propertyId, roomId, date, hours, slotsKey]);

  useEffect(() => {
    if (!roomId || !(hours >= 1)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      stayApi
        .quote(propertyId, roomId, hours, controller.signal, quoteTimeForDate(date))
        .then((quote) => setServerQuote({ key: quoteKey, quote }))
        .catch(() => { if (!controller.signal.aborted) setServerQuote(null); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [propertyId, roomId, hours, date, quoteKey]);

  const fromServer = serverSlots?.key === slotsKey;
  const slots = fromServer ? serverSlots.slots : checkinSlots(date);
  const liveQuote = serverQuote?.key === quoteKey ? serverQuote.quote : null;
  const quote = liveQuote ?? (room ? estimateQuote(room.hourlyRatePaise, room.fulldayRatePaise, hours) : null);
  return { slots, slotsFromServer: fromServer, quote, quoteIsEstimate: !liveQuote };
}
