import { CookieConsent } from "@/components/consent/CookieConsent";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { ServiceWorker } from "@/components/ServiceWorker";

/** GA4 measurement ID; Google loads only after the visitor accepts the cookie banner. */
const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-page focus:p-3">
        Skip to content
      </a>
      <Header />
      <main id="main" className="min-h-[60vh]">
        {children}
      </main>
      <Footer />
      <ServiceWorker />
      <CookieConsent gaId={GA_ID} />
    </>
  );
}
