import assert from "node:assert/strict";
import { clickMarker, landingCampaignEvidence, landingReferrerEvidence, referringDomain } from "../src/lib/visits/shared.ts";
import { sourceOf } from "../src/lib/visits/source.ts";

const site = "advayc.ca";

for (const host of ["advay.ca", "www.advay.ca", "advayc.ca", "www.advayc.ca", "advayc.vercel.app"]) {
  assert.deepEqual(landingReferrerEvidence(`https://${host}/writing?token=private`, site), {
    internal: true,
    previousPath: "/writing",
  });
  assert.equal(referringDomain(host, site), null);
}
assert.deepEqual(landingReferrerEvidence("https://portfolio-git-local.vercel.app/projects", "portfolio-git-local.vercel.app"), {
  internal: true,
  previousPath: "/projects",
});

for (const host of ["clubs.advay.ca", "www.sitemaker.advay.ca", "api.demos.advayc.ca"]) {
  const evidence = landingReferrerEvidence(`https://${host}/account?token=private#notes`, site);
  assert.deepEqual(evidence, { referrer: host, referrerPath: null });
  assert.equal(referringDomain(evidence.referrer, site), host);
  assert.equal(sourceOf(evidence).key, "related");
}

for (const host of ["clubs.advay.ca.example.com", "notadvay.ca", "clubs.advayc.com", "advayc.vercel.app.example.org"]) {
  const evidence = landingReferrerEvidence(`https://${host}/`, site);
  assert.equal(evidence.referrer, host);
  assert.equal(sourceOf(evidence).key, "other");
}
assert.equal(referringDomain("WWW.Google.Co.Nz.", site), "www.google.co.nz");
for (const malformed of ["example\n.com", "example.com\n", "example.com..", "https://example.com", "example.com/private"]) {
  assert.equal(referringDomain(malformed, site), null);
}

for (const [host, key] of [
  ["www.google.com", "google"], ["google.ca", "google"], ["www.google.co.nz", "google"],
  ["google.com.mx", "google"], ["google.co.za", "google"], ["google.ng", "google"],
  ["google.com.ng", "google"], ["mail.google.com", "gmail"], ["news.google.com", "googlenews"],
  ["scholar.google.co.nz", "scholar"], ["gemini.google", "gemini"], ["drive.google.com", "googledrive"],
  ["docs.google.com", "googledocs"], ["maps.app.goo.gl", "googlemaps"], ["maps.google.com", "googlemaps"],
  ["google.example.org", "other"], ["google.com.example.org", "other"], ["preview.google.com", "other"],
  ["news.google.com.example.org", "other"], ["www.mail.google.com", "other"],
  ["www.www.google.com", "other"], ["scholar.google.example.org", "other"],
]) {
  const evidence = landingReferrerEvidence(`https://${host}/private/path?query=private`, site);
  assert.deepEqual(evidence, { referrer: host, referrerPath: null });
  assert.equal(sourceOf(evidence).key, key, host);
}

for (const [id, key] of [
  ["com.instagram.android", "instagram"],
  ["com.google.android.googlequicksearchbox", "google"],
  ["com.google.android.apps.bard", "gemini"],
  ["com.google.android.gm", "gmail"],
  ["com.example.Custom_app", "other"],
  ["foo.github.com", "other"],
  ["project.advay.ca", "other"],
]) {
  const appReferrer = `android-app://${id}`;
  const evidence = landingReferrerEvidence(`${appReferrer}/https/www.example.org/private?token=private#notes`, site);
  assert.deepEqual(evidence, { referrer: appReferrer });
  assert.equal(referringDomain(evidence.referrer, site), appReferrer);
  assert.equal(sourceOf(evidence).key, key, id);
}
assert.deepEqual(landingReferrerEvidence("android-app://account@com.instagram.android/", site), {});
assert.deepEqual(landingReferrerEvidence("android-app://com.instagram.android:80/", site), {});
assert.deepEqual(landingReferrerEvidence("android-app://com.2invalid/", site), {});
assert.deepEqual(landingReferrerEvidence("file:///private/path", site), {});
assert.equal(referringDomain("android-app://com.instagram.android/path", site), null);
assert.equal(referringDomain("android-app://com.instagram.android\n", site), null);
assert.equal(sourceOf(landingReferrerEvidence("https://com.instagram.android/", site)).key, "other");
assert.equal(sourceOf({ referrer: "com.instagram.android" }).key, "other");

