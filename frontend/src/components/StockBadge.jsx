export default function StockBadge({ ok }) {
  return <span className={`badge ${ok ? "in" : "out"}`}>{ok ? "In stock" : "Unavailable"}</span>;
}
