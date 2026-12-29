import type { NextConfig } from "next";

// The API the browser calls. Production uses https (already allowed by
// "https:"); naming the origin also lets a local or CI server on http work.
const API_ORIGIN = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_API_URL ?? "https://ezyhotelserver-production.up.railway.app").origin; }
  catch { return ""; }
})();

const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' https://fonts.gstatic.com",
      `connect-src 'self' https: ${API_ORIGIN}`.trim(),
      "frame-ancestors 'none'",
    ].join("; "),
  },
];

/** The configured API's own host, for hotel photos it serves at /media/photos. */
function apiPhotoPattern(): { protocol: "https" | "http"; hostname: string; pathname: string }[] {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  if (!raw) return [];
  try {
    const url = new URL(raw);
    const protocol = url.protocol === "http:" ? "http" : "https";
    return [{ protocol, hostname: url.hostname, pathname: "/media/photos/**" }];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  output: "standalone",
  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
  turbopack: { root: __dirname },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "i.pravatar.cc" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cf.bstatic.com" },
      { protocol: "https", hostname: "thumbs.dreamstime.com" },
      { protocol: "https", hostname: "content.paulreiffer.com" },
      { protocol: "https", hostname: "www.christravelblog.com" },
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "unpkg.com" },
      { protocol: "https", hostname: "www.shutterstock.com" },
      // Locally-uploaded property photos/docs served by the backend (dev).
      { protocol: "http", hostname: "localhost", port: "4000" },
      // Hotel photos served by the API (/media/photos/...).
      { protocol: "https", hostname: "*.up.railway.app", pathname: "/media/photos/**" },
      ...apiPhotoPattern(),
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
};

export default nextConfig;
