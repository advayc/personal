import type { NextApiRequest, NextApiResponse } from "next";
import { adminSecret, hasAdminSession, privateResponse, sameOrigin } from "@/lib/visits/adminAuth";
import { isPublicAddress, lookupAddress, lookupIp } from "@/lib/visits/ipLookup";
import { localCity } from "@/lib/visits/localCity";
import { readVisitIp } from "@/lib/visits/store";

export const config = { api: { bodyParser: { sizeLimit: "1kb" } } };

/** Compare the current public records and a local estimate only for a retained address. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  privateResponse(res);
  const secret = adminSecret();
  if (!secret) return res.status(404).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  if (!sameOrigin(req)) return res.status(403).end();
  if (!hasAdminSession(req.cookies, secret)) return res.status(401).end();

  const { id, at, mode } = req.body ?? {};
  if (mode !== undefined && mode !== "local" && mode !== "live") return res.status(400).end();
  if (typeof id !== "string" || !id || id.length > 80 || !Number.isSafeInteger(at)) return res.status(400).end();
  try {
    const ip = lookupAddress(await readVisitIp(id, at));
    if (!ip) return res.status(404).end();
    // Opening a row may consult the bundled directory. Only an explicit
    // live lookup sends the retained address to external services.
    if (mode === "local") return res.status(200).json({ localEstimate: await localCity(ip) });
    const [result, local] = await Promise.all([lookupIp(ip), isPublicAddress(ip) ? localCity(ip) : null]);
    if (!result) return res.status(400).end();
    if (local && result.location) result.localEstimate = local;
    else if (local) result.location = local;
    return res.status(200).json(result);
  } catch {
    return res.status(503).end();
  }
}
