import mongoose from "mongoose";

/**
 * Small TTL cache. Uses MongoDB (a TTL index removes expired documents) when connected,
 * otherwise falls back to process memory so the API also runs without a database.
 */
const schema = new mongoose.Schema(
  { _id: String, value: mongoose.Schema.Types.Mixed, expiresAt: { type: Date, index: { expireAfterSeconds: 0 } } },
  { versionKey: false, minimize: false },
);
const Entry = mongoose.models.CacheEntry ?? mongoose.model("CacheEntry", schema, "cache");

const memory = new Map();
const dbReady = () => mongoose.connection.readyState === 1;

export async function cacheGet(key) {
  if (dbReady()) {
    try {
      const doc = await Entry.findOne({ _id: key, expiresAt: { $gt: new Date() } }).lean();
      return doc ? doc.value : null;
    } catch {
      /* fall through to memory */
    }
  }
  const hit = memory.get(key);
  return hit && hit.expiresAt > Date.now() ? hit.value : null;
}

export async function cacheSet(key, value, ttlSeconds) {
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  if (memory.size > 500) memory.delete(memory.keys().next().value);
  if (dbReady()) {
    try {
      await Entry.updateOne({ _id: key }, { value, expiresAt: new Date(Date.now() + ttlSeconds * 1000) }, { upsert: true });
    } catch {
      /* memory copy is enough */
    }
  }
}
