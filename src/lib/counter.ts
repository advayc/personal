import type { NextApiRequest, NextApiResponse } from "next";
import { adminSecret, hasAdminSession, sameOrigin } from "./visits/adminAuth";
import { reportedAutomation } from "./visits/requestTraffic";

function isCounterFetch(req: NextApiRequest) {
  const { origin, "sec-fetch-site": site, "sec-fetch-mode": mode, "sec-fetch-dest": dest } = req.headers;
  if ((site && site !== "same-origin") || (dest && dest !== "empty")) return false;
  if (mode && mode !== "cors" && mode !== "same-origin") return false;
  if (origin !== undefined) return sameOrigin(req);
  // Older versions of the footer incremented with a same-origin GET and this AJAX header.
  return req.method === "GET" && (site === "same-origin" || req.headers["x-requested-with"] === "XMLHttpRequest");
}

function skipCounterHit(req: NextApiRequest) {
  const secret = adminSecret();
  if (secret && hasAdminSession(req.cookies, secret)) return true;
  const headers = req.headers;
  const agent = headers["user-agent"];
  const purpose = [headers["sec-purpose"], headers.purpose].join(" ");
  return typeof agent !== "string" || !agent.trim() || reportedAutomation(agent)
    || headers["sec-gpc"] === "1" || headers.dnt === "1"
    || /prefetch|prerender/i.test(purpose)
    || headers["next-router-prefetch"] !== undefined
    || headers["next-router-segment-prefetch"] !== undefined
    || headers["x-middleware-prefetch"] !== undefined;
}

export async function proxyCounter(req: NextApiRequest, res: NextApiResponse, action: "hit" | "count") {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && !(action === "hit" && req.method === "POST")) {
    res.setHeader("Allow", action === "hit" ? "GET, POST" : "GET");
    return res.status(405).end();
  }
  const id = req.query.id;
  if (!id || typeof id !== "string") return res.status(400).json({ error: "Invalid counter ID" });
  if (action === "hit") {
    if (skipCounterHit(req)) return res.status(204).end();
    if (!isCounterFetch(req)) return res.status(403).json({ error: "A same-origin request is required" });
  }
  const token = process.env.HIT_COUNTER_SECRET_TOKEN;
  if (action === "hit" && !token) return res.status(503).json({ error: "Counter unavailable" });
  try {
    const url = new URL(process.env.NEXT_PUBLIC_HIT_COUNTER_URL || "https://nums.advay.ca/");
    url.pathname = url.pathname.replace(/\/(?:hit|count)\/?$|\/$/, "") + "/" + action;
    url.searchParams.set("id", id);
    const upstream = await fetch(url, {
      method: req.method, headers: token ? { "X-Auth-Token": token } : undefined, cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!upstream.ok) return res.status(upstream.status).json({ error: "Counter unavailable" });
    const { hits } = await upstream.json();
    if (!Number.isSafeInteger(hits) || hits < 0) return res.status(502).json({ error: "Invalid counter response" });
    return res.json(action === "count" ? { id, hits } : { hits });
  } catch {
    return res.status(502).json({ error: "Counter unavailable" });
  }
}
