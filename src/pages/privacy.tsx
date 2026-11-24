import SiteLayout from "@/components/SiteLayout";

export default function Privacy() {
  return (
    <SiteLayout title="Privacy" description="How this portfolio measures visits.">
      <section className="space-y-4 py-10">
        <h1 className="text-3xl font-semibold">Privacy</h1>
        <p>This portfolio measures traffic with Vercel Web Analytics and a private first-party visit log. When configured, it also uses Google Analytics 4, which may set analytics cookies.</p>
        <p>The private log records page paths, times, and traffic evidence. That evidence can include a browser-reported WebDriver flag, early keyboard or pointer input, or an automated user agent. Requests that report Googlebot can be checked against Google’s published crawler IP ranges.</p>
        <p>Browser records can also include the referring host, selected public social link paths, previous portfolio page, campaign tags, user agent, connection IP address, and Vercel’s city, region, and country estimates. Only the signed-in owner can view these details. The dashboard shows up to 2,000 browser records and 500 automation records from the last 30 days. A temporary keyed hash of the connection address limits repeat requests.</p>
        <p>Automated requests can also include a connection IP supplied by Vercel. When the owner requests a fresh IP lookup, the server queries RIPEstat, the responsible address registry, and DNS using that address.</p>
        <p>The private log uses no visitor tracking cookies and honors Do Not Track and Global Privacy Control. Optional Google Analytics also stays off when the browser exposes either preference to page scripts. Questions? Email <a className="underline" href="mailto:me@advay.ca">me@advay.ca</a>.</p>
      </section>
    </SiteLayout>
  );
}
