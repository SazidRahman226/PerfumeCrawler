import { keep, matchScore, searchVariants } from "../lib/text.js";
import { decode } from "../lib/entities.js";
import { get, getOk, mapLimit } from "../lib/http.js";
import { finalizeVariants, MAX_PAGE_FETCHES } from "./common.js";

export class ShopifyShop {
  static kind = "Shopify";
  kind = ShopifyShop.kind;

  constructor(base) {
    this.base = base;
  }

  async #suggest(q) {
    const r = await getOk(`${this.base}/search/suggest.json`, {
      params: { q, "resources[type]": "product", "resources[limit]": 10 },
    });
    return (await r.json())?.resources?.results?.products ?? [];
  }

  async #product(handle) {
    const r = await get(`${this.base}/products/${handle}.js`);
    return r.ok ? r.json() : null;
  }

  async search(query) {
    const found = [], seen = new Set();
    const variants = searchVariants(query);
    for (let i = 0; i < variants.length; i++) {
      let batch;
      try {
        batch = await this.#suggest(variants[i]);
      } catch (e) {
        if (i === 0) throw e;
        continue;
      }
      for (const p of batch) {
        if (p.handle && !seen.has(p.handle)) { seen.add(p.handle); found.push([p.handle, decode(p.title ?? "")]); }
      }
      if (found.some(([, t]) => matchScore(query, t) === 1)) break;
    }
    const handles = found.filter(([, t]) => keep(query, matchScore(query, t))).map(([h]) => h).slice(0, MAX_PAGE_FETCHES);
    const products = await mapLimit(handles, 4, (h) => this.#product(h));

    const money = (c) => (c ? c / 100 : null); // .js prices are in cents
    const results = [];
    handles.forEach((handle, i) => {
      const p = products[i];
      if (!p) return;
      const img = String(p.featured_image ?? "");
      const res = {
        name: decode(p.title ?? ""),
        url: `${this.base}/products/${handle}`,
        image: img.startsWith("//") ? `https:${img}` : img || null,
        available: Boolean(p.available),
        price: money(p.price),
        regular_price: money(p.compare_at_price),
        currency: "BDT",
        stock_text: null,
        variants: [],
        score: matchScore(query, p.title ?? ""),
      };
      const vs = p.variants ?? [];
      if (vs.length > 1) {
        for (const v of vs) {
          res.variants.push({ name: v.title, price: money(v.price), regular_price: money(v.compare_at_price),
                              available: Boolean(v.available), stock_text: null });
        }
        finalizeVariants(res);
      }
      results.push(res);
    });
    return results;
  }
}
