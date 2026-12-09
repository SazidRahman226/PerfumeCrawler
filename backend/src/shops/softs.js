import { keep, matchScore } from "../lib/text.js";
import { getOk, mapLimit } from "../lib/http.js";
import { cacheGet, cacheSet } from "../lib/cache.js";
import { extractJson, finalizeVariants, MAX_PAGE_FETCHES } from "./common.js";

const SITEMAP_TTL = 1800; // seconds
const NEXT_PUSH_RE = /self\.__next_f\.push\(\[1,"(.*?)"\]\)<\/script>/gs;

/**
 * Softs.ai Next.js storefront (e.g. onedropbd.com). Its search API rejects direct requests
 * and robots.txt disallows search URLs, so we match the query against the product slugs in
 * sitemap.xml, then read the matching product pages (allowed by robots.txt). Every size's
 * price and availability is embedded in each product page.
 */
export class SoftsShop {
  static kind = "Softs.ai (Next.js)";
  kind = SoftsShop.kind;

  constructor(base) {
    this.base = base;
    this.imageBase = "https://d23qvyoc2z3h66.cloudfront.net/";
  }

  async #productUrls() {
    const key = `sitemap:${this.base}`;
    let urls = await cacheGet(key);
    if (!urls) {
      const xml = await (await getOk(`${this.base}/sitemap.xml`)).text();
      urls = [...xml.matchAll(/<loc>\s*([^<]*\/product\/[^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
      await cacheSet(key, urls, SITEMAP_TTL);
    }
    return urls;
  }

  async #details(url) {
    const html = await (await getOk(url)).text();
    const payload = [...html.matchAll(NEXT_PUSH_RE)].map((m) => JSON.parse(`"${m[1]}"`)).join("");
    const marker = '"productDetails":';
    const i = payload.indexOf(marker);
    if (i < 0) return null;
    return extractJson(payload, i + marker.length)?.result ?? null;
  }

  static #prices(d) {
    const { price, discountPrice } = d;
    if (discountPrice && price && discountPrice < price) return [Number(discountPrice), Number(price)];
    return [price ? Number(price) : null, null];
  }

  async search(query) {
    const candidates = [];
    for (const url of await this.#productUrls()) {
      const slug = url.replace(/\/+$/, "").split("/").pop();
      const score = matchScore(query, slug.replaceAll("-", " "));
      if (keep(query, score)) candidates.push([score, slug.length, url]);
    }
    candidates.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const urls = candidates.slice(0, MAX_PAGE_FETCHES).map((c) => c[2]);
    const details = await mapLimit(urls, 4, (u) => this.#details(u));

    const results = [];
    urls.forEach((url, i) => {
      const d = details[i];
      if (!d) return;
      const [price, regular] = SoftsShop.#prices(d);
      const res = {
        name: d.name,
        url,
        image: d.mainImageUrl ? this.imageBase + d.mainImageUrl : null,
        available: Boolean(d.isAvailable),
        price,
        regular_price: regular,
        currency: "BDT",
        stock_text: null,
        variants: [],
        score: matchScore(query, d.name ?? ""),
      };
      if (d.hasVariants) {
        // The shop shows a product as "Out of stock" when the product-level flag is off, even
        // if its individual sizes are still flagged available, so both must be true.
        for (const v of d.variants ?? []) {
          const [vp, vr] = SoftsShop.#prices(v);
          res.variants.push({ name: v.name, price: vp, regular_price: vr,
                              available: res.available && Boolean(v.isAvailable), stock_text: null });
        }
        finalizeVariants(res);
      }
      results.push(res);
    });
    return results;
  }
}
