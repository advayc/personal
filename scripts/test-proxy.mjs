import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, get } from "node:http";
import { buffer } from "node:stream/consumers";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { apiResolver } from "next/dist/server/api-utils/node/api-resolver.js";
import handler from "../src/pages/api/proxy.ts";

const payload = Buffer.alloc(512 * 1024, 0xab);
const prefix = payload.subarray(0, 16 * 1024);
const timeout = { timeout: 5000 };

async function listen(t) {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return server;
}

// Leave the upstream paused until the test explicitly writes headers or body.
async function start(t, type = "image/jpeg", method = "GET", options = {}) {
  const proxy = await listen(t);
  const origin = await listen(t);
  const url = options.target ?? (type === "image/jpeg" ? "https://www.bing.com/photo.jpg" : "https://www.bing.com/page");
  const fetch = globalThis.fetch;
  const forwarded = t.mock.method(globalThis, "fetch", (_, init) =>
    fetch(`http://127.0.0.1:${origin.address().port}`, init));
  const errors = t.mock.method(console, "error", () => {});

  const client = get(`http://127.0.0.1:${proxy.address().port}/api/proxy`, { method, agent: false, headers: options.headers });
  const [req, res] = await once(proxy, "request");
  const end = t.mock.method(res, "end");
  const listeners = res.listeners("close");
  const handled = apiResolver(req, res, { url: options.encoded ? encodeURIComponent(url) : url }, { default: handler }, { dev: false }, true, false, "/api/proxy")
    .then(() => res.listeners("close"));
  t.after(async () => assert.deepEqual(await handled, listeners, "proxy must remove its close listener"));

  const [request, upstream] = await once(origin, "request");
  const { arguments: [target, { signal }], result: fetched } = forwarded.mock.calls[0];
  assert.ok(req.readableEnded, "Next has finished reading the incoming request");
  assert.equal(target, url);
  assert.equal(request.method, method);
  const closed = once(upstream, "close");
  upstream.setHeader("Content-Type", type);
  upstream.setHeader("Content-Length", payload.length);

  async function beginBody() {
    upstream.write(prefix);
    assert.ok((await fetched).bodyUsed, "the handler is reading the body");
  }

  async function disconnect() {
    t.mock.method(console, "warn", () => {}); // Next warns about deliberately unanswered requests in dev.
    client.on("error", () => {}); // Intentional reset.
    client.destroy();
    await once(res, "close");
    assert.ok(signal?.aborted);
    await Promise.all([handled, closed]);
    assert.equal(upstream.writableFinished, false);
    assert.equal(end.mock.callCount(), 0);
    assert.equal(errors.mock.callCount(), 0);
  }

  async function receive() {
    const [response] = await once(client, "response");
    const body = await buffer(response);
    assert.equal(end.mock.callCount(), 1);
    assert.ok(!signal?.aborted);
    return { status: response.statusCode, headers: response.headers, body };
  }

  return { request, upstream, beginBody, disconnect, receive, errors, closed, fetched, url };
}

for (const method of ["GET", "HEAD"]) {
  test(`an abandoned ${method} stops before upstream headers`, timeout, async (t) => {
    const { disconnect } = await start(t, "image/jpeg", method);
    await disconnect();
  });
}

for (const type of ["image/jpeg", "text/html", "text/css", "application/javascript", "text/plain"]) {
  test(`abandoning ${type} stops the upstream body without a late response`, timeout, async (t) => {
    const { beginBody, disconnect } = await start(t, type);
    await beginBody();
    await disconnect();
  });
}

test("a slow upstream still delivers the complete image after the incoming request ends", timeout, async (t) => {
  const { beginBody, upstream, receive } = await start(t);
  await beginBody();
  upstream.end(payload.subarray(prefix.length));
  const { status, headers, body } = await receive();
  assert.equal(status, 200);
  assert.equal(headers["cache-control"], "public, max-age=86400");
  assert.deepEqual(body, payload);
});

test("a connected HEAD still returns the image headers without a body", timeout, async (t) => {
  const { upstream, receive } = await start(t, "image/jpeg", "HEAD");
  upstream.end();
  const { status, headers, body } = await receive();
  assert.equal(status, 200);
  assert.equal(headers["content-type"], "image/jpeg");
  assert.equal(body.length, 0);
});

for (const type of ["image/jpeg", "text/html"]) {
  test(`an upstream disconnect while reading ${type} still returns a 500`, timeout, async (t) => {
    const { beginBody, upstream, receive, errors } = await start(t, type);
    await beginBody();
    upstream.destroy();
    const { status, body } = await receive();
    assert.equal(status, 500);
    assert.match(JSON.parse(body).error, type === "image/jpeg" ? /^Error processing response:/ : /^Proxy fetch failed:/);
    assert.equal(errors.mock.callCount(), 1);
  });

  test(`a 404 for ${type} releases the unread upstream body and keeps the fallback`, timeout, async (t) => {
    const path = type === "image/jpeg" ? "/photo.jpg?v=1" : "/page?q=photo.jpg";
    const { upstream, receive, closed, fetched, url } = await start(t, type, "GET", { target: "https://www.bing.com" + path });
    upstream.statusCode = 404;
    upstream.write(prefix);
    const { status, headers, body } = await receive();
    if (type === "image/jpeg") {
      assert.equal(status, 200);
      assert.equal(headers["content-type"], "image/png");
      // The single RGBA pixel must be transparent, independent of the compressed bytes.
      assert.deepEqual([body.readUInt32BE(16), body.readUInt32BE(20), body[24], body[25]], [1, 1, 8, 6]);
      const dataOffset = body.indexOf("IDAT") + 4;
      const scanline = inflateSync(body.subarray(dataOffset, dataOffset + body.readUInt32BE(dataOffset - 8)));
      assert.equal(scanline[4], 0);
    } else {
      assert.equal(status, 404);
      assert.deepEqual(JSON.parse(body), { error: "Fetch failed: 404 Not Found", url });
    }
    assert.ok((await fetched).bodyUsed);
    await closed;
    assert.equal(upstream.writableFinished, false);
  });
}

