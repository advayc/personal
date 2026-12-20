import "@/styles/globals.css";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import type { AppProps } from "next/app";
import { TerminalProvider } from '@/components/TerminalContext';
import { SelectionBoxProvider } from '@/components/SelectionContext';
import Head from "next/head";
import VisitTracking from "@/components/VisitTracking";
import { ADMIN_PATH, browserOptsOut } from "@/lib/visits/shared";
import { pageUrl, SITE_NAME, type ShareImage } from "@/lib/site";
import { OPEN_HISTORY_EVENT } from "@/components/SiteHistoryTrigger";

const SiteHistory = dynamic(() => import('@/components/SiteHistory'), {
  ssr: false,
});
const GoogleAnalytics = dynamic(() => import("@/components/GoogleAnalytics"), {
  ssr: false,
});

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "";
const siteShareImage: ShareImage = {
  src: "/meta.png",
  alt: "Advay Chandorkar — building things people use",
  width: 1200,
  height: 630,
};

function HistoryControl({ path }: { path: string }) {
  const archived = path === "/archive" || path.startsWith("/versions/");
  const [open, setOpen] = useState(archived);

  useEffect(() => {
    if (archived) setOpen(true);
  }, [archived, path]);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_HISTORY_EVENT, show);
    return () => window.removeEventListener(OPEN_HISTORY_EVENT, show);
  }, []);

  return open || archived ? <SiteHistory open={open} setOpen={setOpen} /> : null;
}

const SpeedInsights = dynamic(
  () => import("@vercel/speed-insights/next").then((mod) => mod.SpeedInsights),
  { ssr: false }
);
const Analytics = dynamic(
  () => import("@vercel/analytics/next").then((mod) => mod.Analytics),
  { ssr: false }
);

function DeferredMonitoring() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (browserOptsOut() || navigator.webdriver) return;
    const enable = () => setReady(true);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(enable, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(enable, 2000);
    return () => clearTimeout(id);
  }, []);

  if (!ready) return null;
  return (
    <>
      <SpeedInsights />
      <Analytics />
    </>
  );
}

export default function App({ Component, pageProps }: AppProps<{ shareImage?: ShareImage }>) {
  const router = useRouter();
  const tracker = router.isReady && <VisitTracking page={router.asPath} eligible={![ADMIN_PATH, "/404", "/500", "/_error"].includes(router.pathname)} />;
  if (router.pathname === ADMIN_PATH) return <>{tracker}<Component {...pageProps} /></>;
  const archived = router.pathname === "/archive" || router.pathname.startsWith("/versions/");
  const errorPage = ["/404", "/500", "/_error"].includes(router.pathname);
  const url = pageUrl(router.asPath);
  const shareImage = pageProps.shareImage ?? siteShareImage;
  const shareImageUrl = pageUrl(shareImage.src);

  return (
    <>
      {tracker}
      <Head>
        <meta name="author" content={SITE_NAME} />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="google-site-verification" content="30z2hGJJbeDm2vE7ctaz5MxQE8TMgULkFW-wEZ5RsdM" />
        <meta property="og:type" content="website" />
        {!errorPage && <meta property="og:url" content={url} />}
        <meta property="og:site_name" content={SITE_NAME} />
        <meta name="twitter:card" content="summary_large_image" />
        {!errorPage && <meta name="twitter:url" content={url} />}
        <meta key="og:image" property="og:image" content={shareImageUrl} />
        <meta key="og:image:width" property="og:image:width" content={String(shareImage.width)} />
        <meta key="og:image:height" property="og:image:height" content={String(shareImage.height)} />
        <meta property="og:image:alt" content={shareImage.alt} />
        <meta name="twitter:image" content={shareImageUrl} />
        <meta name="twitter:image:alt" content={shareImage.alt} />
        <link rel="icon" href="/favicon.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#000000" />
        {(archived || errorPage) && <meta name="robots" content="noindex,follow" />}
        {!archived && !errorPage && <link rel="canonical" href={url} />}
      </Head>

      <TerminalProvider>
        <SelectionBoxProvider>
          <Component {...pageProps} />
          <HistoryControl path={router.pathname} />
        </SelectionBoxProvider>
      </TerminalProvider>
      {GA_MEASUREMENT_ID && <GoogleAnalytics measurementId={GA_MEASUREMENT_ID} />}
      <DeferredMonitoring />
    </>
  );
}
