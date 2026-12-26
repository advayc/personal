import { useState, useEffect, useReducer, useRef, type ComponentProps } from 'react';
import { FaGithub, FaLinkedin, FaGlobe } from 'react-icons/fa';
import Image from 'next/image';
import { blank, displayUrl, resolveUrl, restoreTabs, savedTabs, updateTabs } from '@/lib/browserTabs';
import WindowTitleBar from './WindowTitleBar';

const toolbar = {
  backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.35), rgba(255,255,255,0.35) 1px, rgba(238,238,238,0.35) 1px, rgba(238,238,238,0.35) 3px), linear-gradient(to bottom, #efefef, #d3d3d3)',
};

const defaultBookmarks = [
  { title: 'advay.ca', barTitle: 'advay.ca', Icon: FaGlobe, url: 'https://advay.ca', favicon: 'https://www.google.com/s2/favicons?domain=advay.ca&sz=32' },
  { title: 'github', barTitle: 'github.com/advayc', Icon: FaGithub, url: 'https://github.com/advayc', favicon: 'https://www.google.com/s2/favicons?domain=github.com&sz=32' },
  { title: 'linkedin', barTitle: 'LinkedIn', Icon: FaLinkedin, url: 'https://www.linkedin.com', favicon: 'https://www.google.com/s2/favicons?domain=linkedin.com&sz=32' },
];

function historyButton(enabled: boolean) {
  return `w-7 h-7 rounded border ${
    enabled
      ? 'bg-gradient-to-b from-[#fafafa] to-[#e0e0e0] border-[#999] hover:from-[#f4f4f4] hover:to-[#dcdcdc] active:from-[#d8d8d8] active:to-[#c8c8c8] text-[#333]'
      : 'bg-[#e8e8e8] border-[#ccc] cursor-not-allowed text-[#999]'
  } flex items-center justify-center text-base font-bold leading-none`;
}

