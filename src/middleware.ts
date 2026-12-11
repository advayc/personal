import { randomUUID } from "node:crypto";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { isPublishedPage } from "@/lib/portfolioPages";
import { adminSecret, hasAdminSession, visitRateBucket } from "@/lib/visits/adminAuth";
import { connectionIp } from "@/lib/visits/connectionIp";
import { captureLocation } from "@/lib/visits/captureLocation";
import { isDocumentRequest, reportedAutomation, verifiedCrawlerTraffic } from "@/lib/visits/requestTraffic";
import { isLinkPreview } from "@/lib/visits/traffic";
import { landingCampaignEvidence, landingReferrerEvidence, requestHostname } from "@/lib/visits/shared";
import { hasVisitStore, recordVisit } from "@/lib/visits/store";

async function recordAutomatedRequest(path: string, request: NextRequest, agent: string, ip: string | null, secret: string) {
  const at = Date.now();
  const { headers } = request;
  const traffic = isLinkPreview(agent) ? "preview" : await verifiedCrawlerTraffic(agent, ip);
  const requestedHost = requestHostname(headers.get("host"));
  const referrer = landingReferrerEvidence(headers.get("referer") ?? "", requestedHost ?? "");
  await recordVisit({
    id: randomUUID(),
    at,
    path,
    requestedHost,
    ip,
    ipSource: ip ? "Vercel" : null,
    ...captureLocation((name) => headers.get(name), Boolean(ip)),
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

  const ip = connectionIp(headers.get("x-vercel-forwarded-for"), null, process.env.VERCEL === "1");
  event.waitUntil(recordAutomatedRequest(path, request, agent, ip, secret).catch(() => {
    console.error("Could not record automated portfolio request");
  }));
  return response;
}

export const config = {
  runtime: "nodejs",
  matcher: ["/", "/projects/:path*", "/writing/:path*", "/systems", "/archive", "/versions/:path*"],
};
