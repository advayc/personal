import { createClient } from "@redis/client";
import { trafficGroup, trafficOf } from "./traffic.ts";
import type { Visit } from "./shared";

const NAMESPACE = "portfolio:visits:v1";
const VISITS_KEY = `${NAMESPACE}:events`;
const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
// each stream has its own space and rate limit, so incomplete posts cannot crowd out readers.
const STREAMS = {
  browser: { key: VISITS_KEY, rate: "rate", capacity: 2_000, limit: 90 },
  automation: { key: `${NAMESPACE}:automation`, rate: "automation-rate", capacity: 500, limit: 20 },
  unknown: { key: `${NAMESPACE}:unknown`, rate: "unknown-rate", capacity: 250, limit: 20 },
} as const;

function redisUrl() {
  return process.env.VISITS_REDIS_URL ||
    (process.env.VERCEL_ENV === "production" ? process.env.REDIS_URL : undefined);
}

export function hasVisitStore() {
  return Boolean(redisUrl());
}

function openClient(url: string) {
  const connection = createClient({
    url,
    RESP: 2,
    disableOfflineQueue: true,
    commandsQueueMaxLength: 128,
    socket: { connectTimeout: 1_500, reconnectStrategy: false },
  });
  connection.on("error", () => { /* Command failures are handled by the request. */ });
  return connection;
}

type VisitClient = ReturnType<typeof openClient>;
let client: VisitClient | undefined;
let connecting: Promise<VisitClient> | undefined;

async function redis() {
  if (client?.isReady) return client;
  if (connecting) return connecting;

  const url = redisUrl();
  if (!url) throw new Error("Visit storage is not configured");
  const next = openClient(url);
  connecting = next.connect().then(() => {
    client = next;
    return next;
  }).finally(() => { connecting = undefined; });
  return connecting;
}

// Upstash locks only the declared keys when a script opts in; stock Redis rejects the flag.
const KEY_LOCKING = "#!lua flags=allow-key-locking\n";
const RECORD_VISIT = `
local recordedAt = redis.call('GET', KEYS[3])
if recordedAt then return tonumber(recordedAt) or 0 end
local count = redis.call('INCR', KEYS[2])
if count == 1 then redis.call('EXPIRE', KEYS[2], 600) end
if count > tonumber(ARGV[6]) then return 0 end

redis.call('ZADD', KEYS[1], ARGV[5], ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[2])
redis.call('ZREMRANGEBYRANK', KEYS[1], 0, -tonumber(ARGV[3]) - 1)
redis.call('EXPIRE', KEYS[1], ARGV[4])
redis.call('SET', KEYS[3], ARGV[5], 'EX', 600)
return tonumber(ARGV[5])
`;

const RECORD_INTERACTION = `
local visits = redis.call('ZRANGEBYSCORE', KEYS[1], ARGV[3], ARGV[3])
for _, member in ipairs(visits) do
  local ok, visit = pcall(cjson.decode, member)
  if ok and type(visit) == 'table' and visit.id == ARGV[1] and visit.path == ARGV[2] and visit.traffic == 'browser' then
    visit.traffic = 'interaction'
    redis.call('ZADD', KEYS[1], ARGV[3], cjson.encode(visit))
    redis.call('ZREM', KEYS[1], member)
    return 1
  end
end
return 0
`;

export async function recordVisit(visit: Visit, bucket: string) {
  const db = await redis();
  const stream = STREAMS[trafficGroup(trafficOf(visit))];
  const at = await db.sendCommand<number>([
    "EVAL", (/\.upstash\.io(:|\/|$)/.test(redisUrl() ?? "") ? KEY_LOCKING : "") + RECORD_VISIT.trimStart(), "3",
    stream.key, `${NAMESPACE}:${stream.rate}:${bucket}`, `${NAMESPACE}:seen:${visit.id}`,
    JSON.stringify(visit), String(visit.at - WINDOW_MS), String(stream.capacity), String(WINDOW_MS / 1000), String(visit.at), String(stream.limit),
  ], { abortSignal: AbortSignal.timeout(2_000) });
  // Earlier deduplication keys contain 1 and cannot supply a timestamp for a receipt.
  return at > 1 ? at : null;
}

export async function recordInteraction(id: string, path: string, at: number) {
  if (at <= Date.now() - WINDOW_MS) return;
  const db = await redis();
  await db.sendCommand([
    "EVAL", (/\.upstash\.io(:|\/|$)/.test(redisUrl() ?? "") ? KEY_LOCKING : "") + RECORD_INTERACTION.trimStart(), "1",
    VISITS_KEY, id, path, String(at),
  ], { abortSignal: AbortSignal.timeout(2_000) });
}

/** Visits from the last 30 days, newest first. */
export async function readVisits() {
  const db = await redis();
  const cutoff = String(Date.now() - WINDOW_MS);
  const results = await Promise.all(Object.values(STREAMS).map(({ key }) => db.sendCommand<string[]>(
    ["ZREVRANGEBYSCORE", key, "+inf", cutoff],
    { abortSignal: AbortSignal.timeout(2_000) },
  )));
  return results.flatMap(parseRecords)
    .sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
}

function parseRecords(values: string[]) {
  const records: Visit[] = [];
  for (const value of values) {
    try {
      const visit = JSON.parse(value) as Visit;
      if (typeof visit?.id === "string" && typeof visit.path === "string" && Number.isSafeInteger(visit.at)) records.push(visit);
    } catch { /* One invalid historical row should not take down the dashboard. */ }
  }
  return records;
}

/** Resolve a single retained event, including ties at the same millisecond, without scanning the whole log. */
export async function readVisitIp(id: string, at: number) {
  if (!Number.isSafeInteger(at) || at < Date.now() - WINDOW_MS || at > Date.now()) return null;
  const db = await redis();
  const groups = await Promise.all(Object.values(STREAMS).map(({ key }) => db.sendCommand<string[]>(
    ["ZRANGEBYSCORE", key, String(at), String(at)], { abortSignal: AbortSignal.timeout(2_000) },
  )));
  return groups.flatMap(parseRecords).find((visit) => visit.id === id && visit.at === at)?.ip ?? null;
}
