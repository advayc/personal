# advay chandorkar

[www.advay.ca](https://www.advay.ca)

Next.js 15, React 18, TypeScript. Node 24.

```bash
yarn
yarn dev
```

`/projects` `/writing` `/systems` `/archive`

[Robot](https://www.advay.ca/projects/robot#demo) opens with a 40-second film comparing badminton swings and basketball shots across training. Select **Badminton** to watch a ten-shot singles point at match speed, then replay the low serve and jump smashes in slow motion. The other clips cover basketball and four command-driven robots. The player loads the selected recording on demand from `public/projects/robot/`.

`/admin` is the private visit log. Set `VISITS_ADMIN_PASSWORD` and `VISITS_REDIS_URL`. Production can use `REDIS_URL`.

The log opens on **browser views**. Choose **reported input** for views that registered a pointer, wheel or keyboard event. A quiet reader can appear under browser views alone. **Automated** includes reported WebDriver, known bot agents and link previews. The server checks supported Google, Bing, OpenAI and Perplexity agents against their published network ranges. **Unknown** includes incomplete signals and earlier records with only a browser-like user agent. The counts cover retained, rate-limited activity over 30 days.

**Tab sessions** groups views using a random ID in session storage. It rotates after 30 minutes between views. Expand a view and choose **All pages in this tab session** to follow its path. Each visible view gets a sequence number so a slow request can still be placed in the right order. The activity log keeps server receipt times. Copied tabs can inherit a session. For missing or duplicate sequence numbers, the dashboard uses document links and receipt order. Views without tab storage still count.

**Origins** shows entry sources, network operators and connection types. The dashboard groups equivalent IPv4 and IPv6 representations and keeps raw IPs out of search URLs. It uses local snapshots of [DB-IP ASN Lite](https://db-ip.com/db/download/ip-to-asn-lite), [OpenASN](https://github.com/openasn/openasn) and [Apple’s relay ranges](https://developer.apple.com/icloud/prepare-your-network-for-icloud-private-relay/). `yarn dev` and `yarn build` prepare the directories. If an update fails, a previous copy remains usable. Missing directories leave the corresponding details unavailable.

**Companies & links** separates public job board and LinkedIn company referrals from business network operators. Operators appear in the business list only with a named business network and no detected proxy, relay or conflicting network number. These signals cannot establish a visitor’s identity or employer.

For a company-specific application or outreach link, share a URL such as `https://www.advay.ca/?ref=shopify`. Filter **shared links** for `shopify`, then choose **reported input** to inspect visits with interaction. Anyone who receives a forwarded copy uses the same tag.

To enable an optional GA4 comparison, set `NEXT_PUBLIC_GA_MEASUREMENT_ID` to a GA4 web stream ID at build time. Disable Enhanced Measurement for that stream to avoid duplicate automatic page views, and check navigation in GA4 DebugView. GA4 excludes known bots and does not report their counts. The private log works with no GA4 setup.

**Pages & places** maps saved Vercel city coordinates across every page of the current filters. Select a count to zoom or focus on a city, then choose **filter visits**. Switch to **DB-IP City Lite** to map older records using the local directory. The city list, map and filter use the selected source together. Switching clears the place filter and leaves saved locations intact. The mapped total excludes records without a public address and usable city coordinates. A country-only result can highlight an outline without placing a pin on a capital.

Expand a public IP record to compare the original Vercel estimate with an offline [DB-IP City Lite](https://db-ip.com/db/download/ip-to-city-lite) lookup. Both DB-IP Lite directories use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map uses bundled [Natural Earth geography](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2) and [GeoNames cities](https://www.geonames.org/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). **Load street detail** requests visible tiles from [OpenStreetMap](https://www.openstreetmap.org/copyright) at close zoom. The tile service sees the map area and the administrator’s connection IP. The dashboard never sends a recorded IP to that service. Zooming in adds geographic detail without improving the underlying IP estimate.

**Look up IP** sends the retained public address to external services for current location, routing, registry and reverse DNS evidence. The result includes the matching range and current Tor IPv4 exit status when available. RIPEstat is the default location source and fallback. To enable direct MaxMind City data, set server-only `MAXMIND_ACCOUNT_ID` and `MAXMIND_LICENSE_KEY`. Set `MAXMIND_CITY_SERVICE=geoip` only for a GeoIP City Plus account. The map shows provider-supplied accuracy radii and distances between estimates. Shared networks, VPNs and relays can place a visitor far from a pin.

Referral details show whether the source came from a referrer, a link tag, or an in-app browser signal. A site or app may withhold its referrer or share only its hostname. The log discards referrer query strings and click ID values.

Run `yarn test:visits` for the offline tracking, attribution, network and map tests. The optional [API smoke test](scripts/smoke-visit-api.mjs) requires a disposable loopback Redis instance and local Next server with matching synthetic settings.
