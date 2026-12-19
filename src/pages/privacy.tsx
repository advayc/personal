import SiteLayout from "@/components/SiteLayout";

export default function Privacy() {
  return (
    <SiteLayout title="Privacy" description="How this portfolio measures visits.">
      <section className="space-y-4 py-10">
        <h1 className="text-3xl font-semibold">Privacy</h1>
        <p>This portfolio measures traffic with Vercel Web Analytics and a private first-party visit log. When configured, it also uses Google Analytics 4, which may set analytics cookies.</p>
        <p>The private log records page paths, times, and traffic evidence. This can include a browser-reported WebDriver flag, an indication of keyboard, wheel or pointer input, or a link preview user agent. The server can check Google, Bing, OpenAI and Perplexity crawler claims against their published network ranges.</p>
        <p>A random ID and a page counter in tab session storage group and order visible page views. The ID rotates after 30 minutes between views. When session storage is unavailable, the log can still count a page view.</p>
        <p>Visit records can also include the referring host, selected public link paths, the previous portfolio page, campaign tags, the user agent, and the connection IP address. For recognized click identifiers the log stores only the parameter name. Vercel’s IP-based estimates can include a city, region, country, time zone, and rounded coordinates. Only the signed-in owner can view these details. The log keeps up to 2,000 browser records, 500 automation records and 250 additional records with incomplete evidence for 30 days. A temporary keyed hash of the connection address limits repeat requests.</p>
        <p>The dashboard uses local copies of <a className="underline" href="https://db-ip.com">DB-IP</a> and OpenASN directories and Apple’s Private Relay list to estimate the network operator, connection type and city for public IPs. Locations describe an approximate network exit. This site does not request your device’s GPS location.</p>
        <p>When the owner requests a fresh IP lookup, the server queries RIPEstat, the responsible address registry, and DNS using that address. If the direct MaxMind City service is configured, the server can also send the address to MaxMind. Tor exit matching uses a public list downloaded by the server.</p>
        <p>The dashboard uses a bundled map by default. If the owner enables street detail, OpenStreetMap receives the displayed map area and the owner’s connection IP. The site does not send your recorded IP to OpenStreetMap.</p>
        <p>The private log uses no visitor tracking cookies and honors Do Not Track and Global Privacy Control. Optional Google Analytics also stays off when the browser exposes either preference to page scripts. Questions? Email <a className="underline" href="mailto:me@advay.ca">me@advay.ca</a>.</p>
      </section>
    </SiteLayout>
  );
}
