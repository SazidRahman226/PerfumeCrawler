import { cleanHtml, keep, matchScore, searchVariants } from "../lib/text.js";
import { decode } from "../lib/entities.js";
import { getOk } from "../lib/http.js";
import { finalizeVariants } from "./common.js";

const money = (prices, key) => {
  const raw = prices?.[key];
  if (raw == null || raw === "" || raw === "0") return null;
  return parseInt(raw, 10) / 10 ** parseInt(prices.currency_minor_unit ?? 0, 10);
};

/** attrs come from the parent's variations list, e.g. [{name: "ML", value: "100"}]. */
function variantName(attrs, v) {
  const parts = (attrs ?? []).map((a) => {
    const label = a.name ?? "", value = String(a.value ?? "");
    return /^[\d.]+$/.test(value) ? `${value} ${label}`.trim() : value;
  });
  if (parts.length) return parts.join(" / ");
  return (v.variation || v.name || "").replace(/[^:,]+:\s*/g, "");
}

export class WooCommerceShop {
  static kind = "WooCommerce";
  kind = WooCommerceShop.kind;

  constructor(base) {
    this.base = base;
    this.api = `${base}/wp-json/wc/store/v1/products`;
  }

  async #searchApi(q) {
    return (await getOk(this.api, { params: { search: q, per_page: 30 } })).json();
  }

  async search(query) {
    // Try progressively looser searches; stop once a search finds a full match.
    const items = [], seen = new Set();
    const variants = searchVariants(query);
    for (let i = 0; i < variants.length; i++) {
      let batch;
      try {
        batch = await this.#searchApi(variants[i]);
      } catch (e) {
        if (i === 0) throw e;
        continue;
      }
      for (const p of batch) if (!seen.has(p.id)) { seen.add(p.id); items.push(p); }
      if (batch.some((p) => matchScore(query, decode(p.name ?? "")) === 1)) break;
    }

    const results = [];
    for (const p of items) {
      const name = decode(p.name ?? "");
      const score = matchScore(query, name);
      if (!keep(query, score)) continue;
      const prices = p.prices ?? {};
      results.push({
        _variations: (p.variations ?? []).map((v) => [v.id, v.attributes]),
        name,
        url: p.permalink,
        image: p.images?.[0]?.thumbnail ?? null,
        available: Boolean(p.is_in_stock) && (p.is_purchasable ?? true),
        price: money(prices, "price"),
        regular_price: money(prices, "regular_price"),
        currency: prices.currency_code ?? "BDT",
        stock_text: cleanHtml(p.stock_availability?.text),
        variants: [],
        score,
      });
    }

    // Fetch every size of every variable product in as few requests as possible.
    const ids = results.flatMap((r) => r._variations.map(([id]) => id));
    if (ids.length) {
      const byId = new Map();
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const vr = await getOk(this.api, { params: { include: chunk.join(","), type: "variation", per_page: 100 } });
        for (const v of await vr.json()) byId.set(v.id, v);
      }
      for (const res of results) {
        for (const [vid, attrs] of res._variations) {
          const v = byId.get(vid);
          if (!v) continue;
          res.variants.push({
            name: variantName(attrs, v),
            price: money(v.prices, "price"),
            regular_price: money(v.prices, "regular_price"),
            available: Boolean(v.is_in_stock) && (v.is_purchasable ?? true),
            stock_text: cleanHtml(v.stock_availability?.text),
          });
        }
        finalizeVariants(res);
      }
    }
    for (const r of results) delete r._variations;
    return results;
  }
}
