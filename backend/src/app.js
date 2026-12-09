import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import { listShops } from "./shopList.js";
import { searchShop } from "./shops/index.js";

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

  app.use((req, res) => res.status(404).json({ error: "Not found" }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });
  return app;
}
