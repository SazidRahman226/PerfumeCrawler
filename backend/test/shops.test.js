import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { searchShop } from "../src/shops/index.js";

/** Tiny fake shops so the three adapters can be tested without internet access. */
function serve(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () =>
    resolve({ base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}
const json = (res, body) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(body)); };

test("WooCommerce: product with sizes", async () => {
  const price = (p) => ({ price: p, regular_price: p, currency_code: "BDT", currency_minor_unit: 0 });
  const shop = await serve((req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.searchParams.get("type") === "variation") {
      return json(res, [
        { id: 11, prices: price("3500"), is_in_stock: true, is_purchasable: true },
        { id: 12, prices: price("6000"), is_in_stock: false, is_purchasable: true },
      ]);
    }
    json(res, [{ id: 1, name: "Lattafa Khamrah EDP", permalink: "http://shop/khamrah", prices: price("3500"),
      is_in_stock: true, images: [], variations: [
        { id: 11, attributes: [{ name: "ML", value: "50" }] }, { id: 12, attributes: [{ name: "ML", value: "100" }] }] }]);
  });
  const out = await searchShop(shop.base, "khamrah woo");
  shop.close();
  assert.equal(out.error, null);
  assert.equal(out.platform, "WooCommerce");
  const [p] = out.results;
  assert.equal(p.available, true);
  assert.equal(p.price, 3500);
  assert.deepEqual(p.variants.map((v) => [v.name, v.price, v.available]), [["50 ML", 3500, true], ["100 ML", 6000, false]]);
});

test("Shopify: suggest + product .js", async () => {
  const shop = await serve((req, res) => {
    if (req.url.startsWith("/wp-json")) { res.statusCode = 404; return res.end(); }
    if (req.url.startsWith("/search/suggest.json")) return json(res, { resources: { results: { products: [{ handle: "hawas-ice", title: "Rasasi Hawas Ice" }] } } });
    if (req.url.startsWith("/products/hawas-ice.js")) {
      return json(res, { title: "Rasasi Hawas Ice", available: true, price: 450000, compare_at_price: 500000, featured_image: "//cdn/x.jpg",
        variants: [{ title: "100ml", price: 450000, compare_at_price: 500000, available: true }, { title: "50ml", price: 250000, available: false }] });
    }
    res.setHeader("content-type", "text/html"); res.end('<script src="https://cdn.shopify.com/x.js"></script>');
  });
  const out = await searchShop(shop.base, "hawas ice");
  shop.close();
  assert.equal(out.platform, "Shopify");
  const [p] = out.results;
  assert.equal(p.price, 4500);
  assert.equal(p.image, "https://cdn/x.jpg");
  assert.equal(p.variants.length, 2);
  assert.equal(p.variants[1].available, false);
});

test("Softs.ai: sitemap slug match + embedded product JSON", async () => {
  const details = { result: { name: "Armaf Club de Nuit Intense", isAvailable: true, price: 5000, discountPrice: 4500, mainImageUrl: "a.jpg",
    hasVariants: true, variants: [{ name: "105 ML", price: 5000, discountPrice: 4500, isAvailable: true }] } };
  const chunk = JSON.stringify(`1:{"productDetails":${JSON.stringify(details)},"x":"}"}`).slice(1, -1);
  let base;
  const shop = await serve((req, res) => {
    if (req.url.startsWith("/wp-json")) { res.statusCode = 404; return res.end(); }
    if (req.url === "/sitemap.xml") return res.end(`<urlset><url><loc>${base}/product/armaf-club-de-nuit-intense</loc></url><url><loc>${base}/product/other</loc></url></urlset>`);
    res.setHeader("content-type", "text/html");
    res.end(`<html>softs.ai self.__next_f<script>self.__next_f.push([1,"${chunk}"])</script></html>`);
  });
  base = shop.base;
  const out = await searchShop(base, "club de nuit");
  shop.close();
  assert.equal(out.error, null, out.error);
  assert.equal(out.platform, "Softs.ai (Next.js)");
  const [p] = out.results;
  assert.equal(p.price, 4500);
  assert.equal(p.variants[0].name, "105 ML");
});

test("unreachable shop reports an error instead of throwing", async () => {
  const out = await searchShop("http://127.0.0.1:1", "anything");
  assert.ok(out.error);
  assert.deepEqual(out.results, []);
});
