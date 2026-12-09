import mongoose from "mongoose";
import { createApp } from "./app.js";
import { LINKS_FILE, syncShops } from "./shopList.js";
import { startTracker } from "./tracker.js";

const PORT = Number(process.env.PORT ?? 7860);

async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log("MONGODB_URI not set: running without a database (in-memory cache).");
    return;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
    console.log("Connected to MongoDB");
  } catch (e) {
    console.error(`MongoDB connection failed (${e.message}); continuing without a database.`);
  }
}

await connectDb();
const shops = await syncShops();
console.log(`Shops loaded from ${LINKS_FILE}: ${shops.join(", ") || "none"}`);

const stopTracker = mongoose.connection.readyState === 1 ? startTracker() : null;
const server = createApp().listen(PORT, "0.0.0.0", () => console.log(`API listening on :${PORT}`));
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => { stopTracker?.(); server.close(() => mongoose.disconnect().finally(() => process.exit(0))); });
}
