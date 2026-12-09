import test from "node:test";
import assert from "node:assert/strict";
import { dropMessage, findDrops, snapshot } from "../src/tracker.js";

const sized = (...vs) => snapshot({ available: true, price: 0, variants: vs.map(([name, price, available = true]) => ({ name, price, available })) });
const single = (price, available = true) => snapshot({ price, available, variants: [] });

test("single price: only a decrease in stock is a drop", () => {
  assert.deepEqual(findDrops(single(3500), single(3200)), [{ label: "Price", from: 3500, to: 3200 }]);
  assert.deepEqual(findDrops(single(3500), single(3500)), []);
  assert.deepEqual(findDrops(single(3500), single(3900)), []);
  assert.deepEqual(findDrops(single(3500), single(3000, false)), []); // sold out: can't buy it
  assert.deepEqual(findDrops(single(null), single(3000)), []);
});

test("sizes are compared one by one", () => {
  const prev = sized(["50 ML", 3500], ["100 ML", 6000]);
  const next = sized(["50 ML", 3500], ["100 ML", 5500]);
  assert.deepEqual(findDrops(prev, next), [{ label: "100 ML", from: 6000, to: 5500 }]);
});

test("a size selling out and returning at the same price is not a drop", () => {
  const prev = sized(["50 ML", 3500], ["100 ML", 6000]);
  const soldOut = sized(["50 ML", 3500, false], ["100 ML", 6000]);
  assert.deepEqual(findDrops(prev, soldOut), []);
  assert.deepEqual(findDrops(soldOut, prev), []);
});

test("a new size is not a drop", () => {
  assert.deepEqual(findDrops(sized(["50 ML", 3500]), sized(["50 ML", 3500], ["30 ML", 2000])), []);
});

test("drop message escapes HTML and shows old and new price", () => {
  const msg = dropMessage({ shop: "A&B", name: "<Oud>", url: "https://x.test/p", currency: "BDT" },
    [{ label: "Price", from: 3500, to: 3200 }]);
  assert.match(msg, /A&amp;B/);
  assert.match(msg, /&lt;Oud&gt;/);
  assert.match(msg, /৳3,500.*৳3,200/s);
});
