import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import { telegramConfigured, sendTelegram } from "./lib/telegram.js";
import { Tracked } from "./models.js";
import { listShops } from "./shopList.js";
import { searchShop } from "./shops/index.js";
import { checkOne, intervalMinutes, snapshot } from "./tracker.js";

const MAX_TRACKED = 100;
const host = (u) => new URL(u).hostname.replace(/^www\./, "").toLowerCase();
const publicItem = ({ _id, site, shop, query, url, name, image, currency, snapshot: snap, lowestPrice, history,
  lastCheckedAt, lastError, lastDrop, createdAt }) =>
  ({ id: String(_id), site, shop, query, url, name, image, currency, snapshot: snap, lowestPrice, history,
    lastCheckedAt, lastError, lastDrop, createdAt });

export function createApp() {
  const app = express();
  const origins = (process.env.CORS_ORIGIN ?? "*").split(",").map((s) => s.trim()).filter(Boolean);
  app.use(cors({ origin: origins.includes("*") ? true : origins }));
  app.disable("x-powered-by");

  app.get("/api/health", (_req, res) =>
    res.json({ status: "ok", database: mongoose.connection.readyState === 1 ? "connected" : "not connected" }));

  app.get("/api/shops", async (_req, res, next) => {
    try { res.json(await listShops()); } catch (e) { next(e); }
  });

  app.get("/api/search", async (req, res, next) => {
    try {
      const q = String(req.query.q ?? "").trim();
      const site = String(req.query.site ?? "");
      if (q.length < 2) return res.status(400).json({ error: "Query must be at least 2 characters" });
      if (q.length > 100) return res.status(400).json({ error: "Query is too long" });
      if (!(await listShops()).some((s) => s.site === site)) { // only search shops from links.md
        return res.status(400).json({ error: "Unknown shop" });
      }
      res.json(await searchShop(site, q));
    } catch (e) { next(e); }
  });

  // Price tracking (single-user, no login: keep the API private or behind your own proxy auth).
  const tracking = express.Router();
  tracking.use(express.json({ limit: "50kb" }));
  tracking.use((_req, res, next) =>
    mongoose.connection.readyState === 1 ? next() : res.status(503).json({ error: "Price tracking needs MongoDB" }));
  const withItem = async (req, res, fn) => {
    const t = mongoose.isValidObjectId(req.params.id) ? await Tracked.findById(req.params.id) : null;
    if (!t) return res.status(404).json({ error: "Not tracked" });
    return fn(t);
  };

  tracking.get("/", async (_req, res, next) => {
    try {
      const items = await Tracked.find().sort({ createdAt: -1 }).lean();
      res.json({ items: items.map(publicItem), telegram: telegramConfigured(), intervalMinutes: intervalMinutes() });
    } catch (e) { next(e); }
  });

  tracking.post("/", async (req, res, next) => {
    try {
      const { site, query, product: p } = req.body ?? {};
      const shop = (await listShops()).find((s) => s.site === site);
      if (!shop) return res.status(400).json({ error: "Unknown shop" });
      if (typeof query !== "string" || query.trim().length < 2 || query.length > 100) {
        return res.status(400).json({ error: "Invalid query" });
      }
      let sameHost = false;
      try { sameHost = /^https?:$/.test(new URL(p?.url).protocol) && host(p.url) === host(site); } catch { /* invalid url */ }
      if (!sameHost) return res.status(400).json({ error: "Product must belong to the shop" });
      if (await Tracked.countDocuments() >= MAX_TRACKED) {
        return res.status(400).json({ error: `Tracking limit reached (${MAX_TRACKED})` });
      }
      const snap = snapshot({ ...p, variants: Array.isArray(p.variants) ? p.variants.slice(0, 30) : [] });
      const existing = await Tracked.findOne({ site, url: p.url });
      if (existing) return res.json(publicItem(existing));
      const now = new Date();
      const doc = await Tracked.create({
        site, shop: shop.shop, query: query.trim(), url: p.url, name: String(p.name ?? "").slice(0, 200),
        image: typeof p.image === "string" ? p.image : null, currency: typeof p.currency === "string" ? p.currency : null,
        snapshot: snap, lowestPrice: snap.price, history: snap.price == null ? [] : [{ price: snap.price, at: now }],
        lastCheckedAt: now,
      });
      res.status(201).json(publicItem(doc));
    } catch (e) { next(e); }
  });

  tracking.post("/test-notification", async (_req, res) => {
    if (!telegramConfigured()) return res.status(400).json({ error: "Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID" });
    res.json({ sent: await sendTelegram("✅ Perfume Finder notifications are working.") });
  });

  tracking.post("/:id/check", (req, res, next) =>
    withItem(req, res, async (t) => res.json(publicItem(await checkOne(t)))).catch(next));

  tracking.delete("/:id", (req, res, next) =>
    withItem(req, res, async (t) => { await t.deleteOne(); res.status(204).end(); }).catch(next));

  app.use("/api/tracked", tracking);

  app.use((req, res) => res.status(404).json({ error: "Not found" }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });
  return app;
}
