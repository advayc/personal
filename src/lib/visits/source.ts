import { jobBoardSlug, type Visit } from "./shared.ts";

// Snapshot of https://www.google.com/supported_domains, excluding the leading '.google.'.
const GOOGLE_DOMAINS = new Set(`
  com ad ae com.af com.ag al am co.ao com.ar as at com.au az ba
  com.bd be bf bg com.bh bi bj com.bn com.bo com.br bs bt co.bw by
  com.bz ca cd cf cg ch ci co.ck cl cm cn com.co co.cr com.cu
  cv com.cy cz de dj dk dm com.do dz com.ec ee com.eg es com.et
  fi com.fj fm fr ga ge gg com.gh com.gi gl gm gr com.gt gy
  com.hk hn hr ht hu co.id ie co.il im co.in iq is it je
  com.jm jo co.jp co.ke com.kh ki kg co.kr com.kw kz la com.lb li lk
  co.ls lt lu lv com.ly co.ma md me mg mk ml com.mm mn com.mt
  mu mv mw com.mx com.my co.mz com.na com.ng com.ni ne nl no com.np nr
  nu co.nz com.om com.pa com.pe com.pg com.ph com.pk pl pn com.pr ps pt com.py
  com.qa ro ru rw com.sa com.sb sc se com.sg sh si sk com.sl sn
  so sm sr st com.sv td tg co.th com.tj tl tm tn to com.tr
  tt com.tw co.tz com.ua co.ug co.uk com.uy co.uz com.vc co.ve co.vi com.vn vu ws
  rs co.za co.zm co.zw cat
`.trim().split(/\s+/).map((suffix) => `google.${suffix}`));

function isGoogleWebHost(host: string) {
  const domain = host.replace(/^www\./, "");
  // Google also documents google.ng as a regional Search host.
  return domain === "google.ng" || GOOGLE_DOMAINS.has(domain);
}

