# advay chandorkar

[www.advay.ca](https://www.advay.ca)

Next.js 15, React 18, TypeScript. Node 24.

```bash
yarn
yarn dev
```

`/projects` `/writing` `/systems` `/archive`

`/admin` is the private visit log. Set `VISITS_ADMIN_PASSWORD` and `VISITS_REDIS_URL`. Production can use `REDIS_URL`.

The log groups visits as browser, automated, or unknown and keeps the specific evidence in the visit details. Googlebot claims are verified against [Google’s published crawler IP ranges](https://developers.google.com/crawling/docs/crawlers-fetchers/verify-google-requests) when a trusted Vercel connection IP is available. Earlier views are classified from their recorded user agent where possible. Counts describe retained, rate-limited activity. The log does not identify unique people.

To enable an optional GA4 comparison, set `NEXT_PUBLIC_GA_MEASUREMENT_ID` to a GA4 web stream ID at build time. Disable Enhanced Measurement for that stream to avoid duplicate automatic page views, and check navigation in GA4 DebugView. GA4 excludes known bots and does not report their counts. The private log works with no GA4 setup.

For visits with a recorded IP, expand the visit and select **Look up IP**. The interactive map uses bundled [Natural Earth boundaries](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2) and GeoLite2 location estimates. Country-only results highlight available boundaries without a pin. The lookup also shows BGP routing, registry registration, and reverse DNS when available, alongside the original Vercel estimate.
