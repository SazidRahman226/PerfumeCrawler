import mongoose from "mongoose";

const shopSchema = new mongoose.Schema(
  { site: { type: String, required: true, unique: true }, shop: { type: String, required: true }, position: Number },
  { versionKey: false },
);
export const Shop = mongoose.models.Shop ?? mongoose.model("Shop", shopSchema);

// A product the user chose to watch. `snapshot` is the last price/stock seen per size; it follows
// the shop (up and down), while `lowestPrice` only ever goes down.
const trackedSchema = new mongoose.Schema(
  {
    site: { type: String, required: true },
    shop: String,
    query: { type: String, required: true }, // search text that finds the product again
    url: { type: String, required: true },
    name: String,
    image: String,
    currency: String,
    snapshot: mongoose.Schema.Types.Mixed, // { price, available, variants: [{ name, price, available }] }
    lowestPrice: Number,
    history: [{ _id: false, price: Number, at: Date }], // product price over time, capped
    lastCheckedAt: Date,
    lastError: String,
    lastDrop: mongoose.Schema.Types.Mixed, // { at, items: [{ label, from, to }], notified }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } },
);
trackedSchema.index({ site: 1, url: 1 }, { unique: true });
export const Tracked = mongoose.models.Tracked ?? mongoose.model("Tracked", trackedSchema);
