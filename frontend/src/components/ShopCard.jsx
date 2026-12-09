import ProductItem from "./ProductItem.jsx";
import StockBadge from "./StockBadge.jsx";

export default function ShopCard({ shop, data, inStockOnly, query }) {
  const results = data?.results ?? [];
  const shown = inStockOnly ? results.filter((p) => p.available) : results;
  const inStock = results.filter((p) => p.available).length;
  const status = !data ? "loading" : data.error ? "error" : inStock ? "found" : "none";

  return (
    <section className={`shop ${status}`}>
      <h2>
        <a href={shop.site} target="_blank" rel="noopener noreferrer">{shop.shop}</a>
        {!data && <span className="spinner" role="status" aria-label="Loading" />}
        {data?.error && <small>error</small>}
        {data && !data.error && (
          <small>
            {results.length ? `${results.length} match${results.length > 1 ? "es" : ""} · ${inStock} in stock · ` : ""}
            {data.seconds}s
          </small>
        )}
      </h2>
      {!data && (
        <div className="skeleton" aria-hidden="true">
          <div className="sk-img" /><div className="sk-lines"><i /><i /><i /></div>
        </div>
      )}
      {data?.error && <div className="empty err">Couldn’t search this shop: {data.error}</div>}
      {data && !data.error && !shown.length && (
        <div className="empty"><StockBadge ok={false} /> {results.length ? "Nothing in stock here." : "Not found at this shop."}</div>
      )}
      {shown.map((p) => <ProductItem key={p.url} p={p} site={shop.site} query={query} />)}
    </section>
  );
}
