// @ts-check
/**
 * File d'attente offline — reprise après reconnect.
 * localStorage (Web) + fallback mémoire (tests / storage indisponible).
 */

const KEY = "jovatax.offline_sync_queue.v1";
const MAX_JOBS = 50;

/** @type {any[]} */
let memoryQueue = [];

function canUseLocalStorage() {
  try {
    if (typeof localStorage === "undefined") return false;
    const probe = "__jovatax_oq_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** @returns {any[]} */
export function readOfflineQueue() {
  if (canUseLocalStorage()) {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [...memoryQueue];
    }
  }
  return [...memoryQueue];
}

/** @param {any[]} jobs */
export function writeOfflineQueue(jobs) {
  const next = (jobs || []).slice(-MAX_JOBS);
  memoryQueue = next;
  if (canUseLocalStorage()) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* quota — mémoire seule */
    }
  }
}

/**
 * Enqueue idempotent : remplace un job entity_sync même table+user.
 * @param {any} job
 */
export function enqueueOfflineWrite(job) {
  const jobs = readOfflineQueue();
  const next = jobs.filter(
    (j) => !(j.kind === job.kind && j.table === job.table && j.userId === job.userId)
  );
  next.push({ ...job, enqueuedAt: new Date().toISOString() });
  writeOfflineQueue(next);
  return next.length;
}

export function clearOfflineQueue() {
  writeOfflineQueue([]);
}

/**
 * @param {(job: any) => Promise<void>} handler
 */
export async function flushOfflineQueue(handler) {
  const jobs = readOfflineQueue();
  if (!jobs.length) return { flushed: 0, remaining: 0, errors: [] };
  /** @type {any[]} */
  const remaining = [];
  /** @type {any[]} */
  const errors = [];
  let flushed = 0;
  for (const job of jobs) {
    try {
      await handler(job);
      flushed += 1;
    } catch (err) {
      errors.push({ job, message: err?.message || String(err) });
      remaining.push(job);
    }
  }
  writeOfflineQueue(remaining);
  return { flushed, remaining: remaining.length, errors };
}
