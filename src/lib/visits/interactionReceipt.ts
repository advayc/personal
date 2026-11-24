import { createHmac, timingSafeEqual } from "node:crypto";

function signature(id: string, path: string, at: number, secret: string) {
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(`visit-interaction:${id}:${path}:${at}`)
    .digest("hex");
}

export function createInteractionReceipt(id: string, path: string, at: number, secret: string) {
  return `${at}.${signature(id, path, at, secret)}`;
}

export function interactionReceiptTime(receipt: unknown, id: string, path: string, secret: string) {
  const match = typeof receipt === "string" && /^(\d{13})\.([a-f0-9]{64})$/.exec(receipt);
  if (!match) return null;
  const at = Number(match[1]);
  return timingSafeEqual(Buffer.from(match[2], "hex"), Buffer.from(signature(id, path, at, secret), "hex")) ? at : null;
}
