import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "node:crypto";
import { isPublishedPage } from "@/lib/portfolioPages";
import { adminSecret, hasAdminSession, sameOrigin, visitRateBucket } from "@/lib/visits/adminAuth";
import { captureConnection } from "@/lib/visits/connectionIp";
import { createInteractionReceipt, interactionReceiptTime } from "@/lib/visits/interactionReceipt";
import { campaignTag, clickMarker, navigationKind, publicReferrerPath, referringDomain, requestHostname, tabSequence, visitUuid } from "@/lib/visits/shared";
import { hasVisitStore, recordInteraction, recordVisit } from "@/lib/visits/store";
import { reportedAutomation } from "@/lib/visits/requestTraffic";
import { browserTraffic, trafficGroup } from "@/lib/visits/traffic";

export const config = { api: { bodyParser: { sizeLimit: "2kb" } } };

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
  const submittedId = visitUuid(eventId);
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

  const connection = captureConnection((name) => req.headers[name], req.socket.remoteAddress, process.env.VERCEL === "1");
  const requestedHost = requestHostname(req.headers.host);
  const host = referringDomain(referrer, requestedHost ?? "");
  const onSite = internal === true && !host;
  const id = submittedId ?? randomUUID();
  const sessionId = trafficGroup(traffic) === "browser" ? visitUuid(req.body.sessionId) : null;
  const sequence = sessionId && tabSequence(req.body.sequence);
  const navigation = navigationKind(req.body.navigation);
  const documentViewId = sessionId && (navigation === "spa" || navigation === "restore") ? visitUuid(req.body.documentViewId) : null;
  const now = Date.now();
  try {
    const at = await recordVisit({
      id,
      sessionId,
      ...(sequence ? { sequence } : {}),
      navigation,
      ...(documentViewId && documentViewId !== id ? { documentViewId } : {}),
      at: now,
      path: canonicalPath,
      requestedHost,
      ...connection,
      referrer: host,
      referrerPath: publicReferrerPath(host, referrerPath),
      internal: onSite,
      previousPath: onSite && isPublishedPage(previousPath) ? previousPath.replace(/\/$/, "") || "/" : null,
      utmSource: campaignTag(utmSource),
      utmMedium: campaignTag(utmMedium),
      utmCampaign: campaignTag(req.body.utmCampaign),
      refTag: campaignTag(refTag),
      clickMarker: clickMarker(req.body?.clickMarker),
      agent: agent.slice(0, 384) || null,
      tag: campaignTag(tag),
      traffic,
    }, visitRateBucket(connection.ip ?? "unknown", secret, now));
    if (submittedId && requestReceipt === true && traffic === "browser" && at) {
      return res.status(200).json({ receipt: createInteractionReceipt(id, canonicalPath, at, secret) });
    }
    return res.status(204).end();
  } catch {
    console.error("Could not record portfolio visit");
    return res.status(503).end();
  }
}
