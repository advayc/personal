import { randomUUID } from "node:crypto";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { isPublishedPage } from "@/lib/portfolioPages";
import { adminSecret, hasAdminSession, visitRateBucket } from "@/lib/visits/adminAuth";
import { captureConnection } from "@/lib/visits/connectionIp";
import { isDocumentRequest, reportedAutomation, verifiedCrawlerTraffic } from "@/lib/visits/requestTraffic";
import { isLinkPreview } from "@/lib/visits/traffic";
import { landingCampaignEvidence, landingReferrerEvidence, requestHostname } from "@/lib/visits/shared";
import { hasVisitStore, recordVisit } from "@/lib/visits/store";

async function recordAutomatedRequest(path: string, request: NextRequest, agent: string, secret: string) {
  const at = Date.now();
  const { headers } = request;
  const connection = captureConnection((name) => headers.get(name), null, process.env.VERCEL === "1");
  const { ip } = connection;
  const traffic = isLinkPreview(agent) ? "preview" : await verifiedCrawlerTraffic(agent, ip);
  const requestedHost = requestHostname(headers.get("host"));
  const referrer = landingReferrerEvidence(headers.get("referer") ?? "", requestedHost ?? "");
  await recordVisit({
    id: randomUUID(),
    at,
    path,
    requestedHost,
    ...connection,
    ...landingCampaignEvidence(request.nextUrl.searchParams),
    referrer: referrer.referrer ?? null,
    referrerPath: referrer.referrerPath,
    referrerVia: referrer.referrer ? "request" : undefined,
    internal: referrer.internal,
    previousPath: referrer.previousPath,
    agent: agent.slice(0, 384),
    traffic: traffic ?? "bot",
  }, visitRateBucket(ip ?? "unknown", secret, at));
}

export function middleware(request: NextRequest, event: NextFetchEvent) {
  const response = NextResponse.next();
  const { headers } = request;
  const agent = headers.get("user-agent") ?? "";
  if (!isDocumentRequest(request.method, headers) || !reportedAutomation(agent)
    || headers.get("sec-gpc") === "1" || headers.get("dnt") === "1") return response;

  const path = request.nextUrl.pathname.replace(/\/$/, "") || "/";
  const secret = adminSecret();
  const cookies = {
    "__Host-portfolio-admin": request.cookies.get("__Host-portfolio-admin")?.value,
    "portfolio-admin": request.cookies.get("portfolio-admin")?.value,
  };
  if (!secret || !hasVisitStore() || !isPublishedPage(path) || hasAdminSession(cookies, secret)) return response;

  event.waitUntil(recordAutomatedRequest(path, request, agent, secret).catch(() => {
    console.error("Could not record automated portfolio request");
  }));
  return response;
}

export const config = {
  runtime: "nodejs",
  // Match the slug format in isPortfolioPage so media skips middleware. isPublishedPage checks the registry.
  matcher: [
    "/",
    "/projects/:slug([a-z0-9-]{1,100})?",
    "/writing/:slug([a-z0-9-]{1,100})?",
    "/systems",
    "/archive",
    "/versions/1",
    "/versions/2",
  ],
};
