import { cacheGet, cacheSet } from "../lib/cache.js";
import { get, HttpError } from "../lib/http.js";
import { shopName } from "../lib/links.js";
import { ShopifyShop } from "./shopify.js";
import { SoftsShop } from "./softs.js";
import { WooCommerceShop } from "./woocommerce.js";

const CACHE_TTL = 300;          // seconds to reuse a search result
const DETECT_TTL = 24 * 3600;   // seconds to remember which platform a shop runs

const ADAPTERS = [WooCommerceShop, SoftsShop, ShopifyShop];
const byKind = (kind) => ADAPTERS.find((A) => A.kind === kind);

/** Short description of an unsupported site, to show which adapter it would need. */
async function fingerprint(r) {
  if (!r) return "homepage could not be loaded";
  const text = await r.text();
  const bits = [`HTTP ${r.status}`];
  for (const h of ["server", "x-powered-by"]) if (r.headers.get(h)) bits.push(`${h}: ${r.headers.get(h)}`);
  const m = text.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i);
  if (m) bits.push(`generator: ${m[1]}`);
  const low = text.toLowerCase();
  for (const marker of ["__next_data__", "__next_f", "__nuxt", "wp-content", "laravel", "csrf-token", "zatiq",
    "bdshop", "shopify", "wix", "squarespace", "magento", "opencart", "react", "vue"]) {
    if (low.includes(marker)) bits.push(marker);
  }
  return bits.join(", ");
}

/** Figure out which adapter a shop needs (remembered in the cache). */
export async function detect(base) {
  const key = `detect:${base}`;
  const known = await cacheGet(key);
  if (known && byKind(known)) return new (byKind(known))(base);

  let Shop = null, home = null;
  try {
    const r = await get(`${base}/wp-json/wc/store/v1/products`, { params: { per_page: 1 } });
    if (r.ok && Array.isArray(await r.json())) Shop = WooCommerceShop;
  } catch { /* not WooCommerce */ }
  if (!Shop) {
    try {
      home = await get(base);
      const html = await home.clone().text();
      const low = html.toLowerCase();
      if (html.includes("__next_f") && low.includes("softs.ai")) Shop = SoftsShop;
      else if (low.includes("cdn.shopify.com") || low.includes("shopify.theme")) Shop = ShopifyShop;
    } catch (e) {
      // Couldn't load the homepage at all: that's a connectivity problem, not an unknown platform.
      console.log(`[detect] cannot reach ${base}: ${e.code ?? e.errors?.map((x) => x.code).join("/") ?? e.message}`);
      throw e;
    }
  }
  if (!Shop) {
    const hint = await fingerprint(home).catch(() => "homepage could not be loaded");
    console.log(`[detect] unsupported shop ${base}: ${hint}`);
    throw new Error(`Unsupported shop platform (${hint})`);
  }
  await cacheSet(key, Shop.kind, DETECT_TTL);
  return new Shop(base);
}

/** Search a single shop. Never throws; errors are reported in the result.
 * `fresh` skips the cached result (price tracking needs live prices). */
export async function searchShop(base, query, { fresh = false } = {}) {
  query = query.trim();
  const key = `search:${base}:${query.toLowerCase()}`;
  const cached = fresh ? null : await cacheGet(key);
  if (cached) return cached;

  const out = { shop: shopName(base), site: base, query, platform: null, results: [], error: null };
  const started = Date.now();
  try {
    const shop = await detect(base);
    out.platform = shop.kind;
    let results = await shop.search(query);
    if (results.some((r) => r.score === 1)) results = results.filter((r) => r.score === 1); // hide partial matches
    for (const r of [...results, ...results.flatMap((r) => r.variants)]) {
      if (r.regular_price != null && (r.price == null || r.regular_price <= r.price)) r.regular_price = null; // not discounted
    }
    results.sort((a, b) => (a.available === b.available ? 0 : a.available ? -1 : 1)
      || b.score - a.score || (a.price ?? 1e12) - (b.price ?? 1e12));
    out.results = results;
  } catch (e) {
    if (e instanceof HttpError) out.error = `Shop returned HTTP ${e.status}`;
    else if (e.name === "TimeoutError" || e.name === "AbortError") out.error = "Could not reach shop (timeout)";
    else if (e.code || e.errors || e instanceof TypeError) {
      const code = e.cause?.code ?? e.code ?? e.errors?.map((x) => x.code).join("/") ?? e.message;
      out.error = `Could not reach shop (${code})`;
    }
    else out.error = e.name === "Error" ? e.message : `${e.name}: ${e.message}`;
  }
  out.seconds = Math.round((Date.now() - started) / 100) / 10;
  if (!out.error) await cacheSet(key, out, CACHE_TTL);
  return out;
}
