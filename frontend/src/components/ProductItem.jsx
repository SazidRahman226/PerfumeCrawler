import { money } from "../format.js";
import StockBadge from "./StockBadge.jsx";
import TrackButton from "./TrackButton.jsx";

export default function ProductItem({ p, site, query }) {
  const inStock = p.variants.filter((v) => v.available).length;
  const discount = p.regular_price && p.price ? Math.round((1 - p.price / p.regular_price) * 100) : 0;
  return (
    <article className="product">
      {p.image ? <img src={p.image} alt="" loading="lazy" /> : <div className="noimg" aria-hidden="true" />}
      <div className="product-body">
        <a className="name" href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>
        <TrackButton site={site} query={query} product={p} />
        {p.variants.length ? (
          <>
            <div className="meta">
              <StockBadge ok={p.available} />
              <span className="muted">
                {p.variants.length} size{p.variants.length > 1 ? "s" : ""}
                {p.available && `, ${inStock} in stock`}
                {p.price != null && ` · from ${money(p.price, p.currency)}`}
              </span>
            </div>
            <div className="tablewrap">
              <table>
                <thead><tr><th>Size</th><th>Price</th><th>Status</th></tr></thead>
                <tbody>
                  {p.variants.map((v, i) => (
                    <tr key={i} className={v.available ? "" : "na"}>
                      <td>{v.name}</td>
                      <td className="num">
                        {money(v.price, p.currency)}
                        {v.regular_price ? <span className="was">{money(v.regular_price, p.currency)}</span> : null}
                      </td>
                      <td>
                        <StockBadge ok={v.available} />
                        {v.stock_text && v.available ? <span className="muted"> {v.stock_text}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="meta">
            {p.price != null ? <span className="price">{money(p.price, p.currency)}</span> : <span className="muted">No price listed</span>}
            {p.regular_price ? <span className="was">{money(p.regular_price, p.currency)}</span> : null}
            {discount > 0 && <span className="badge sale">-{discount}%</span>}
            <StockBadge ok={p.available} />
            {p.stock_text && p.available ? <span className="muted">{p.stock_text}</span> : null}
          </div>
        )}
      </div>
    </article>
  );
}
