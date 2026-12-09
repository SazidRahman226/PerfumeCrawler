import mongoose from "mongoose";
import { escapeHtml, sendTelegram } from "./lib/telegram.js";
import { Tracked } from "./models.js";
import { searchShop } from "./shops/index.js";

const HISTORY_MAX = 90;
const num = (n) => (typeof n === "number" && Number.isFinite(n) ? n : null);

export const intervalMinutes = () => Math.max(5, Number(process.env.TRACK_INTERVAL_MIN) || 60);

/** Reduce a normalized product to what we compare between checks. */
export function snapshot(p) {
  return {
    price: num(p.price),
    available: Boolean(p.available),
    variants: (p.variants ?? []).map((v) => ({ name: String(v.name), price: num(v.price), available: Boolean(v.available) })),
  };
}

/**
 * What got cheaper between two snapshots. Sizes are compared one by one (the product-level price
 * jumps around whenever a size sells out, which would give false alarms). Only items that are in
 * stock now count: a sold-out item can't be bought at its new price.
 */
export function findDrops(prev, next) {
  if (!prev || !next) return [];
  const drops = [];
  if (next.variants.length) {
    for (const v of next.variants) {
      const old = prev.variants.find((o) => o.name === v.name);
      if (old && old.price != null && v.price != null && v.available && v.price < old.price) {
        drops.push({ label: v.name, from: old.price, to: v.price });
      }
    }
  } else if (prev.price != null && next.price != null && next.available && next.price < prev.price) {
    drops.push({ label: "Price", from: prev.price, to: next.price });
  }
  return drops;
}

const normUrl = (u) => {
  try {
    const x = new URL(u);
    return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch { return String(u); }
};

/** Find the tracked product in a fresh search; falls back to searching by its name. */
async function fetchCurrent(t) {
  let error = null;
  for (const q of new Set([t.query, t.name].filter(Boolean))) {
    const out = await searchShop(t.site, q, { fresh: true });
    if (out.error) { error = out.error; continue; }
    const hit = out.results.find((r) => normUrl(r.url) === normUrl(t.url));
    if (hit) return { product: hit };
    error = "Product not found at the shop any more";
  }
  return { error };
}

const money = (n, cur) => (!cur || cur === "BDT" ? "৳" : `${cur} `) + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function dropMessage(t, drops) {
  const lines = drops.map((d) => `${escapeHtml(d.label)}: <s>${money(d.from, t.currency)}</s> → <b>${money(d.to, t.currency)}</b>`);
  return `📉 <b>Price drop</b> at ${escapeHtml(t.shop ?? t.site)}\n${escapeHtml(t.name ?? t.url)}\n${lines.join("\n")}\n${escapeHtml(t.url)}`;
}

/** Re-check one tracked product, store the new state and notify on a price drop. */
export async function checkOne(t) {
  const now = new Date();
  const { product, error } = await fetchCurrent(t);
  if (!product) {
    t.lastCheckedAt = now;
    t.lastError = error;
    await t.save();
    return t;
  }
  const next = snapshot(product);
  const drops = findDrops(t.snapshot, next);
  t.lastError = null;
  t.lastCheckedAt = now;
  if (product.image) t.image = product.image;
  const priceChanged = next.price !== t.snapshot?.price;
  t.snapshot = next;
  if (next.price != null) {
    t.lowestPrice = t.lowestPrice == null ? next.price : Math.min(t.lowestPrice, next.price);
    if (priceChanged) t.history = [...t.history, { price: next.price, at: now }].slice(-HISTORY_MAX);
  }
  if (drops.length) {
    console.log(`[track] price drop: ${t.name} @ ${t.shop}: ${drops.map((d) => `${d.label} ${d.from}→${d.to}`).join(", ")}`);
    t.lastDrop = { at: now, items: drops, notified: await sendTelegram(dropMessage(t, drops)) };
  }
  await t.save();
  return t;
}

let running = false;

/** Check every tracked product, one after another so shops aren't hit in parallel bursts. */
export async function checkAll() {
  if (running || mongoose.connection.readyState !== 1) return;
  running = true;
  try {
    for (const t of await Tracked.find()) {
      try { await checkOne(t); } catch (e) { console.error(`[track] check failed for ${t.url}: ${e.message}`); }
    }
  } finally { running = false; }
}

export function startTracker() {
  const every = intervalMinutes();
  console.log(`Price tracking: checking every ${every} min`);
  const first = setTimeout(checkAll, 30_000);
  const timer = setInterval(checkAll, every * 60_000);
  first.unref(); timer.unref();
  return () => { clearTimeout(first); clearInterval(timer); };
}