assert.deepEqual(landingReferrerEvidence("https://www.linkedin.com/in/example?token=private#notes", site), {
  referrer: "www.linkedin.com",
  referrerPath: "/in/example",
});
assert.equal(sourceOf({ utmSource: "google" }).label, "google (link tag)");
assert.equal(sourceOf({ referrer: "workspace.google.com", utmSource: "google" }).label, "workspace.google.com");

for (const [url, key, path] of [
  ["https://old.reddit.com/r/programming/comments/abc123/portfolio/?utm_source=private", "reddit", "/r/programming/comments/abc123/portfolio/"],
  ["https://bsky.app/profile/example.bsky.social/post/abcdef#hidden", "bluesky", "/profile/example.bsky.social/post/abcdef"],
  ["https://www.tiktok.com/@author/video/12345678?token=private", "tiktok", "/@author/video/12345678"],
  ["https://youtu.be/dQw4w9WgXcQ?si=private", "youtube", "/dQw4w9WgXcQ"],
  ["https://www.youtube.com/shorts/dQw4w9WgXcQ?si=private", "youtube", "/shorts/dQw4w9WgXcQ"],
  ["https://mail.yahoo.com/d/folders/1/messages/session-private", "yahoo-mail", null],
  ["https://search.yahoo.com/search?p=private", "yahoo-search", null],
  ["https://www.youtube.com/watch?v=private", "youtube", null],
  ["https://www.reddit.com/message/inbox/", "reddit", null],
  ["https://www.tiktok.com.example.org/@author/video/12345678", "other", null],
]) {
  const referrer = landingReferrerEvidence(url, site);
  assert.equal(referrer.referrerPath, path, url);
  assert.equal(sourceOf(referrer).key, key, url);
  assert.equal(sourceOf(referrer).evidence, "document");
}

assert.deepEqual(landingReferrerEvidence("https://private-user@example.com/private", site), {});
assert.equal(sourceOf({ referrer: "github.com", referrerVia: "request" }).evidence, "request");
assert.equal(sourceOf({ referrer: "android-app://com.openai.chatgpt" }).key, "chatgpt");
assert.equal(sourceOf({ referrer: "android-app://com.reddit.frontpage" }).evidence, "android");
assert.equal(sourceOf({ agent: "[FBAN/MessengerForiOS;FBAV/123.4;]" }).evidence, "app");
assert.equal(sourceOf({ agent: "[FBAN/MessengerForiOS;FBAV/123.4;]" }).key, "messenger");
assert.equal(sourceOf({ agent: "[FB_IAB/FB4A;FBAV/123.4;]" }).key, "facebook");
assert.equal(sourceOf({}).evidence, "missing");
assert.equal(sourceOf({ internal: true, utmSource: "linkedin" }).evidence, "internal");

const campaign = landingCampaignEvidence(new URLSearchParams("utm_source=linkedin&utm_medium=social&gclid=some-click-id&ref=%2Fprivate"));
assert.deepEqual(campaign, { utmSource: "linkedin", utmMedium: "social", refTag: null, clickMarker: "gclid" });
assert.equal(sourceOf(campaign).evidence, "link");
assert.equal(sourceOf({ ...campaign, referrer: "github.com" }).key, "github");
assert.equal(sourceOf({ clickMarker: "fbclid" }).label, "tagged link (source unknown)");
assert.equal(sourceOf({ utmMedium: "email" }).label, "tagged link (source unknown)");
assert.equal(landingCampaignEvidence(new URLSearchParams("gclid=one&msclkid=two")).clickMarker, null);
assert.equal(landingCampaignEvidence(new URLSearchParams("fbclid=")).clickMarker, null);
assert.equal(clickMarker("some-click-id"), null);

console.log("PASS: referral provenance, portfolio aliases, source host and app detection, sanitized public paths, and campaign evidence.");
