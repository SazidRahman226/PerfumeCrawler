import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { readLinks, shopName } from "./lib/links.js";
import { Shop } from "./models.js";

export const LINKS_FILE = process.env.LINKS_FILE ?? fileURLToPath(new URL("../links.md", import.meta.url));

const dbReady = () => mongoose.connection.readyState === 1;

/** Make the shops collection mirror links.md (the list you edit). Run on startup. */
export async function syncShops() {
  const bases = await readLinks(LINKS_FILE);
  if (!dbReady()) return bases;
  await Shop.bulkWrite([
    ...bases.map((site, position) => ({
      updateOne: { filter: { site }, update: { $set: { shop: shopName(site), position } }, upsert: true },
    })),
    { deleteMany: { filter: { site: { $nin: bases } } } },
  ]);
  return bases;
}

/** Shops to search, in links.md order. Falls back to the file when there is no database. */
export async function listShops() {
  if (dbReady()) {
    const docs = await Shop.find().sort({ position: 1 }).lean();
    if (docs.length) return docs.map(({ site, shop }) => ({ site, shop }));
  }
  return (await readLinks(LINKS_FILE)).map((site) => ({ site, shop: shopName(site) }));
}