test("archive HTML keeps destination escapes and site credentials stay local", timeout, async (t) => {
  const { request, upstream, receive } = await start(t, "text/html", "GET", {
    target: "https://www.bing.com/search?q=red%26blue%3Dval%23tag%2Ffoo",
    headers: {
      cookie: "session=local", authorization: "Bearer local", "x-forwarded-for": "192.0.2.1",
      "accept-language": "fr-CA", referer: "https://example.org/private",
    },
  });
  for (const name of ["cookie", "authorization", "x-forwarded-for", "referer"]) {
    assert.equal(request.headers[name], undefined, name);
  }
  assert.equal(request.headers["accept-language"], "fr-CA");
  upstream.setHeader("Set-Cookie", "upstream=1");
  const html = '<head><title>Example</title></head><a href="/next">Next</a>' +
    '<source srcset="https://images.example/photo?srcset=" type="image/webp">' +
    '<img srcset="/photo?action=" alt="hi"><source srcset="/a 1x, /b 2x"><form action="/submit"></form>';
  upstream.setHeader("Content-Length", Buffer.byteLength(html));
  upstream.end(html);
  const { status, headers, body } = await receive();
  assert.equal(status, 200);
  assert.equal(headers["set-cookie"], undefined);
  const proxied = path => "/api/proxy?url=" + encodeURIComponent("https://www.bing.com" + path);
  assert.equal(body.toString(), '<head><title>Example</title></head><a href="' + proxied("/next") + '">Next</a>' +
    '<source srcset="https://images.example/photo?srcset=" type="image/webp">' +
    `<img srcset="${proxied("/photo?action=")}" alt="hi"><source srcset="${proxied("/a")} 1x, ${proxied("/b")} 2x">` +
    `<form action="${proxied("/submit")}"></form>`);
});

test("an extra outer encoding leaves search separators inside the query", timeout, async (t) => {
  const { upstream, receive } = await start(t, "text/plain", "GET", {
    target: "https://www.bing.com/search?q=a%2Bb%26c", encoded: true,
  });
  upstream.end(payload);
  assert.equal((await receive()).status, 200);
});

async function requestProxy(t, url, ...responses) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    requests.push([String(input), init.redirect]);
    return responses.shift() ?? new Response("ok");
  });
  const proxy = await listen(t);
  proxy.on("request", (req, res) => apiResolver(req, res, { url }, { default: handler }, {}, true, false, "/api/proxy"));
  const [response] = await once(get(`http://127.0.0.1:${proxy.address().port}/api/proxy`), "response");
  return { requests, status: response.statusCode, body: (await buffer(response)).toString() };
}

test("HTML entities are decoded once without reinterpreting path or query escapes", timeout, async (t) => {
  const { requests, status } = await requestProxy(t, "https://www.bing.com//a.example/search?q=&amp;lt;&AMP;v=a%26b%2Bc");
  assert.equal(status, 200);
  assert.equal(requests[0][0], "https://www.bing.com//a.example/search?q=&lt;&v=a%26b%2Bc");
});

for (const target of ["https://www.google.com:8443/", "https://user@bing.com/", "https://other.bing.com/", "https://bing.com.example/"]) {
  test(`the proxy rejects ${target} before fetch`, timeout, async (t) => {
    const { requests, status } = await requestProxy(t, target);
    assert.equal(status, 400);
    assert.deepEqual(requests, []);
  });
}

test("redirects are checked at every hop before another request is made", timeout, async (t) => {
  const { requests, status } = await requestProxy(t, "http://google.com/",
    Response.redirect("https://www.google.com/search"),
    new Response(null, { status: 302, headers: { location: "//example.invalid/" } }));
  assert.equal(status, 502);
  assert.deepEqual(requests, [["http://google.com/", "manual"], ["https://www.google.com/search", "manual"]]);
});

test("the proxy stops after five redirects even on an allowed origin", timeout, async (t) => {
  const url = "https://www.bing.com/";
  const { requests, status } = await requestProxy(t, url, ...Array.from({ length: 6 }, () => Response.redirect(url)));
  assert.equal(status, 502);
  assert.equal(requests.length, 6);
});

test("an allowed relative redirect supplies the base for rewritten links", timeout, async (t) => {
  const { status, body } = await requestProxy(t, "https://www.bing.com/",
    new Response(null, { status: 302, headers: { location: "/docs/page" } }),
    new Response('<a href="next">Next</a>', { headers: { "Content-Type": "text/html" } }));
  assert.equal(status, 200);
  assert.equal(body, `<a href="/api/proxy?url=${encodeURIComponent("https://www.bing.com/docs/next")}">Next</a>`);
});
