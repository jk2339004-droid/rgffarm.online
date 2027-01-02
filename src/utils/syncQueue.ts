export type SyncActionType =
  | 'user_sync'
  | 'user_support_msg'
  | 'admin_site_controls'
  | 'admin_app_content'
  | 'admin_user_patch'
  | 'admin_support_msg';

export interface SyncQueueItem {
  id: string;
  type: SyncActionType;
  dedupeKey: string;
  payload: Record<string, unknown>;
  createdAtMs: number;
  updatedAtMs: number;
  attempts: number;
  nextRetryAtMs: number;
  lastError?: string;
}

export interface SyncQueueSnapshot {
  pendingCount: number;
  flushing: boolean;
  rateLimitedUntilMs: number;
  lastFlushedAtMs: number | null;
  lastError: string;
  items: SyncQueueItem[];
}

export interface SyncFlushResult {
  ok: boolean;
  rateLimited?: boolean;
  permanentError?: boolean;
  error?: string;
}

export type SyncQueueHandlers = Partial<
  Record<SyncActionType, (payload: Record<string, unknown>) => Promise<SyncFlushResult>>
>;

const STORAGE_KEY = 'rgf_sync_queue_v1';
const META_KEY = 'rgf_sync_queue_meta_v1';
const MAX_ITEMS = 60;
const BACKOFF_STEPS_MS = [30_000, 60_000, 180_000, 300_000];

type Listener = (snapshot: SyncQueueSnapshot) => void;

const listeners = new Set<Listener>();
let flushing = false;
let rateLimitedUntilMs = 0;
let lastFlushedAtMs: number | null = null;
let lastError = '';
let cachedItems: SyncQueueItem[] | null = null;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function loadMeta(): void {
  if (!isBrowser()) return;
  try {
    const raw = window.localStorage.getItem(META_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      rateLimitedUntilMs?: number;
      lastFlushedAtMs?: number | null;
      lastError?: string;
    };
    if (typeof parsed.rateLimitedUntilMs === 'number' && parsed.rateLimitedUntilMs > rateLimitedUntilMs) {
      rateLimitedUntilMs = parsed.rateLimitedUntilMs;
    }
    if (typeof parsed.lastFlushedAtMs === 'number') {
      lastFlushedAtMs = parsed.lastFlushedAtMs;
    }
    if (typeof parsed.lastError === 'string') {
      lastError = parsed.lastError;
    }
  } catch {
    // ignore corrupted meta
  }
}

function saveMeta(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(
      META_KEY,
      JSON.stringify({ rateLimitedUntilMs, lastFlushedAtMs, lastError })
    );
  } catch {
    // ignore storage quota errors
  }
}

function loadItems(): SyncQueueItem[] {
  if (cachedItems !== null) return cachedItems;
  loadMeta();
  if (!isBrowser()) {
    cachedItems = [];
    return cachedItems;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedItems = [];
      return cachedItems;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedItems = [];
      return cachedItems;
    }
    cachedItems = parsed
      .filter(
        (it): it is SyncQueueItem =>
          Boolean(it) &&
          typeof it.id === 'string' &&
          typeof it.type === 'string' &&
          typeof it.dedupeKey === 'string' &&
          it.payload &&
          typeof it.payload === 'object'
      )
      .slice(-MAX_ITEMS);
    return cachedItems;
  } catch {
    cachedItems = [];
    return cachedItems;
  }
}

function saveItems(items: SyncQueueItem[]): void {
  cachedItems = items.slice(-MAX_ITEMS);
  if (isBrowser()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedItems));
    } catch {
      // ignore storage quota errors
    }
  }
  notify();
}

export function getSyncQueueSnapshot(): SyncQueueSnapshot {
  const items = loadItems();
  return {
    pendingCount: items.length,
    flushing,
    rateLimitedUntilMs,
    lastFlushedAtMs,
    lastError,
    items: [...items]
  };
}

