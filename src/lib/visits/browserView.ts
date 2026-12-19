import { browserOptsOut, COLLECT_PATH, isPortfolioPage, landingCampaignEvidence, landingReferrerEvidence, type NavigationKind } from "./shared.ts";
import { nextTabView, visitId } from "./tabSession.ts";

const INPUT_EVENTS = ["pointerdown", "keydown", "wheel"] as const;

function navigationType() {
  const [entry] = performance.getEntriesByType?.("navigation") ?? [];
  const type = (entry as PerformanceNavigationTiming | undefined)?.type;
  if (type === "navigate" || type === "reload" || type === "back_forward") return type;
}

function landingEvidence(previousPath?: string) {
  const url = new URL(window.location.href);
  return {
    ...(previousPath ? { internal: true, previousPath: isPortfolioPage(previousPath) ? previousPath : null }
      : landingReferrerEvidence(document.referrer, url.hostname)),
    ...landingCampaignEvidence(url.searchParams),
  };
}

async function postVisit(payload: Record<string, unknown>, retry: boolean) {
  // Retries use exactly the same event and session IDs, even after navigation.
  const body = JSON.stringify(payload);
  const send = () => browserOptsOut() ? Promise.resolve(null) : fetch(COLLECT_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    referrerPolicy: "origin",
    keepalive: true,
    signal: globalThis.AbortSignal?.timeout?.(5_000),
  }).catch(() => null);
  const retryUntil = Date.now() + 10_000;
  const response = await send();
  if (!retry || browserOptsOut() || (response && response.status < 500)) return response;
  await new Promise<void>((resolve) => window.setTimeout(resolve, 1_000));
  return Date.now() < retryUntil ? send() : null;
}

// Keep receipt callbacks bound to the original view, even if another route has since opened.
type DocumentView = { sessionId?: string; id?: string; visiblePath?: string };

function createView(documentView: DocumentView, path: string, navigation: NavigationKind | undefined, evidence?: ReturnType<typeof landingEvidence>) {
  const eventId = visitId();
  const webdriver = navigator.webdriver === true;
  let reported = false;
  let interacted = false;
  let receipt: string | undefined;

  function upgrade() {
    if (!interacted || !receipt || browserOptsOut()) return;
    void postVisit({ path, eventId, interactionReceipt: receipt }, true);
    receipt = undefined;
  }

  return {
    get wantsInput() { return !webdriver && !interacted; },
    report(input = false) {
      if (input) interacted = true;
      if (reported) return upgrade();
      reported = true;
      documentView.visiblePath = path;
      const requestReceipt = Boolean(eventId) && !interacted && !webdriver;
      const tab = webdriver ? undefined : nextTabView();
      const sessionId = tab?.sessionId;
      // A history restore can return to an earlier copy of the same URL. Link to its
      // first visible view only while this tab session is still active.
      const documentViewId = sessionId && sessionId === documentView.sessionId ? documentView.id : undefined;
      if (!documentViewId) {
        documentView.sessionId = sessionId;
        documentView.id = sessionId && eventId;
      }
      void postVisit({
        path, navigation, ...evidence, eventId, requestReceipt,
        ...tab, documentViewId,
        signals: { interacted, webdriver },
      }, Boolean(eventId)).then(async (response) => {
        if (!requestReceipt || response?.status !== 200) return;
        const result = await response.json().catch(() => null);
        if (typeof result?.receipt !== "string") return;
        receipt = result.receipt;
        upgrade();
      });
    },
  };
}

// One tracker per mounted app. Reattaching effects in Strict Mode reuses the current view.
export function createVisitTracker() {
  const documentView: DocumentView = {};
  let lastPath: string | undefined;
  let view: ReturnType<typeof createView> | undefined;

  return function observe(path: string, eligible: boolean) {
    if (window.location.pathname !== path) return;
    if (browserOptsOut()) {
      lastPath = undefined;
      view = undefined;
      documentView.id = undefined;
      documentView.visiblePath = undefined;
      return;
    }
    const previous = lastPath;
    lastPath = path;
    if (!eligible || !isPortfolioPage(path)) {
      view = undefined;
      return;
    }
    // A redirect or route change can occur while the document is still hidden.
    // Attribute the first visible page to the document's referrer, and later
    // transitions to the last page the visitor could actually see.
    if (!view || previous !== path) {
      const from = documentView.visiblePath;
      view = createView(documentView, path, from ? "spa" : navigationType(), landingEvidence(from));
    }
    const page = document as Document & { prerendering?: boolean };
    let suspended = false;

    function visible() {
      return !suspended && !page.prerendering && page.visibilityState === "visible"
        && window.location.pathname === path && !browserOptsOut();
    }

    function onInput(event: Event) {
      if (!event.isTrusted || !visible()) return;
      stopInput();
      view?.report(true);
    }

    function stopInput() {
      for (const event of INPUT_EVENTS) page.removeEventListener(event, onInput, true);
    }

    function onVisibility() {
      // Start the keepalive request immediately, before a fast route change can cancel a timer.
      if (visible()) view?.report();
    }

    function start() {
      if (view?.wantsInput) {
        for (const event of INPUT_EVENTS) page.addEventListener(event, onInput, { capture: true, passive: true });
      }
      onVisibility();
    }

    function onPageHide() {
      suspended = true;
      stopInput();
    }

    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted || !suspended) return;
      if (browserOptsOut()) {
        documentView.id = undefined;
        documentView.visiblePath = undefined;
        lastPath = undefined;
        view = undefined;
        return;
      }
      // A restored document retains its old URL and referrer. Neither is a new referral.
      suspended = false;
      view = createView(documentView, path, "restore");
      start();
    }

    page.addEventListener("visibilitychange", onVisibility);
    page.addEventListener("prerenderingchange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    start();

    return () => {
      stopInput();
      page.removeEventListener("visibilitychange", onVisibility);
      page.removeEventListener("prerenderingchange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  };
}
