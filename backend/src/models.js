import mongoose from "mongoose";

const shopSchema = new mongoose.Schema(
  { site: { type: String, required: true, unique: true }, shop: { type: String, required: true }, position: Number },
  { versionKey: false },
);
export const Shop = mongoose.models.Shop ?? mongoose.model("Shop", shopSchema);
