import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";

export const TIMEOUT_MS = 25_000;
// Same plain client identity the original Python version sent. Node's built-in fetch adds
// browser-style headers (Sec-Fetch-*, Accept-Language: *) that some shop firewalls reject,
// so requests go through node:http(s) instead.
const BASE_HEADERS = {
  "User-Agent": "PerfumeCrawler/1.0 (personal price checker)",
  Accept: "application/json, text/html;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
  Connection: "keep-alive",
};
const agents = {
  "http:": new http.Agent({ keepAlive: true }),
  "https:": new https.Agent({ keepAlive: true }),
};

export class HttpError extends Error {
  constructor(status, url) {
    super(`HTTP ${status} for ${url}`);
    this.name = "HttpError";
    this.status = status;
  }
}

function request(url, headers, redirects = 5) {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.get(url, { headers, agent: agents[url.protocol], timeout: TIMEOUT_MS }, (res) => {
      const { statusCode: status, headers: h } = res;
      if (status >= 300 && status < 400 && h.location && redirects > 0) {
        res.resume();
        return resolve(request(new URL(h.location, url), headers, redirects - 1));
      }
      const enc = String(h["content-encoding"] ?? "").toLowerCase();
      const decoder = enc === "gzip" ? zlib.createGunzip() : enc === "deflate" ? zlib.createInflate()
        : enc === "br" ? zlib.createBrotliDecompress() : null;
      const stream = decoder ? res.pipe(decoder) : res;
      const chunks = [];
      stream.on("data", (c) => chunks.push(c));
      stream.on("error", reject);
      stream.on("end", () => {
        const out = new Headers();
        for (const [k, v] of Object.entries(h)) if (!/^(content-encoding|content-length|transfer-encoding)$/i.test(k)) out.set(k, [].concat(v).join(", "));
        const body = [204, 205, 304].includes(status) ? null : Buffer.concat(chunks);
        resolve(new Response(body, { status, headers: out }));
      });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("timeout"), { name: "TimeoutError" })));
    req.on("error", reject);
  });
}

/** GET with timeout. Returns a fetch Response (never throws on non-2xx). */
export function get(url, { params, headers } = {}) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params ?? {})) u.searchParams.set(k, String(v));
  return request(u, { ...BASE_HEADERS, ...headers });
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
