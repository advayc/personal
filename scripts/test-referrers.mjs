import assert from "node:assert/strict";
import { landingReferrerEvidence, referringDomain } from "../src/lib/visits/shared.ts";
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

console.log("PASS: portfolio aliases, related domains, regional Google hosts and products, Android referrers and sanitization.");
