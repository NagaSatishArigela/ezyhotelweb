import type { MetadataRoute } from "next";

/** Lets guests add EzyHotels to their home screen (handoff step 8). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EzyHotels.com",
    short_name: "EzyHotels",
    description: "Hotel rooms by the hour and by the day. Your booking pass opens without internet.",
    start_url: "/my-bookings",
    scope: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#FFFFFF",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
