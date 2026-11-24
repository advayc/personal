import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "node:crypto";
import { isPublishedPage } from "@/lib/portfolioPages";
import { adminSecret, hasAdminSession, sameOrigin, visitRateBucket } from "@/lib/visits/adminAuth";
import { connectionIp } from "@/lib/visits/connectionIp";
import { captureLocation } from "@/lib/visits/captureLocation";
import { createInteractionReceipt, interactionReceiptTime } from "@/lib/visits/interactionReceipt";
import { campaignTag, clickMarker, publicReferrerPath, referringDomain, requestHostname } from "@/lib/visits/shared";
import { hasVisitStore, recordInteraction, recordVisit } from "@/lib/visits/store";
import { reportedAutomation } from "@/lib/visits/requestTraffic";
import { browserTraffic } from "@/lib/visits/traffic";

export const config = { api: { bodyParser: { sizeLimit: "2kb" } } };
const UUID_V4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  const secret = adminSecret();
  if (!secret || !hasVisitStore()) return res.status(process.env.VERCEL_ENV === "preview" ? 204 : 503).end();
  if (!sameOrigin(req)) return res.status(403).end();
  if (req.headers["sec-gpc"] === "1" || req.headers.dnt === "1" || hasAdminSession(req.cookies, secret)) {
    return res.status(204).end();
  }

  const agent = req.headers["user-agent"] ?? "";
  const { path, referrer, tag, utmSource, utmMedium, refTag, internal, previousPath, referrerPath, signals, eventId, interactionReceipt, requestReceipt } = req.body ?? {};
  if (!isPublishedPage(path)) return res.status(400).end();
  // The document request already represents this kind of automation.
  if (reportedAutomation(agent)) return res.status(204).end();
  const canonicalPath = path.replace(/\/$/, "") || "/";
  const submittedId = typeof eventId === "string" && UUID_V4.test(eventId) ? eventId.toLowerCase() : null;
  if (interactionReceipt !== undefined) {
    const at = submittedId && interactionReceiptTime(interactionReceipt, submittedId, canonicalPath, secret);
    if (!submittedId || !at) return res.status(400).end();
    try {
      await recordInteraction(submittedId, canonicalPath, at);
      return res.status(204).end();
    } catch {
      console.error("Could not record portfolio interaction");
      return res.status(503).end();
    }
  }
  const traffic = browserTraffic(signals);

  const vercel = process.env.VERCEL === "1";
  const forwarded = req.headers["x-vercel-forwarded-for"];
  const forwardedFor = typeof forwarded === "string" ? forwarded : forwarded?.[0];
  const ip = connectionIp(forwardedFor, req.socket.remoteAddress, vercel);
  const requestedHost = requestHostname(req.headers.host);
  const host = referringDomain(referrer, requestedHost ?? "");
  const onSite = internal === true && !host;
  const id = submittedId ?? randomUUID();
  const now = Date.now();
  try {
    const at = await recordVisit({
      id,
      at: now,
      path: canonicalPath,
      requestedHost,
      ...captureLocation((name) => req.headers[name], vercel && Boolean(ip)),
      referrer: host,
      referrerPath: publicReferrerPath(host, referrerPath),
      internal: onSite,
      previousPath: onSite && isPublishedPage(previousPath) ? previousPath.replace(/\/$/, "") || "/" : null,
      utmSource: campaignTag(utmSource),
      utmMedium: campaignTag(utmMedium),
      refTag: campaignTag(refTag),
      clickMarker: clickMarker(req.body?.clickMarker),
      ip,
      ipSource: ip ? (vercel ? "Vercel" : "socket") : null,
      agent: agent.slice(0, 384) || null,
      tag: campaignTag(tag),
      traffic,
    }, visitRateBucket(ip ?? "unknown", secret, now));
    if (submittedId && requestReceipt === true && traffic === "browser" && at) {
      return res.status(200).json({ receipt: createInteractionReceipt(id, canonicalPath, at, secret) });
    }
    return res.status(204).end();
  } catch {
    console.error("Could not record portfolio visit");
    return res.status(503).end();
  }
}
