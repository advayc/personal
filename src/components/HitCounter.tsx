import React, { useEffect, useState } from 'react';
import { browserOptsOut } from '@/lib/visits/shared';

interface HitCounterProps {
  id: string;
  className?: string;
  variant?: 'default' | 'hero';
  fontFamily?: string;
}

const READ_CACHE_MS = 15_000;
const recentHits = new Map<string, { hits: number; expiresAt: number }>();
const inflight = new Map<string, { increment: boolean; request: Promise<number | null> }>();

async function resolveHits(id: string, increment: boolean): Promise<number | null> {
  const pending = inflight.get(id);
  if (pending && (pending.increment || !increment)) {
    const hits = await pending.request;
    return hits === null && pending.increment && !increment ? resolveHits(id, false) : hits;
  }

  const cached = recentHits.get(id);
  if (!increment && cached && cached.expiresAt > Date.now()) return cached.hits;
  if (increment) recentHits.delete(id);

  const request = (async () => {
    try {
      const endpoint = increment ? `/api/hit?id=${encodeURIComponent(id)}` : `/api/count?id=${encodeURIComponent(id)}`;
      const res = await fetch(endpoint, {
        method: increment ? 'POST' : 'GET',
        cache: 'no-store',
        keepalive: increment,
      });
      if (!res.ok || res.status === 204) return null;
      const { hits }: { hits?: unknown } = await res.json();
      return typeof hits === 'number' && Number.isSafeInteger(hits) && hits >= 0 ? hits : null;
    } catch {
      return null;
    }
  })().then((hits) => {
    if (inflight.get(id)?.request === request) {
      inflight.delete(id);
      if (hits !== null) recentHits.set(id, { hits, expiresAt: Date.now() + READ_CACHE_MS });
    }
    return hits;
  });

  inflight.set(id, { increment, request });
  return request;
}

function reserveSessionHit(id: string) {
  try {
    const key = `hit-recorded-${id}`;
    if (sessionStorage.getItem(key)) return false;
    // A response can be lost after the upstream increment succeeds. Do not retry a write in this tab session.
    sessionStorage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}

const HitCounter: React.FC<HitCounterProps> = ({ id, className = '', variant = 'default', fontFamily }) => {
  const [result, setResult] = useState<{ id: string; hits: number | null }>();
  const hits = result?.id === id ? result.hits : undefined;

  useEffect(() => {
    let cancelled = false;
    let started = false;
    let cancelScheduled: (() => void) | undefined;
    const page = document as Document & { prerendering?: boolean };
    const isVisible = () => page.visibilityState === 'visible' && !page.prerendering;

    async function load() {
      cancelScheduled = undefined;
      if (cancelled || started || !isVisible()) return;
      started = true;
      stopWaiting();

      const increment = process.env.NODE_ENV !== 'development'
        && !browserOptsOut() && !navigator.webdriver && reserveSessionHit(id);
      const first = await resolveHits(id, increment);
      const value = first ?? (increment ? await resolveHits(id, false) : null);
      if (!cancelled) setResult({ id, hits: value });
    }

    function schedule() {
      if (cancelled || started || cancelScheduled || !isVisible()) return;
      if (typeof window.requestIdleCallback === 'function') {
        const idleId = window.requestIdleCallback(() => { void load(); }, { timeout: 2000 });
        cancelScheduled = () => window.cancelIdleCallback(idleId);
      } else {
        const timeoutId = window.setTimeout(() => { void load(); }, 100);
        cancelScheduled = () => window.clearTimeout(timeoutId);
      }
    }

    function stopWaiting() {
      page.removeEventListener('visibilitychange', schedule);
      page.removeEventListener('prerenderingchange', schedule);
    }

    page.addEventListener('visibilitychange', schedule);
    page.addEventListener('prerenderingchange', schedule);
    schedule();
    return () => {
      cancelled = true;
      cancelScheduled?.();
      stopWaiting();
    };
  }, [id]);

  const count = hits === undefined ? '…' : hits === null ? '—' : hits.toLocaleString('en-US');
  const label = hits === undefined ? 'Loading visit count' : hits === null ? 'Visit count unavailable' : `Recorded visits: ${count}`;

  const hero = variant === 'hero';
  return (
    <div
      className={`select-none cursor-pointer items-center gap-2 ${hero
        ? 'flex justify-center mt-0 mx-auto w-fit text-base'
        : 'inline-flex text-xs font-mono tracking-wide'} ${className}`}
      aria-label={label}
      style={{ fontFamily }}
    >
      {hero && <span className="text-primary">visits —</span>}
      <span
        className={`tabular-nums transition duration-200 hover:underline ${hero ? 'font-bold' : 'font-semibold'}`}
        style={{
          color: 'var(--accent-color)',
          textDecorationColor: 'var(--accent-color)',
          textDecorationStyle: 'dotted',
          textUnderlineOffset: '3px',
        }}
      >
        {count}
      </span>
    </div>
  );
};

export default HitCounter;
