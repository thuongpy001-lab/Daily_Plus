import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendNotification } from 'web-push';
import type { SyncedReminder } from './schedule.js';

export type ApiRequest = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
};

export type ApiResponse = ServerResponse;

export interface ValidatedPushSubscription {
  endpoint: string;
  expirationTime: null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface DevicePushRecord {
  subscription: ValidatedPushSubscription;
  authHash: string;
  reminders: SyncedReminder[];
  fired: Record<string, number>;
  updatedAt: number;
}

export const DEVICES_HASH_KEY = 'qltc:push:devices';
export const MAX_DEVICES = 200;
export const DEVICE_STALE_MS = 180 * 24 * 60 * 60 * 1000;

const EXACT_PUSH_HOSTS = new Set<string>([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'updates-autopush.stage.mozaws.net',
  'updates-autopush.dev.mozaws.net',
]);

const SUFFIX_PUSH_HOSTS = [
  'push.apple.com',
  'notify.windows.com',
  'push.samsungosp.com',
  'push.opera.com',
  'push.services.mozilla.com',
];

const BASE64URL_RE = /^[A-Za-z0-9\-_=+]+$/;
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

export function getRedisConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (!url || !token) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return { url: url.replace(/\/+$/, ''), token };
  } catch {
    return null;
  }
}

export function getVapidPublicKey(): string | null {
  const key = (process.env.VAPID_PUBLIC_KEY || '').trim();
  return key.length >= 20 ? key : null;
}

export function getVapidPrivateKey(): string | null {
  const key = (process.env.VAPID_PRIVATE_KEY || '').trim();
  return key.length >= 20 ? key : null;
}

export function isPushServerConfigured(): boolean {
  return Boolean(getRedisConfig() && getVapidPublicKey() && getVapidPrivateKey());
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function getHeader(req: ApiRequest, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  if (Array.isArray(raw)) return (raw[0] || '').trim();
  return typeof raw === 'string' ? raw.trim() : '';
}

function getExpectedHost(req: ApiRequest): string {
  const forwarded = getHeader(req, 'x-forwarded-host').split(',')[0]?.trim().toLowerCase() || '';
  if (forwarded) return forwarded;
  return getHeader(req, 'host').toLowerCase();
}

export function isSameOriginRequest(req: ApiRequest): boolean {
  const expectedHost = getExpectedHost(req);
  if (!expectedHost) return false;

  const origin = getHeader(req, 'origin');
  if (origin) {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      return parsed.host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  return getHeader(req, 'sec-fetch-site').toLowerCase() === 'same-origin';
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

export function verifyCronAuth(req: ApiRequest): 'ok' | 'unconfigured' | 'unauthorized' {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (secret.length < 8) return 'unconfigured';

  const authHeader = getHeader(req, 'authorization');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (timingSafeStringEqual(token, secret)) return 'ok';
  }

  const altHeader = getHeader(req, 'x-cron-secret');
  if (altHeader && timingSafeStringEqual(altHeader, secret)) {
    return 'ok';
  }

  return 'unauthorized';
}

export interface JsonBodyResult {
  ok: boolean;
  data?: unknown;
  status?: number;
  error?: string;
}

export async function readJsonBody(
  req: ApiRequest,
  maxBytes = 32_768
): Promise<JsonBodyResult> {
  const contentLengthHeader = getHeader(req, 'content-length');
  if (contentLengthHeader) {
    const declared = parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: 'Payload too large' };
    }
  }

  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return { ok: false, status: 413, error: 'Payload too large' };
      }
      try {
        return { ok: true, data: JSON.parse(req.body) };
      } catch {
        return { ok: false, status: 400, error: 'Invalid JSON' };
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > maxBytes) {
        return { ok: false, status: 413, error: 'Payload too large' };
      }
      try {
        return { ok: true, data: JSON.parse(req.body.toString('utf8')) };
      } catch {
        return { ok: false, status: 400, error: 'Invalid JSON' };
      }
    }
    if (typeof req.body === 'object' && req.body !== null) {
      try {
        const serialized = JSON.stringify(req.body);
        if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
          return { ok: false, status: 413, error: 'Payload too large' };
        }
        return { ok: true, data: req.body };
      } catch {
        return { ok: false, status: 400, error: 'Invalid JSON' };
      }
    }
  }

  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.byteLength;
      if (total > maxBytes) {
        return { ok: false, status: 413, error: 'Payload too large' };
      }
      chunks.push(buf);
    }
  } catch {
    return { ok: false, status: 400, error: 'Failed to read request body' };
  }

  if (total === 0) return { ok: true, data: {} };
  try {
    return { ok: true, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON' };
  }
}

function isAllowedPushHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  if (IPV4_RE.test(host) || host.includes(':')) {
    return false;
  }
  if (EXACT_PUSH_HOSTS.has(host)) return true;
  return SUFFIX_PUSH_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

