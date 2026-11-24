# advay chandorkar

[www.advay.ca](https://www.advay.ca)

Next.js 15, React 18, TypeScript. Node 24.

```bash
yarn
yarn dev
```

`/projects` `/writing` `/systems` `/archive`

`/admin` is the private visit log. Set `VISITS_ADMIN_PASSWORD` and `VISITS_REDIS_URL`. Production can use `REDIS_URL`.

The log separates visible browser views, early browser interaction, reported WebDriver, and bot-like document requests. Googlebot claims are verified against [Google’s published crawler IP ranges](https://developers.google.com/crawling/docs/crawlers-fetchers/verify-google-requests) when a trusted Vercel connection IP is available. Bot-like requests reflect user-agent evidence. Earlier views stay unclassified. Counts describe retained, rate-limited activity. The log does not identify unique people.

To enable an optional GA4 comparison, set `NEXT_PUBLIC_GA_MEASUREMENT_ID` to a GA4 web stream ID at build time. Disable Enhanced Measurement for that stream to avoid duplicate automatic page views, and check navigation in GA4 DebugView. GA4 excludes known bots and does not report their counts. The private log works with no GA4 setup.

For visits with a recorded IP, expand the visit and select **Look up IP**. The lookup shows a current GeoLite2 location estimate, BGP routing, registry registration, and reverse DNS when available. The original Vercel estimate remains alongside the lookup.