type DomainRule = RegExp | ((host: string) => boolean);
const SOURCES: [DomainRule, string, string][] = [
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin", "LinkedIn"],
  [/(^|\.)github\.com$/, "github", "GitHub"],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "x", "X / Twitter"],
  [/^mail\.google\.com$/, "gmail", "gmail"],
  [/^drive\.google\.com$/, "googledrive", "google drive"],
  [/^docs\.google\.com$/, "googledocs", "google workspace editors"],
  [/^sites\.google\.com$/, "googlesites", "google sites"],
  [/^chat\.google\.com$/, "googlechat", "google chat"],
  [/^(?:maps\.google\.com|maps\.app\.goo\.gl)$/, "googlemaps", "google maps"],
  [/(^|\.)bing\.com$/, "bing", "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo", "duckduckgo"],
  [/(^|\.)search\.brave\.com$/, "brave", "brave search"],
  [/(^|\.)ecosia\.org$/, "ecosia", "ecosia"],
  [/(^|\.)kagi\.com$/, "kagi", "kagi"],
  [/^mail\.yahoo\.com$/, "yahoo-mail", "Yahoo Mail"],
  [/(^|\.)search\.yahoo\.com$/, "yahoo-search", "Yahoo Search"],
  [/(^|\.)yahoo\.com$/, "yahoo", "yahoo"],
  [/(^|\.)startpage\.com$/, "startpage", "startpage"],
  [/(^|\.)naver\.com$/, "naver", "naver"],
  [/(^|\.)baidu\.com$/, "baidu", "baidu"],
  [/^news\.google\.com$/, "googlenews", "google news"],
  [/(^|\.)flipboard\.com$/, "flipboard", "flipboard"],
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, "chatgpt", "chatgpt"],
  [/(^|\.)perplexity\.ai$/, "perplexity", "perplexity"],
  [/(^|\.)claude\.ai$/, "claude", "claude"],
  [/^(?:gemini\.google(?:\.com)?|bard\.google\.com)$/, "gemini", "gemini"],
  [/(^|\.)grok\.com$/, "grok", "grok"],
  [/(^|\.)copilot\.microsoft\.com$/, "copilot", "copilot"],
  [/(^|\.)mistral\.ai$/, "mistral", "Mistral"],
  [/(^|\.)huggingface\.co$/, "huggingface", "hugging face"],
  [/(^|\.)arxiv\.org$/, "arxiv", "arxiv"],
  [/^scholar\.google\.(?:com|ca|co\.uk|com\.au|co\.in|co\.jp|de|fr|it|es|nl|com\.br|com\.mx|co\.nz)$/, "scholar", "google scholar"],
  [isGoogleWebHost, "google", "google"],
  [/(^|\.)wikipedia\.org$/, "wikipedia", "wikipedia"],
  [/(^|\.)(outlook\.live\.com|outlook\.office\.com|outlook\.office365\.com|outlook\.com)$/, "outlook", "outlook"],
  [/(^|\.)greenhouse\.io$/, "greenhouse", "greenhouse"],
  [/(^|\.)lever\.co$/, "lever", "lever"],
  [/(^|\.)ashbyhq\.com$/, "ashby", "ashby"],
  [/(^|\.)smartrecruiters\.com$/, "smartrecruiters", "SmartRecruiters"],
  [/(^|\.)(myworkdayjobs\.com|myworkday\.com|workday\.com)$/, "workday", "workday"],
  [/(^|\.)greenhouse-mail\.io$/, "greenhouse", "greenhouse"],
  [/(^|\.)(wellfound\.com|angel\.co)$/, "wellfound", "wellfound"],
  [/(^|\.)(joinhandshake\.com)$/, "handshake", "handshake"],
  [/(^|\.)indeed\.(com|ca)$/, "indeed", "indeed"],
  [/(^|\.)glassdoor\.(com|ca)$/, "glassdoor", "glassdoor"],
  [/(^|\.)monster\.(com|ca)$/, "monster", "monster"],
  [/(^|\.)ziprecruiter\.com$/, "ziprecruiter", "ziprecruiter"],
  [/(^|\.)dice\.com$/, "dice", "dice"],
  [/(^|\.)simplyhired\.(com|ca)$/, "simplyhired", "simplyhired"],
  [/(^|\.)builtin\.com$/, "builtin", "built in"],
  [/^news\.ycombinator\.com$/, "hackernews", "hacker news"],
  [/(^|\.)(ycombinator\.com|workatastartup\.com)$/, "ycombinator", "y combinator"],
  [/(^|\.)producthunt\.com$/, "producthunt", "product hunt"],
  [/(^|\.)(reddit\.com|redd\.it)$/, "reddit", "reddit"],
  [/(^|\.)stackoverflow\.com$|(^|\.)stackexchange\.com$/, "stackoverflow", "stack overflow"],
  [/(^|\.)quora\.com$/, "quora", "quora"],
  [/(^|\.)medium\.com$/, "medium", "medium"],
  [/(^|\.)substack\.com$/, "substack", "substack"],
  [/(^|\.)dev\.to$/, "devto", "dev.to"],
  [/(^|\.)hashnode\.(com|dev)$/, "hashnode", "hashnode"],
  [/(^|\.)gitlab\.com$/, "gitlab", "gitlab"],
  [/(^|\.)bitbucket\.org$/, "bitbucket", "bitbucket"],
  [/(^|\.)dribbble\.com$/, "dribbble", "dribbble"],
  [/(^|\.)behance\.net$/, "behance", "behance"],
  [/(^|\.)(slack\.com|slack-redir\.net)$/, "slack", "slack"],
  [/(^|\.)discord(app)?\.com$/, "discord", "discord"],
  [/(^|\.)discourse\.org$/, "discourse", "discourse"],
  [/(^|\.)(teams\.microsoft\.com|teams\.live\.com)$/, "teams", "teams"],
  [/(^|\.)zoom\.us$/, "zoom", "zoom"],
  [/(^|\.)signal\.org$/, "signal", "signal"],
  [/(^|\.)(instagram\.com|instagr\.am)$/, "instagram", "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|fb\.watch)$/, "facebook", "facebook"],
  [/(^|\.)(messenger\.com|m\.me)$/, "messenger", "messenger"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube", "youtube"],
  [/(^|\.)twitch\.tv$/, "twitch", "twitch"],
  [/(^|\.)tiktok\.com$/, "tiktok", "TikTok"],
  [/(^|\.)vimeo\.com$/, "vimeo", "vimeo"],
  [/(^|\.)threads\.(net|com)$/, "threads", "threads"],
  [/(^|\.)bsky\.app$/, "bluesky", "bluesky"],
  [/(^|\.)mastodon\.(social|online)$|(^|\.)mas\.to$/, "mastodon", "mastodon"],
  [/(^|\.)(t\.me|telegram\.org)$/, "telegram", "telegram"],
  [/(^|\.)whatsapp\.com$/, "whatsapp", "whatsapp"],
  [/(^|\.)(we(chat|ixin)\.com|weixin\.qq\.com)$/, "wechat", "wechat"],
  [/(^|\.)line\.me$/, "line", "line"],
  [/(^|\.)kakao(talk)?\.com$/, "kakaotalk", "kakaotalk"],
  [/(^|\.)viber\.com$/, "viber", "viber"],
  [/(^|\.)pinterest\.(com|ca)$/, "pinterest", "pinterest"],
  [/(^|\.)snapchat\.com$/, "snapchat", "snapchat"],
  [/(^|\.)tumblr\.com$/, "tumblr", "tumblr"],
  [/(^|\.)vk\.com$/, "vk", "vk"],
  [/(^|\.)spotify\.com$/, "spotify", "spotify"],
  [/(^|\.)meetup\.com$/, "meetup", "meetup"],
  [/(^|\.)linktr\.ee$/, "linktree", "linktree"],
  [/(^|\.)beacons\.ai$/, "beacons", "Beacons"],
  [/(^|\.)notion\.(so|site)$/, "notion", "notion"],
];

const ANDROID_SOURCES = new Map<string, [string, string]>([
  ["android-app://com.linkedin.android", ["linkedin", "LinkedIn"]],
  ["android-app://com.twitter.android", ["x", "X / Twitter"]],
  ["android-app://com.instagram.android", ["instagram", "Instagram"]],
  ["android-app://com.instagram.barcelona", ["threads", "Threads"]],
  ["android-app://com.facebook.katana", ["facebook", "Facebook"]],
  ["android-app://com.facebook.orca", ["messenger", "Messenger"]],
  ["android-app://com.whatsapp", ["whatsapp", "whatsapp"]],
  ["android-app://com.reddit.frontpage", ["reddit", "Reddit"]],
  ["android-app://com.google.android.youtube", ["youtube", "YouTube"]],
  ["android-app://com.openai.chatgpt", ["chatgpt", "ChatGPT"]],
  ["android-app://com.google.android.gm", ["gmail", "gmail"]],
  ["android-app://com.google.android.googlequicksearchbox", ["google", "Google app"]],
  ["android-app://com.google.android.apps.bard", ["gemini", "gemini"]],
  ["android-app://com.google.android.apps.maps", ["googlemaps", "google maps"]],
]);

function matchesDomain(rule: DomainRule, host: string) {
  return typeof rule === "function" ? rule(host) : rule.test(host);
}

// These tokens describe the app displaying the page. An in-app browser may open a link from anywhere.
export function reportedApp(agent?: string | null) {
  if (!agent) return null;
  if (/\bInstagram[ /][\d.]+/i.test(agent)) return { key: "instagram", label: "Instagram" };
  if (/\bLinkedInApp(?:[ /][\d.]+|\b)/i.test(agent)) return { key: "linkedin", label: "LinkedIn" };
  if (/\bTwitter(?:Android| for iPhone)\b/i.test(agent)) return { key: "x", label: "X / Twitter" };
  if (/\bFBAN\/(?:MessengerForiOS|Orca-Android)\b/i.test(agent)) return { key: "messenger", label: "Messenger" };
  if (/\b(?:FBAN\/(?:FBIOS|FB4A)|FB_IAB\/FB4A)\b/i.test(agent)) return { key: "facebook", label: "Facebook" };
  return null;
}

export const SOURCE_EVIDENCE_LABELS = {
  internal: "On-site navigation",
  document: "Browser-reported web referrer",
  request: "HTTP request referrer",
  android: "Android app referrer",
  link: "Landing URL tag",
  app: "In-app browser user agent",
  missing: "No referral evidence",
} as const;

type Attribution = { key: string; label: string; evidence: keyof typeof SOURCE_EVIDENCE_LABELS };

export function sourceOf(visit: Visit): Attribution {
  if (visit.internal) return { key: "internal", label: "on this site", evidence: "internal" };
  const host = visit.referrer;
  if (host) {
    const referrerEvidence = visit.referrerVia === "request" ? "request" : "document";
    if (host.startsWith("android-app://")) {
      const app = ANDROID_SOURCES.get(host);
      return { key: app?.[0] ?? "other", label: app ? app[1] + " (Android app referrer)" : host, evidence: referrerEvidence === "request" ? "request" : "android" };
    }
    if (/\.advayc?\.ca$/.test(host.replace(/^www\./, ""))) return { key: "related", label: host + " (related site)", evidence: referrerEvidence };
    const known = SOURCES.find(([rule]) => matchesDomain(rule, host));
    return { key: known?.[1] ?? "other", label: known?.[2] ?? host, evidence: referrerEvidence };
  }
  const tag = visit.utmSource ?? visit.refTag ?? visit.tag;
  if (tag) {
    const value = tag.toLowerCase();
    const known = SOURCES.find(([rule, key]) => matchesDomain(rule, value) || key === value || (key === "x" && value === "twitter"));
    return { key: known?.[1] ?? "other", label: (known?.[2] ?? tag) + " (link tag)", evidence: "link" };
  }
  const app = reportedApp(visit.agent);
  if (app) return { key: app.key, label: app.label + " (in-app browser)", evidence: "app" };
  if (visit.clickMarker || visit.utmMedium || visit.utmCampaign) return { key: "unknown", label: "tagged link (source unknown)", evidence: "link" };
  return { key: "unknown", label: "unknown source", evidence: "missing" };
}

// A board tenant or company profile identifies the referring page, never the visitor's employer.
export function referringOrganization(visit: Visit) {
  const { referrer: host, referrerPath: path } = visit;
  if (!host || visit.internal) return null;
  const board = jobBoardSlug(host, path ?? "");
  if (board) return { label: board, via: "Job board" };
  const workday = /^([a-z][a-z0-9-]{0,59})\.wd\d+\.myworkdayjobs\.com$/.exec(host);
  if (workday && workday[1] !== "www") return { label: workday[1], via: "Workday tenant" };
  if (/(^|\.)linkedin\.com$/.test(host)) {
    const company = /^\/company\/([\w-]{1,80})\/?$/.exec(path ?? "");
    if (company) return { label: company[1], via: "LinkedIn company page" };
  }
  return null;
}