export function validatePushSubscription(raw: unknown): ValidatedPushSubscription | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  if (!endpoint || endpoint.length > 1024) return null;

  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443') return null;
    if (!isAllowedPushHost(parsed.hostname)) return null;
  } catch {
    return null;
  }

  const keysRaw = obj.keys;
  if (!keysRaw || typeof keysRaw !== 'object' || Array.isArray(keysRaw)) return null;
  const keys = keysRaw as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';

  if (p256dh.length < 16 || p256dh.length > 200 || !BASE64URL_RE.test(p256dh)) return null;
  if (auth.length < 16 || auth.length > 100 || !BASE64URL_RE.test(auth)) return null;

  return {
    endpoint,
    expirationTime: null,
    keys: { p256dh, auth },
  };
}

export function computeDeviceId(endpoint: string): string {
  return sha256Hex(endpoint);
}

export function computeAuthHash(sub: ValidatedPushSubscription): string {
  return sha256Hex(`${sub.keys.p256dh}:${sub.keys.auth}`);
}

export async function redisCommand<T = unknown>(command: Array<string | number>): Promise<T> {
  const cfg = getRedisConfig();
  if (!cfg) throw new Error('Redis is not configured');

  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });

  if (!res.ok) {
    throw new Error(`Redis REST HTTP ${res.status}`);
  }
  const body = (await res.json()) as { result?: T; error?: string };
  if (body.error) {
    throw new Error(`Redis error: ${body.error}`);
  }
  return body.result as T;
}

export async function redisPipeline(commands: Array<Array<string | number>>): Promise<unknown[]> {
  if (commands.length === 0) return [];
  const cfg = getRedisConfig();
  if (!cfg) throw new Error('Redis is not configured');

  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });

  if (!res.ok) {
    throw new Error(`Redis pipeline HTTP ${res.status}`);
  }
  const results = (await res.json()) as Array<{ result?: unknown; error?: string }>;
  return results.map((entry) => entry.result);
}

export function parseDeviceRecord(raw: unknown): DevicePushRecord | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DevicePushRecord>;
    const subscription = validatePushSubscription(parsed.subscription);
    if (!subscription || typeof parsed.authHash !== 'string' || !parsed.authHash) return null;
    return {
      subscription,
      authHash: parsed.authHash,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      fired:
        parsed.fired && typeof parsed.fired === 'object' && !Array.isArray(parsed.fired)
          ? (parsed.fired as Record<string, number>)
          : {},
      updatedAt: typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
        ? parsed.updatedAt
        : Date.now(),
    };
  } catch {
    return null;
  }
}

function resolveVapidSubject(req: ApiRequest): string {
  const configured = (process.env.VAPID_SUBJECT || '').trim();
  if (configured.startsWith('mailto:') || configured.startsWith('https://')) {
    return configured;
  }
  if (configured.includes('@') && !configured.includes(' ')) {
    return `mailto:${configured}`;
  }
  const host = getExpectedHost(req).replace(/:\d+$/, '');
  if (host && host !== 'localhost' && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) {
    return `https://${host}`;
  }
  return 'mailto:admin@hutaichinh.vercel.app';
}

export async function sendWebPushNotification(
  subscription: ValidatedPushSubscription,
  payload: {
    title: string;
    body: string;
    tag: string;
    url?: string;
    repeat?: 'weekly' | 'monthly';
    reminderId?: string;
    occKey?: string;
  },
  req: ApiRequest
): Promise<'ok' | 'gone' | 'error'> {
  const publicKey = getVapidPublicKey();
  const privateKey = getVapidPrivateKey();
  if (!publicKey || !privateKey) return 'error';

  const safeUrl =
    typeof payload.url === 'string' &&
    payload.url.startsWith('/') &&
    !payload.url.startsWith('//')
      ? payload.url.slice(0, 260)
      : '/';

  try {
    await sendNotification(
      subscription,
      JSON.stringify({
        title: payload.title.slice(0, 180),
        body: payload.body.slice(0, 360),
        tag: payload.tag.slice(0, 200),
        url: safeUrl,
        ...(payload.repeat === 'monthly' || payload.repeat === 'weekly'
          ? { repeat: payload.repeat }
          : {}),
        ...(payload.reminderId ? { reminderId: payload.reminderId.slice(0, 128) } : {}),
        ...(payload.occKey ? { occKey: payload.occKey.slice(0, 32) } : {}),
      }),
      {
        TTL: 3600,
        urgency: 'high',
        vapidDetails: {
          subject: resolveVapidSubject(req),
          publicKey,
          privateKey,
        },
      }
    );
    return 'ok';
  } catch (err) {
    const statusCode = (err as { statusCode?: number } | null)?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      return 'gone';
    }
    return 'error';
  }
}
