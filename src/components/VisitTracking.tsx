import { useEffect, useRef } from "react";
import { browserOptsOut, COLLECT_PATH, isPortfolioPage, landingCampaignEvidence, landingReferrerEvidence } from "@/lib/visits/shared";
import { tabSessionId } from "@/lib/visits/tabSession";

function landingEvidence(url: URL) {
  return landingReferrerEvidence(document.referrer, url.hostname);
}

const INPUT_EVENTS = ["pointerdown", "keydown", "wheel"] as const;

type View = {
  path: string;
  id?: string;
  visible: boolean;
  reported: boolean;
  interacted: boolean;
  evidence: ReturnType<typeof landingEvidence>;
  receipt?: string;
  upgradeSent?: boolean;
  flush?: () => void;
};

async function postVisit(payload: Record<string, unknown>, retry: boolean) {
  const body = JSON.stringify(payload);
  const send = () => browserOptsOut() ? Promise.resolve(null) : fetch(COLLECT_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => null);
  const retryUntil = Date.now() + 10_000;
  const response = await send();
  if (!retry || (response && response.status < 500)) return response;
  await new Promise<void>((resolve) => window.setTimeout(resolve, 1000));
  return Date.now() < retryUntil ? send() : null;
}

export default function VisitTracking({ page, eligible }: { page: string; eligible: boolean }) {
  const route = useRef<View | null>(null);
  const pathname = page.split(/[?#]/, 1)[0];

  useEffect(() => {
    if (browserOptsOut()) return;

    const url = new URL(window.location.href);
    const path = url.pathname;
    if (route.current?.path !== path) {
      const previous = route.current;
      previous?.flush?.();
      route.current = {
        path,
        id: globalThis.crypto?.randomUUID?.(),
        visible: false,
        reported: false,
        interacted: false,
        evidence: previous ? {
          internal: true,
          previousPath: isPortfolioPage(previous.path) ? previous.path : null,
        } : landingEvidence(url),
      };
    }
    const current = route.current;
    if (!eligible || !isPortfolioPage(path)) return;

    const webdriver = navigator.webdriver === true;
    let timer: number | undefined;

    function upgrade() {
      if (!current.id || !current.interacted || !current.receipt || current.upgradeSent) return;
      current.upgradeSent = true;
      void postVisit({ path, eventId: current.id, interactionReceipt: current.receipt }, true);
    }

    function send() {
      if (current.reported || !current.visible || browserOptsOut()) return;
      current.reported = true;
      const requestReceipt = Boolean(current.id) && !current.interacted && !webdriver;
      void postVisit({
        path, ...current.evidence, eventId: current.id, requestReceipt,
        sessionId: webdriver ? undefined : tabSessionId(),
        ...landingCampaignEvidence(url.searchParams),
        signals: { interacted: current.interacted, webdriver },
      }, Boolean(current.id)).then(async (response) => {
        if (!requestReceipt || response?.status !== 200) return;
        const result = await response.json().catch(() => null);
        if (typeof result?.receipt !== "string") return;
        current.receipt = result.receipt;
        upgrade();
      });
    }

    function onInput(event: Event) {
      if (!event.isTrusted || document.visibilityState !== "visible" || window.location.pathname !== path || browserOptsOut()) return;
      current.interacted = true;
      current.visible = true;
      stopInput();
      if (current.reported) upgrade();
      else send();
    }

    function stopInput() {
      for (const event of INPUT_EVENTS) document.removeEventListener(event, onInput, true);
    }

    function onVisibility() {
      if (document.visibilityState !== "visible") {
        send();
      } else if (!current.reported) {
        current.visible = true;
        if (webdriver) send();
        else timer ??= window.setTimeout(send, 0);
      }
    }

    function onPageHide() {
      send();
    }

    function stopObserving() {
      window.clearTimeout(timer);
      stopInput();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    }

    current.flush = onPageHide;
    if (!webdriver && !current.interacted) {
      for (const event of INPUT_EVENTS) document.addEventListener(event, onInput, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    onVisibility();

    return stopObserving;
  }, [pathname, eligible]);

  return null;
}