function readSaved(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function readBookmarks(): { url: string; title: string; favicon?: string }[] {
  const saved = readSaved('ie-bookmarks');
  if (!Array.isArray(saved)) return defaultBookmarks;
  return saved.filter(item => typeof item?.title === 'string' && typeof item.url === 'string'
    && (!item.favicon || typeof item.favicon === 'string'));
}

type InternetProps = Omit<ComponentProps<typeof WindowTitleBar>, 'children'> & { focused: boolean };

export function Internet({ focused, ...props }: InternetProps) {
  const { onClose } = props;
  const [state, dispatch] = useReducer(updateTabs, null, () => restoreTabs(readSaved('ie-tabs')));
  const { tabs, activeId } = state;
  const active = tabs.find(tab => tab.id === activeId)!;
  const { url: currentUrl, title } = active.pages[active.index];
  const canGoBack = active.index > 0;
  const canGoForward = active.index + 1 < active.pages.length;
  const [bookmarks] = useState(readBookmarks);
  const [revision, refresh] = useReducer(n => n + 1, 0);
  const [loaded, setLoaded] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frameKey = JSON.stringify([activeId, active.index, currentUrl, revision]);
  const isLoading = currentUrl !== blank && loaded !== frameKey && !failed;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem('ie-tabs', JSON.stringify(savedTabs(state)));
    } catch {
      // Storage can be unavailable in private windows.
    }
  }, [state]);

  useEffect(() => {
    setLoaded('');
    setFailed(false);
    setAttempt(0);
  }, [frameKey]);

  useEffect(() => {
    if (!failed || attempt >= 2) return;
    const timer = window.setTimeout(() => {
      setFailed(false);
      setAttempt(n => n + 1);
    }, 1000 * (attempt + 1));
    return () => window.clearTimeout(timer);
  }, [failed, attempt, frameKey]);

  function navigateToUrl(input: string) {
    if (input.trim()) dispatch({ type: 'navigate', url: resolveUrl(input, location.origin) });
  }

  function createNewTab(url = blank) {
    dispatch({ type: 'open', id: crypto.randomUUID(), url });
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!focused || e.defaultPrevented) return;
      if (e.key === 'Escape') return onClose();
      if (e.key === 'F5') { e.preventDefault(); return refresh(); }
      if (!e.ctrlKey && !e.metaKey) return;
      switch (e.key.toLowerCase()) {
        case 'r': refresh(); break;
        case 't': createNewTab(); break;
        case 'w': dispatch({ type: 'close', id: activeId }); break;
        case 'l':
          urlInputRef.current?.focus();
          urlInputRef.current?.select();
          break;
        default: return;
      }
      e.preventDefault();
    }

    function handleMessage(event: MessageEvent) {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (data?.type === 'navigate' && typeof data.url === 'string') navigateToUrl(data.url);
      if (data?.type === 'title' && typeof data.title === 'string' && data.title) {
        dispatch({ type: 'title', title: data.title });
      }
      if (data?.type === 'escape') onClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('message', handleMessage);
    };
  }, [activeId, focused, onClose]);

  return (
    <div className="w-full h-full bg-[#e9e9e9] flex flex-col overflow-hidden font-sans">
      <WindowTitleBar {...props}>{title || 'Internet'}</WindowTitleBar>

      <div
        className="border-b border-[#a7a7a7] px-2 py-[3px]"
        style={toolbar}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => dispatch({ type: 'switch', id: tab.id })}
              className={`min-w-0 max-w-[180px] flex items-center gap-2 px-2 py-[4px] rounded border cursor-pointer text-[12px] ${
                tab.id === activeId
                  ? 'bg-gradient-to-b from-white to-[#ececec] border-[#9f9f9f] text-[#222]'
                  : 'bg-gradient-to-b from-[#f3f3f3] to-[#dddddd] border-[#b9b9b9] text-[#555]'
              }`}
              title={tab.pages[tab.index].title}
            >
              <span className="truncate">{tab.pages[tab.index].title || 'New Tab'}</span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch({ type: 'close', id: tab.id });
                  }}
                  className="w-4 h-4 rounded text-[11px] leading-none flex items-center justify-center hover:bg-[#d8d8d8]"
                  aria-label="Close tab"
                >
                  x
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div
        className="border-b border-[#a7a7a7] px-2 py-1"
        style={toolbar}
      >
        <div className="flex items-center gap-2">
          <button
            aria-label="Back"
            onClick={() => dispatch({ type: 'move', by: -1 })}
            disabled={!canGoBack}
            className={historyButton(canGoBack)}
          >
            ‹
          </button>
          <button
            aria-label="Forward"
            onClick={() => dispatch({ type: 'move', by: 1 })}
            disabled={!canGoForward}
            className={historyButton(canGoForward)}
          >
            ›
          </button>

          <form onSubmit={e => { e.preventDefault(); navigateToUrl(urlInputRef.current!.value); }} className="flex-1 flex items-center">
            <input
              ref={urlInputRef}
              type="text"
              key={frameKey}
              defaultValue={displayUrl(currentUrl)}
              className="flex-1 px-3 py-[5px] border border-[#9c9c9c] rounded-[16px] bg-white text-[13px] font-mono text-black shadow-[inset_0_1px_0_0_#ffffff,inset_0_0_6px_rgba(0,0,0,0.05)]"
              placeholder="Search or enter URL"
              spellCheck={false}
            />
            <button
              type="submit"
              className="ml-2 px-3 py-[5px] bg-gradient-to-b from-[#fafafa] to-[#e0e0e0] border border-[#999] rounded text-[13px] hover:from-[#f4f4f4] hover:to-[#dcdcdc] active:from-[#d8d8d8] active:to-[#c8c8c8]"
            >
              Go
            </button>
            <button
              type="button"
              onClick={() => createNewTab('https://www.bing.com')}
              className="ml-2 px-3 py-[5px] bg-gradient-to-b from-[#fafafa] to-[#e0e0e0] border border-[#999] rounded text-[13px] hover:from-[#f4f4f4] hover:to-[#dcdcdc] active:from-[#d8d8d8] active:to-[#c8c8c8]"
              aria-label="Open new tab"
              title="Open new Bing tab"
            >
              +
            </button>
          </form>
        </div>
      </div>

      <div
        className="border-b border-[#a7a7a7] px-2 py-[4px]"
        style={toolbar}
      >
        <div className="flex items-center gap-2 overflow-x-auto">
          {defaultBookmarks.map(({ url, barTitle, Icon }) => (
            <button
              key={url}
              onClick={() => navigateToUrl(url)}
              className="flex items-center gap-2 px-2 py-[3px] rounded border border-[#bdbdbd] bg-gradient-to-b from-white to-[#ececec] shadow-[inset_0_1px_0_0_#ffffff] hover:from-[#fafafa] hover:to-[#e6e6e6] active:from-[#e8e8e8] active:to-[#d8d8d8] text-[12px] text-[#333] whitespace-nowrap"
              title={barTitle}
            >
              <Icon className="w-3.5 h-3.5 text-[#666]" />
              <span>{barTitle}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 bg-white overflow-hidden relative">
        {currentUrl === blank ? (
          <div className="w-full h-full flex items-center justify-center bg-white">
            <div className="text-center">
              <h2 className="text-xl text-[#333] mb-4">New Tab</h2>
              <p className="text-[#666] mb-8">Enter a URL to browse the web</p>

              <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
                {bookmarks.slice(0, 6).map((bookmark, index) => (
                  <button
                    key={index}
                    onClick={() => navigateToUrl(bookmark.url)}
                    className="flex items-center p-3 bg-[#f8f8f8] hover:bg-[#f0f0f0] rounded border text-left"
                  >
                    {bookmark.favicon && (
                      <Image unoptimized width={20} height={20} src={bookmark.favicon} alt="" className="w-5 h-5 mr-3" />
                    )}
                    <div>
                      <div className="font-medium text-sm text-[#333]">{bookmark.title}</div>
                      <div className="text-xs text-[#666]">{displayUrl(bookmark.url)}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <iframe
              ref={iframeRef}
              key={frameKey + ':' + attempt}
              src={`/api/proxy?url=${encodeURIComponent(currentUrl)}`}
              className="w-full h-full border-0"
              title="Web Content"
              onLoad={() => setLoaded(frameKey)}
              onError={() => setFailed(true)}
              // Disallow top navigation to prevent frame-busting redirects
              sandbox="allow-scripts allow-forms allow-popups allow-pointer-lock allow-modals"
              allow="geolocation; microphone; camera; midi; accelerometer; gyroscope; payment; encrypted-media; usb"
            />
            {isLoading && (
              <div className="absolute top-0 left-0 right-0 h-1 bg-[#4A90E2] animate-pulse"></div>
            )}
          </>
        )}
      </div>

      <div className="bg-gradient-to-b from-[#e8e8e8] to-[#d4d4d4] border-t border-[#999] px-3 py-1">
        <div className="flex items-center justify-between text-xs text-[#333]">
          <span>
            {failed ? 'Failed to load' : isLoading ? 'Loading...' : 'Done'}
          </span>
          <span>
            {tabs.length} tab{tabs.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>
    </div>
  );
}
