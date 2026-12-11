import { visitUuid } from "./shared.ts";

const SESSION_KEY = "portfolio-visit-session";
const IDLE_MS = 30 * 60 * 1000;

// session storage keeps reloads together and drops the id when the tab closes.
export function tabSessionId() {
  try {
    const now = Date.now();
    const previous = sessionStorage.getItem(SESSION_KEY);
    const [value, timestamp] = previous?.split("|") ?? [];
    const age = now - Number(timestamp);
    const reusable = age >= 0 && age < IDLE_MS ? visitUuid(value) : null;
    const id = reusable ?? globalThis.crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, `${id}|${now}`);
    return id;
  } catch {
    // a browser with storage disabled can still send its page view.
    return undefined;
  }
}
