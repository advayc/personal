import { tabSequence, visitUuid } from "./shared.ts";

const SESSION_KEY = "portfolio-visit-session";
const IDLE_MS = 30 * 60 * 1000;

// Older browsers can still generate a v4 ID for deduplication and signed input receipts.
export function visitId() {
  const source = globalThis.crypto;
  if (source?.randomUUID) return source.randomUUID();
  if (!source?.getRandomValues) return undefined;
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

// Allocate once when a view becomes visible. A delayed request keeps its place
// across reloads and history restores without relying on a client timestamp.
export function nextTabView() {
  try {
    const now = Date.now();
    const previous = sessionStorage.getItem(SESSION_KEY);
    const [value, timestamp, counter] = previous?.split("|") ?? [];
    const age = now - Number(timestamp);
    const next = tabSequence((tabSequence(Number(counter)) ?? 0) + 1);
    const reusable = next && age >= 0 && age < IDLE_MS ? visitUuid(value) : null;
    const id = reusable ?? visitId();
    if (!id) return undefined;
    const sequence = reusable && next ? next : 1;
    sessionStorage.setItem(SESSION_KEY, `${id}|${now}|${sequence}`);
    return { sessionId: id, sequence };
  } catch {
    // a browser with storage disabled can still send its page view.
    return undefined;
  }
}
