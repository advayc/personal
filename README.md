# advay chandorkar

[www.advay.ca](https://www.advay.ca)

Next.js 15, React 18, TypeScript. Node 24.

```bash
yarn
yarn dev
```

`/projects` `/writing` `/systems` `/archive`

`/admin` is the private visit log. Set `VISITS_ADMIN_PASSWORD` and `VISITS_REDIS_URL`. Production can use `REDIS_URL`.

The log opens on **browser views**. Choose **reported input** for views that registered a pointer, wheel or keyboard event. A quiet reader can appear under browser views alone. **Automated** includes reported WebDriver, known bot agents and link previews. Google and Bing crawler claims can also be checked against published IP ranges. **Unknown** includes incomplete signals and earlier records with only a browser-like user agent. The counts cover retained, rate-limited activity over 30 days.

**Tab sessions** groups views using a random ID in session storage. It rotates after 30 minutes between views. Expand a view and choose **All pages in this tab session** to follow its path. Separate devices or tabs can belong to the same person, and a copied tab can inherit a session. Older rows and browsers with storage disabled still contribute page views.

**Networks** shows the operator of the IP network carrying a visit. The server looks up recorded public IPv4 and IPv6 addresses locally, including addresses on older rows. The dated [DB-IP ASN Lite directory](https://db-ip.com/db/download/ip-to-asn-lite) is downloaded during `yarn dev` or `yarn build` and used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). If the download fails, an existing local copy remains usable. Without a copy, the other dashboard features still work. A corporate network is a clue about the connection. A home ISP, VPN or shared office can obscure the employer.

For a company-specific application or outreach link, share a URL such as `https://www.advay.ca/?ref=shopify`. Filter **shared links** for `shopify`, then choose **reported input** to inspect visits with interaction. Anyone who receives a forwarded copy uses the same tag.

To enable an optional GA4 comparison, set `NEXT_PUBLIC_GA_MEASUREMENT_ID` to a GA4 web stream ID at build time. Disable Enhanced Measurement for that stream to avoid duplicate automatic page views, and check navigation in GA4 DebugView. GA4 excludes known bots and does not report their counts. The private log works with no GA4 setup.

For visits with a recorded IP, expand the visit and select **Look up IP**. The interactive map uses bundled [Natural Earth boundaries](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2) and GeoLite2 location estimates. Country-only results highlight available boundaries without a pin. The lookup also shows BGP routing, registry registration, and reverse DNS when available, alongside the original Vercel estimate.

The map can switch between the current lookup and the Vercel estimate at capture. Lookup details include the matched IP range and current Tor IPv4 exit-list status when available. To enable direct MaxMind City data, set server-only `MAXMIND_ACCOUNT_ID` and `MAXMIND_LICENSE_KEY`. The direct service can return region, time zone, and an accuracy radius for the map. Set `MAXMIND_CITY_SERVICE=geoip` only for a GeoIP City Plus account. RIPEstat is the default location source and also serves as a fallback.

Referral details show whether the source came from a referrer, a link tag, or an in-app browser signal. A site or app may withhold its referrer or share only its hostname. The log discards referrer query strings and click ID values.
