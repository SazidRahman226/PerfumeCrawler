export const TIMEOUT_MS = 25_000;
const USER_AGENT = "PerfumeCrawler/2.0 (personal price checker)";

export class HttpError extends Error {
  constructor(status, url) {
    super(`HTTP ${status} for ${url}`);
    this.name = "HttpError";
    this.status = status;
  }
}

/** fetch with timeout and our User-Agent. Returns the Response (never throws on non-2xx). */
export function get(url, { params, headers } = {}) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params ?? {})) u.searchParams.set(k, String(v));
  return fetch(u, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json, text/html;q=0.9", ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "follow",
  });
}

/** GET + raise on non-2xx. */
export async function getOk(url, opts) {
  const r = await get(url, opts);
  if (!r.ok) throw new HttpError(r.status, url);
  return r;
}

/** Run fn over items with limited concurrency, keeping order. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}
