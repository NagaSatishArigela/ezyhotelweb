import type { Metadata, Viewport } from "next";
import { DM_Sans, Sora } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/components/client/StoreProvider";
import { SiteHeader } from "@/components/client/SiteHeader";
import { Footer } from "@/components/server/Footer";
import { ToastProvider } from "@/components/client/Toast";
import BackToTop from "@/components/client/BackToTop";
import { AuthRestorer } from "@/components/client/AuthRestorer";
import { AuthRefresher } from "@/components/client/AuthRefresher";
import { RegisterServiceWorker } from "@/components/client/RegisterServiceWorker";

// The partner portal's fonts, so the two sites read as one brand.
const body = DM_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});
const heading = Sora({
  subsets: ["latin", "latin-ext"],
  variable: "--font-heading",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#F05A00",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://ezyhotels.com"),
  title: {
    template: "%s | EzyHotels.com",
    default: "EzyHotels.com — Book Hotels by the Hour. Pay Less, Stay More",
  },
  description: "Flexible hotel bookings by the hour. Pay Less, Stay More — pay only for the hours you use.",
  openGraph: { siteName: "EzyHotels.com", type: "website" },
  applicationName: "EzyHotels",
  appleWebApp: { capable: true, title: "EzyHotels", statusBarStyle: "default" },
  // Listing icons here replaces the ones Next finds in app/, so the browser tab icon goes here too.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icons/icon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  // Explicit robots for indexability
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable} h-full antialiased`}>
      <head>
        {/* Preconnect to image CDNs — reduces LCP by 100-300ms on mobile */}
        <link rel="preconnect" href="https://images.unsplash.com" />
        <link rel="preconnect" href="https://picsum.photos" />
        <link rel="dns-prefetch" href="https://thumbs.dreamstime.com" />
        <link rel="dns-prefetch" href="https://cf.bstatic.com" />
        <link rel="dns-prefetch" href="https://lh3.googleusercontent.com" />
        <link rel="dns-prefetch" href="https://raw.githubusercontent.com" />
        <link rel="dns-prefetch" href="https://unpkg.com" />
      </head>
      <body className="min-h-full flex flex-col">
        <StoreProvider>
          <AuthRestorer />
          <AuthRefresher />
          <RegisterServiceWorker />
          <ToastProvider>
            <SiteHeader />
            <div id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
              {children}
            </div>
            <Footer />
            <BackToTop />
          </ToastProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
