import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, get } from "node:http";
import { buffer } from "node:stream/consumers";
import test from "node:test";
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
async function start(t, type = "image/jpeg", method = "GET") {
  const proxy = await listen(t);
  const origin = await listen(t);
  const url = type === "image/jpeg" ? "https://www.bing.com/photo.jpg" : "https://www.bing.com/page";
  const fetch = globalThis.fetch;
  const forwarded = t.mock.method(globalThis, "fetch", (_, init) =>
    fetch(`http://127.0.0.1:${origin.address().port}`, init));
  const errors = t.mock.method(console, "error", () => {});

  const client = get(`http://127.0.0.1:${proxy.address().port}/api/proxy`, { method, agent: false });
  const [req, res] = await once(proxy, "request");
  const end = t.mock.method(res, "end");
  const listeners = res.listeners("close");
  const handled = apiResolver(req, res, { url }, { default: handler }, { dev: false }, true, false, "/api/proxy")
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

  return { upstream, beginBody, disconnect, receive, errors, closed, fetched, url };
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
    const { upstream, receive, closed, fetched, url } = await start(t, type);
    upstream.statusCode = 404;
    upstream.write(prefix);
    const { status, headers, body } = await receive();
    if (type === "image/jpeg") {
      assert.equal(status, 200);
      assert.equal(headers["content-type"], "image/png");
      assert.equal(body.toString("base64"), "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==");
    } else {
      assert.equal(status, 404);
      assert.deepEqual(JSON.parse(body), { error: "Fetch failed: 404 Not Found", url });
    }
    assert.ok((await fetched).bodyUsed);
    await closed;
    assert.equal(upstream.writableFinished, false);
  });
}
