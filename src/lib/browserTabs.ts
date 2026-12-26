export const blank = 'about:blank';
type Page = { url: string; title: string };
type Tab = { id: string; pages: Page[]; index: number };
interface BrowserState {
  tabs: Tab[];
  activeId: string;
}
type Action =
  | { type: 'open'; id: string; url: string }
  | { type: 'close' | 'switch'; id: string }
  | { type: 'navigate'; url: string }
  | { type: 'move'; by: -1 | 1 }
  | { type: 'title'; title: string };

export function displayUrl(url: string) {
  return url === blank ? '' : url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

export function resolveUrl(input: string, origin: string) {
  const value = input.trim();
  if (value === blank) return value;
  try {
    const parsed = new URL(value, origin);
    if (parsed.origin === origin && parsed.pathname === '/api/proxy') {
      const url = parsed.searchParams.get('url');
      if (url && /^https?:\/\//i.test(url)) return url;
    }
    if (/^https?:\/\//i.test(value)) return value;
    if (/^(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|[a-z0-9.-]+\.[a-z]{2,})(?::\d+)?(?:[/?#].*)?$/i.test(value)) {
      return 'https://' + value;
    }
  } catch {
    // A malformed address can still be a search term.
  }
  return 'https://www.bing.com/search?q=' + encodeURIComponent(value);
}

function newTab(id: string, url: string, title = displayUrl(url) || 'New Tab'): Tab {
  return { id, index: 0, pages: [{ url, title }] };
}

export function restoreTabs(saved: unknown): BrowserState {
  const tabs: Tab[] = [];
  let activeId: string | undefined;
  if (Array.isArray(saved)) {
    const ids = new Set<string>();
    for (const tab of saved) {
      if (!tab || typeof tab.id !== 'string' || !tab.id || ids.has(tab.id)) continue;
      if (typeof tab.url !== 'string' || (tab.url !== blank && !/^https?:\/\//i.test(tab.url))) continue;
      ids.add(tab.id);
      const title = typeof tab.title === 'string' && tab.title !== 'Loading...' ? tab.title : undefined;
      tabs.push(newTab(tab.id, tab.url, title));
      if (tab.isActive) activeId = tab.id;
    }
  }
  if (!tabs.length) tabs.push(newTab('1', 'https://apple.com', 'Apple'));
  return { tabs, activeId: activeId ?? tabs[0].id };
}

// Keep session navigation in memory. Only the current page of each tab is persisted.
export function savedTabs({ tabs, activeId }: BrowserState) {
  return tabs.map(({ id, pages, index }) => ({ id, ...pages[index], isActive: id === activeId }));
}

export function updateTabs(state: BrowserState, action: Action): BrowserState {
  const { tabs, activeId } = state;
  switch (action.type) {
    case 'open':
      return { tabs: [...tabs, newTab(action.id, action.url)], activeId: action.id };
    case 'switch':
      return tabs.some(tab => tab.id === action.id) ? { tabs, activeId: action.id } : state;
    case 'close': {
      const index = tabs.findIndex(tab => tab.id === action.id);
      if (tabs.length === 1 || index < 0) return state;
      const remaining = tabs.filter(tab => tab.id !== action.id);
      const next = action.id === activeId ? (remaining[index] ?? remaining[index - 1]).id : activeId;
      return { tabs: remaining, activeId: next };
    }
  }
  return {
    activeId,
    tabs: tabs.map(tab => {
      if (tab.id !== activeId) return tab;
      const { pages, index } = tab;
      if (action.type === 'move') return pages[index + action.by] ? { ...tab, index: index + action.by } : tab;
      if (action.type === 'title') {
        const updated = pages.slice();
        updated[index] = { ...pages[index], title: action.title };
        return { ...tab, pages: updated };
      }
      const next = pages.slice(0, index + 1);
      next.push({ url: action.url, title: displayUrl(action.url) || 'New Tab' });
      return { ...tab, pages: next, index: next.length - 1 };
    }),
  };
}