function notify(): void {
  const snap = getSyncQueueSnapshot();
  listeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeSyncQueue(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setRateLimitedUntil(ms: number, errorMessage?: string): void {
  const now = Date.now();
  const nextUntil = Math.max(now, ms);
  if (nextUntil > rateLimitedUntilMs) {
    rateLimitedUntilMs = nextUntil;
  }
  if (errorMessage) {
    lastError = errorMessage;
  }
  saveMeta();
  notify();
}

export function markGlobalRateLimited(cooldownMs = 60_000, errorMessage?: string): void {
  setRateLimitedUntil(
    Date.now() + Math.max(10_000, cooldownMs),
    errorMessage || 'Server rate limit reached (429 / Error 1027). Changes saved locally & queued for auto-sync.'
  );
}

export function clearRateLimitCooldown(): void {
  if (rateLimitedUntilMs === 0 && !lastError) return;
  rateLimitedUntilMs = 0;
  lastError = '';
  saveMeta();
  notify();
}

export function clearSyncQueueError(): void {
  lastError = '';
  saveMeta();
  notify();
}

export function enqueueSyncAction(
  type: SyncActionType,
  dedupeKey: string,
  payload: Record<string, unknown>,
  errorMessage?: string
): SyncQueueItem {
  const now = Date.now();
  const items = [...loadItems()];
  const existingIdx = items.findIndex((it) => it.type === type && it.dedupeKey === dedupeKey);

  let nextItem: SyncQueueItem;
  if (existingIdx >= 0) {
    const prev = items[existingIdx];
    const mergedPayload =
      type === 'user_sync' || type === 'admin_site_controls' || type === 'admin_user_patch'
        ? { ...prev.payload, ...payload }
        : payload;
    nextItem = {
      ...prev,
      payload: mergedPayload,
      updatedAtMs: now,
      nextRetryAtMs: Math.min(prev.nextRetryAtMs, now + BACKOFF_STEPS_MS[0]),
      lastError: errorMessage || prev.lastError
    };
    items[existingIdx] = nextItem;
  } else {
    nextItem = {
      id: `${type}:${dedupeKey}:${now}`,
      type,
      dedupeKey,
      payload,
      createdAtMs: now,
      updatedAtMs: now,
      attempts: 0,
      nextRetryAtMs: now + BACKOFF_STEPS_MS[0],
      lastError: errorMessage
    };
    items.push(nextItem);
  }

  if (errorMessage) {
    lastError = errorMessage;
    saveMeta();
  }
  saveItems(items);
  return nextItem;
}

export function removeQueuedAction(type: SyncActionType, dedupeKey: string): void {
  const items = loadItems();
  const next = items.filter((it) => !(it.type === type && it.dedupeKey === dedupeKey));
  if (next.length !== items.length) {
    saveItems(next);
  }
}

export async function flushSyncQueue(
  handlers: SyncQueueHandlers,
  options?: { force?: boolean }
): Promise<{ synced: number; remaining: number; skippedRateLimit: boolean }> {
  if (flushing) {
    return { synced: 0, remaining: loadItems().length, skippedRateLimit: false };
  }
  const now = Date.now();
  if (!options?.force && rateLimitedUntilMs > now) {
    return { synced: 0, remaining: loadItems().length, skippedRateLimit: true };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: 0, remaining: loadItems().length, skippedRateLimit: false };
  }

  const current = loadItems();
  if (current.length === 0) {
    return { synced: 0, remaining: 0, skippedRateLimit: false };
  }

  flushing = true;
  notify();

  let synced = 0;
  let hitRateLimit = false;
  const remaining: SyncQueueItem[] = [];

  try {
    for (const item of current) {
      const handler = handlers[item.type];
      if (!handler) {
        remaining.push(item);
        continue;
      }
      if (!options?.force && item.nextRetryAtMs > Date.now()) {
        remaining.push(item);
        continue;
      }
      if (hitRateLimit) {
        remaining.push(item);
        continue;
      }

      try {
        const res = await handler(item.payload);
        if (res.ok) {
          synced += 1;
          continue;
        }
        if (res.permanentError) {
          lastError = res.error || lastError;
          continue;
        }
        const attempts = item.attempts + 1;
        const backoff =
          BACKOFF_STEPS_MS[Math.min(attempts - 1, BACKOFF_STEPS_MS.length - 1)];
        remaining.push({
          ...item,
          attempts,
          updatedAtMs: Date.now(),
          nextRetryAtMs: Date.now() + backoff,
          lastError: res.error || 'Waiting for server connection.'
        });
        if (res.rateLimited) {
          hitRateLimit = true;
          rateLimitedUntilMs = Date.now() + backoff;
          lastError =
            res.error ||
            'Cloudflare D1 limit active (429 / Error 1027). Pending updates will auto-sync once open.';
        } else if (res.error) {
          lastError = res.error;
        }
      } catch {
        const attempts = item.attempts + 1;
        const backoff =
          BACKOFF_STEPS_MS[Math.min(attempts - 1, BACKOFF_STEPS_MS.length - 1)];
        remaining.push({
          ...item,
          attempts,
          updatedAtMs: Date.now(),
          nextRetryAtMs: Date.now() + backoff,
          lastError: 'Network error while syncing queued update.'
        });
      }
    }

    if (synced > 0) {
      lastFlushedAtMs = Date.now();
      if (!hitRateLimit && remaining.length === 0) {
        lastError = '';
        rateLimitedUntilMs = 0;
      }
    }
    saveMeta();
    saveItems(remaining);
    return { synced, remaining: remaining.length, skippedRateLimit: hitRateLimit };
  } finally {
    flushing = false;
    notify();
  }
}
