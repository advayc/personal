import { createClient } from "@redis/client";
import { isAutomationTraffic } from "./traffic";
import type { Visit } from "./shared";

const NAMESPACE = "portfolio:visits:v1";
const VISITS_KEY = `${NAMESPACE}:events`;
const AUTOMATION_KEY = `${NAMESPACE}:automation`;
const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_VISITS = 2_000;
const MAX_AUTOMATION = 500;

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
  const automation = isAutomationTraffic(visit.traffic);
  const rateKey = automation ? `${NAMESPACE}:automation-rate:${bucket}` : `${NAMESPACE}:rate:${bucket}`;
  const at = await db.sendCommand<number>([
    "EVAL", (/\.upstash\.io(:|\/|$)/.test(redisUrl() ?? "") ? KEY_LOCKING : "") + RECORD_VISIT.trimStart(), "3",
    automation ? AUTOMATION_KEY : VISITS_KEY, rateKey, `${NAMESPACE}:seen:${visit.id}`,
    JSON.stringify(visit), String(visit.at - WINDOW_MS), String(automation ? MAX_AUTOMATION : MAX_VISITS), String(WINDOW_MS / 1000), String(visit.at), String(automation ? 20 : 90),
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
  const results = await Promise.all([VISITS_KEY, AUTOMATION_KEY].map((key) => db.sendCommand<string[]>(
    ["ZREVRANGEBYSCORE", key, "+inf", cutoff],
    { abortSignal: AbortSignal.timeout(2_000) },
  )));
  return results.flat().map((value) => JSON.parse(value) as Visit)
    .sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
}
