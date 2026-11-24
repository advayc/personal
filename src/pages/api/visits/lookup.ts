import type { NextApiRequest, NextApiResponse } from "next";
import { adminSecret, hasAdminSession, privateResponse, sameOrigin } from "@/lib/visits/adminAuth";
import { lookupIp } from "@/lib/visits/ipLookup";

export const config = { api: { bodyParser: { sizeLimit: "1kb" } } };

/** Signed-in owner only: public network records and a GeoLite2 location estimate for one recorded address. */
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

  const result = await lookupIp(req.body?.ip);
  return result ? res.status(200).json(result) : res.status(400).end();
}
