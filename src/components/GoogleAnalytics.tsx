import Script from "next/script";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import { campaignTag, isPortfolioPage } from "@/lib/visits/shared";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function cleanReferrer() {
  try {
    const referrer = new URL(document.referrer);
    if (referrer.origin !== window.location.origin) {
      return /^https?:$/.test(referrer.protocol) ? referrer.origin : "";
    }
    return isPortfolioPage(referrer.pathname) ? referrer.origin + referrer.pathname : "";
  } catch {
    return "";
  }
}

export default function GoogleAnalytics({ measurementId }: { measurementId: string }) {
  const router = useRouter();
  const pathname = router.asPath.split(/[?#]/, 1)[0];
  const route = useRef<{ path: string; sent: boolean } | null>(null);
  const previousLocation = useRef("");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (!router.isReady || !/^G-[A-Z0-9]+$/.test(measurementId)
      || privacy.globalPrivacyControl || navigator.doNotTrack === "1" || navigator.webdriver) return;
    if (route.current?.path !== pathname) route.current = { path: pathname, sent: false };
    const view = route.current;
    if (view.sent || ["/404", "/500", "/_error"].includes(router.pathname) || !isPortfolioPage(pathname)) return;

    function track() {
      if (document.visibilityState !== "visible" || view.sent) return;
      const current = new URL(window.location.href);
      const location = new URL(pathname, current.origin);
      for (const name of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
        const tag = campaignTag(current.searchParams.get(name));
        if (tag) location.searchParams.set(name, tag);
      }
      const pageLocation = location.toString();
      const referrer = previousLocation.current || cleanReferrer();
      window.dataLayer ??= [];
      if (!window.gtag) {
        window.gtag = function () { window.dataLayer!.push(arguments); };
        window.gtag("js", new Date());
        window.gtag("config", measurementId, {
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          page_location: pageLocation,
          page_referrer: referrer,
        });
      }
      window.gtag("event", "page_view", {
        send_to: measurementId,
        page_location: pageLocation,
        page_referrer: referrer,
        page_title: document.title,
      });
      view.sent = true;
      previousLocation.current = location.origin + location.pathname;
      setEnabled(true);
    }

    track();
    document.addEventListener("visibilitychange", track);
    return () => document.removeEventListener("visibilitychange", track);
  }, [measurementId, pathname, router.isReady, router.pathname]);

  return enabled ? (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
      strategy="afterInteractive"
    />
  ) : null;
}
