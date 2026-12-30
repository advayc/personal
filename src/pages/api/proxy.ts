import type { NextApiRequest, NextApiResponse } from 'next';

const searchOrigins = [
  'https://www.bing.com', 'https://bing.com', 'http://www.bing.com', 'http://bing.com',
  'https://www.google.com', 'https://google.com', 'http://www.google.com', 'http://google.com',
];
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function upstreamUrl(url: URL | null) {
  if (!url || url.username || url.password || !['http:', 'https:'].includes(url.protocol)) return;
  const origin = searchOrigins.find(candidate => candidate === url.origin);
  if (!origin) return;

  // A pathname starting with // must remain a path on the selected origin.
  const upstream = new URL(origin);
  upstream.pathname = url.pathname;
  upstream.search = url.search;
  return upstream;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const isRead = req.method === 'GET' || req.method === 'HEAD';
  if (isRead && res.destroyed) return;

  const rawTarget = req.query.url;
  if (Array.isArray(rawTarget)) {
    res.status(400).json({ error: 'url param must be a single string' });
    return;
  }
  let target: string | undefined = rawTarget;

  if (target) {
    // Older links encoded the whole URL more than once. Leave escapes inside it intact.
    for (let i = 0; i < 4 && !/^https?:\/\//i.test(target); i++) {
      try {
        const decoded = decodeURIComponent(target);
        if (decoded === target) break;
        target = decoded;
      } catch {
        break;
      }
    }
    target = target.replace(/&(amp|lt|gt|quot|apos);/gi, (_, name: string) => entities[name.toLowerCase()]);
  }

  if (!target) {
    res.status(400).json({ error: 'Missing url param' });
    return;
  }

  const requested = URL.parse(target);
  if (!requested) {
    return res.status(400).json({ error: 'Invalid target URL' });
  }
  if (requested.protocol !== 'http:' && requested.protocol !== 'https:') {
    return res.status(400).json({ error: 'Only HTTP(S) URLs are allowed' });
  }

  if (requested.hostname === 'analytics.google.com') {
    res.setHeader('Content-Type', 'image/gif');
    res.send(Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'));
    return;
  }

  let parsedTarget = upstreamUrl(requested);
  if (!parsedTarget) {
    return res.status(400).json({ error: 'Target host is not allowed' });
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Frame-Options', 'ALLOWALL');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', 'frame-ancestors *');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // The incoming request can finish long before the client receives a response.
  const controller = isRead ? new AbortController() : undefined;
  const signal = controller?.signal;
  const cancelRead = () => {
    if (!res.writableFinished) controller?.abort();
  };
  if (isRead) res.once('close', cancelRead);

  try {
    const headers: HeadersInit = {
      'User-Agent':
        req.headers['user-agent'] ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122 Safari/537.36',
      'Accept-Encoding': 'identity',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'cross-site',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
    };
    // Only pass representation preferences. Site credentials belong to this origin.
    for (const key of ['accept', 'accept-language', 'content-type', 'dnt', 'range']) {
      const value = req.headers[key];
      if (typeof value === 'string') headers[key] = value;
    }

    if (parsedTarget.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|ico|woff|woff2|ttf|eot|otf)$/i)) {
      headers.accept = 'image/*, */*';
    }

    const init: RequestInit = {
      headers,
      signal,
      method: req.method,
      body: isRead ? undefined : JSON.stringify(req.body),
      redirect: 'manual',
    };
    let response: Response;
    for (let hops = 0; ; hops++) {
      response = await fetch(parsedTarget.href, init);
      if (signal?.aborted) return;
      if (![301, 302, 303, 307, 308].includes(response.status)) break;

      await response.body?.cancel();
      const location = response.headers.get('location');
      const next: URL | undefined = location ? upstreamUrl(URL.parse(location, parsedTarget)) : undefined;
      if (!next || hops >= 5) {
        return res.status(502).json({ error: 'Unexpected upstream redirect' });
      }
      if ((response.status === 303 && init.method !== 'GET' && init.method !== 'HEAD') ||
          ((response.status === 301 || response.status === 302) && init.method === 'POST')) {
        init.method = 'GET';
        delete init.body;
        delete headers['content-type'];
      }
      parsedTarget = next;
      target = next.href;
    }

    if (!response.ok) {
      // The error and fallback responses below never use the upstream body.
      if (isRead) void response.body?.cancel().catch(() => {});
      console.error(`Fetch failed for ${target}: ${response.status} ${response.statusText}`);
      
      if ([401, 403, 404].includes(response.status)) {
        const ext = parsedTarget.pathname.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
        if (ext === 'js' || ext === 'css') {
          const mime = ext === 'js' ? 'application/javascript' : 'text/css';
          res.setHeader('Content-Type', `${mime}; charset=utf-8`);
          return res.send('/* Resource not available */');
        }
        if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'ico'].includes(ext)) {
          res.setHeader('Content-Type', 'image/png');
          return res.send(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64'));
        }
        if (ext && ['woff', 'woff2', 'ttf', 'eot', 'otf'].includes(ext)) {
          res.setHeader('Content-Type', 'font/woff2');
          return res.send(Buffer.alloc(0));
        }
        if (ext === 'json' || ext === 'xml') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.send('{}');
        }
      }

      res.status(response.status).json({ 
        error: `Fetch failed: ${response.status} ${response.statusText}`,
        url: target
      });
      return;
    }

    const skipHeaders = [
      'x-frame-options', 
      'set-cookie',
      'content-security-policy', 
      'content-encoding',
      'access-control-allow-origin',
      'access-control-allow-methods',
      'access-control-allow-headers',
      'x-content-type-options',
      'referrer-policy',
      'permissions-policy',
      'cross-origin-embedder-policy',
      'cross-origin-opener-policy',
      'cross-origin-resource-policy'
    ];
    
    response.headers.forEach((value, key) => {
      if (!skipHeaders.includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });

    const contentType = response.headers.get('content-type') || '';
    const lowerCT = contentType.toLowerCase();
    const isHTML = lowerCT.includes('text/html');
    const isCSS = lowerCT.includes('text/css');
    const isJS = lowerCT.includes('application/javascript') || lowerCT.includes('text/javascript');

    if (isHTML) {
      let body = await response.text();
      if (signal?.aborted) return;
      
      const targetDomain = parsedTarget.origin;
      body = body.replace(
        new RegExp(`(href|src)=["']${targetDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^"']*)["']`, 'gi'),
        (_match, attr, path) => {
          try {
            const fullUrl = targetDomain + path;
            const proxied = `/api/proxy?url=${encodeURIComponent(fullUrl)}`;
            return `${attr}="${proxied}"`;
          } catch (e) {
            return _match;
          }
        }
      );

      body = body.replace(
        /(href|src)=["'](\/\/[^"']+)["']/gi,
        (_match, attr, restWithSlashes) => {
          try {
            const fullUrl = `https://${restWithSlashes.replace(/^\/\//, '')}`;
            const proxied = `/api/proxy?url=${encodeURIComponent(fullUrl)}`;
            return `${attr}="${proxied}"`;
          } catch (e) {
            return _match;
          }
        }
      );

      function rewriteRelative(match: string, attr: string, relative: string) {
        try {
          const url = new URL(relative, parsedTarget);
          return `${attr}="/api/proxy?url=${encodeURIComponent(url.href)}"`;
        } catch {
          return match;
        }
      }

      body = body.replace(
        /(href|src)=["'](?!https?:\/\/|data:|\/api\/proxy)([^"']+)["']/gi,
        rewriteRelative
      );

      body = body.replace(
        /(srcset)=["']([^"']+)["']/gi,
        (_m, attr, value) => {
          try {
            const rewritten = value
              .split(',')
              .map((part: string) => {
                const trimmed = part.trim();
                const [u, descriptor] = trimmed.split(/\s+/, 2);
                if (/^(https?:\/\/|data:|\/api\/proxy)/i.test(u)) return trimmed;
                const absoluteUrl = new URL(u, target).toString();
                const proxied = `/api/proxy?url=${encodeURIComponent(absoluteUrl)}`;
                return descriptor ? `${proxied} ${descriptor}` : proxied;
              })
              .join(', ');
            return `${attr}="${rewritten}"`;
          } catch {
            return `${attr}="${value}"`;
          }
        }
      );

      body = body.replace(
        /(action)=["'](?!https?:\/\/|data:|\/api\/proxy)([^"']+)["']/gi,
        rewriteRelative
      );

      body = body.replace(
        /<script\b[^>]*\bonload\s*=\s*["'][^"']*["'][^>]*>.*?<\/script>/gi, 
        ''
      );

      body = body.replace(
        /history\.(pushState|replaceState|back|forward)/gi, 
        '/* removed history manipulation */'
      );

      body = body.replace(
        /(if\s*\(\s*self\s*!=\s*top\s*\)|if\s*\(\s*top\s*!=\s*self\s*\)|if\s*\(\s*window\s*!=\s*top\s*\)|if\s*\(\s*top\s*!=\s*window\s*\))[^}]*}/gi,
        '/* removed frame busting */'
      );

      body = body.replace(
        /(top\.location\s*=|top\.location\.href\s*=|window\.top\.location\s*=)/gi,
        '/* removed frame busting redirect */'
      );

      body = body.replace(
        /<meta[^>]*http-equiv\s*=\s*["']X-Frame-Options["'][^>]*>/gi,
        ''
      );

      body = body.replace(/\s+integrity=["'][^"']+["']/gi, '');
      body = body.replace(/\starget=["']_(?:blank|new)["']/gi, ' target="_self"');

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(body);
    } else if (isCSS) {
      const cssText = await response.text();
      if (signal?.aborted) return;
      const targetDomain = parsedTarget.origin;
      
      let rewritten = cssText.replace(
        new RegExp(`url\\(["']?${targetDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^"']*)["']?\\)`, 'gi'),
        (_match, path) => {
          try {
            const fullUrl = targetDomain + path;
            const proxied = `/api/proxy?url=${encodeURIComponent(fullUrl)}`;
            return `url("${proxied}")`;
          } catch (e) {
            return _match;
          }
        }
      );
      
      rewritten = rewritten.replace(
        /(url\(["']?)(?!https?:\/\/|data:|\/api\/proxy)(.*?)(["']?\))/gi,
        (match, prefix, relUrl, suffix) => {
          try {
            const cleanUrl = relUrl.replace(/["']/g, '');
            const absoluteUrl = new URL(cleanUrl, target).toString();
            const proxied = `/api/proxy?url=${encodeURIComponent(absoluteUrl)}`;
            return `${prefix}${proxied}${suffix}`;
          } catch (e) {
            return match;
          }
        }
      );
      res.setHeader('Content-Type', contentType);
      res.send(rewritten);
    } else if (isJS) {
      const js = await response.text();
      if (signal?.aborted) return;
      res.setHeader('Content-Type', contentType);
      res.send(js);
    } else {
      try {
        const isBinaryFile = /\.(jpg|jpeg|png|gif|webp|svg|ico|woff|woff2|ttf|eot|otf|pdf|zip)$/i.test(target) || 
                            contentType.includes('image/') || 
                            contentType.includes('font/') || 
                            contentType.includes('application/font') ||
                            contentType.includes('application/octet-stream');

        res.setHeader('Content-Type', contentType);
        if (isBinaryFile) {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        }
        const arrayBuffer = await response.arrayBuffer();
        if (signal?.aborted) return;
        res.send(Buffer.from(arrayBuffer));
      } catch (err: any) {
        if (signal?.aborted) return;
        console.error('Error streaming response:', err);
        res.status(500).json({ error: `Error processing response: ${err.message || 'Unknown error'}` });
      }
    }
  } catch (err: any) {
    if (signal?.aborted) return;
    console.error('Proxy error:', {
      message: err.message,
      code: err.code,
      cause: err.cause,
      target: target,
      userAgent: req.headers['user-agent']
    });
    
    let errorMessage = 'Unknown error';
    if (err.code === 'UND_ERR_INVALID_ARG') {
      errorMessage = 'Invalid request parameters';
    } else if (err.name === 'TypeError' && err.message.includes('fetch failed')) {
      errorMessage = 'Network request failed - the target site may be unreachable';
    } else if (err.message) {
      errorMessage = err.message;
    }
    
    res.status(500).json({ 
      error: `Proxy fetch failed: ${errorMessage}`,
      details: process.env.NODE_ENV === 'development' ? {
        code: err.code,
        cause: err.cause?.message,
        target: target
      } : undefined
    });
  } finally {
    if (isRead) res.off('close', cancelRead);
  }
}
