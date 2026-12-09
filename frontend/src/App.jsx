import { useEffect, useRef, useState } from "react";
import { fetchShops, searchShop } from "./api.js";
import ShopCard from "./components/ShopCard.jsx";
import Tracked from "./components/Tracked.jsx";
import { TrackingProvider, useTracking } from "./tracking.jsx";

const EXAMPLES = ["Lattafa Khamrah", "Hawas Ice", "Bleu de Chanel", "Club de Nuit Intense"];

export default function App() {
  return <TrackingProvider><Finder /></TrackingProvider>;
}

function Finder() {
  const tracking = useTracking();
  const [view, setView] = useState("search"); // "search" | "tracked"
  const [shops, setShops] = useState([]);
  const [shopsError, setShopsError] = useState(null);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [data, setData] = useState([]); // per-shop result, null while loading
  const [inStockOnly, setInStockOnly] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    fetchShops().then(setShops).catch((e) => setShopsError(e.message));
  }, []);

  const searching = data.some((d) => d === null);
  const finished = data.filter(Boolean);
  const availableAt = finished.filter((d) => !d.error && d.results.some((p) => p.available)).length;

  async function search(q) {
    q = q.trim();
    if (q.length < 2 || !shops.length) return;
    const id = ++run.current;
    setSubmitted(q);
    setData(shops.map(() => null));
    await Promise.all(shops.map(async (s, i) => {
      let result;
      try {
        result = await searchShop(s.site, q);
      } catch (e) {
        result = { error: e.name === "TypeError" ? "Network error" : e.message, results: [] };
      }
      if (id !== run.current) return; // a newer search started
      setData((prev) => prev.map((d, j) => (j === i ? result : d)));
    }));
  }

  return (
    <>
      <header className="hero">
        <div className="wrap">
          <nav className="tabs" aria-label="Views">
            <button type="button" className={view === "search" ? "on" : ""} onClick={() => setView("search")}>Search</button>
            <button type="button" className={view === "tracked" ? "on" : ""} onClick={() => setView("tracked")}>
              Tracked{tracking.items.length > 0 && ` (${tracking.items.length})`}
            </button>
          </nav>
          <p className="eyebrow">Perfume Finder</p>
          <h1>Find your fragrance, at the best shop.</h1>
          <p className="lead">Search every listed shop at once: price, sizes and availability, live.</p>
          {view === "search" && <>
          <form onSubmit={(e) => { e.preventDefault(); search(query); }} role="search">
            <input
              type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Lattafa Khamrah, Hawas Ice, Bleu de Chanel"
              autoComplete="off" minLength={2} required autoFocus aria-label="Perfume name"
            />
            <button type="submit" disabled={searching || !shops.length}>{searching ? "Searching…" : "Search"}</button>
          </form>
          <div className="examples">
            Try:
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="chip" disabled={searching}
                onClick={() => { setQuery(ex); search(ex); }}>{ex}</button>
            ))}
          </div>
          </>}
        </div>
      </header>

      <main className="wrap">
        {view === "tracked" ? <Tracked /> : <>
        {shopsError && <div className="empty err">Couldn’t reach the server ({shopsError}). Is the backend running?</div>}
        {!submitted && shops.length > 0 && (
          <div className="shoplist">
            Searching {shops.length} shops: {shops.map((s) => <span key={s.site} className="tag">{s.shop}</span>)}
          </div>
        )}

        {submitted && (
          <div className="toolbar">
            <div className="summary" aria-live="polite">
              <strong>“{submitted}”</strong>{" — "}
              {finished.length === 0 ? "searching…" : (
                <>in stock at {availableAt} of {finished.length} shop{finished.length > 1 ? "s" : ""}
                  {searching && ` (${data.length - finished.length} still searching…)`}</>
              )}
            </div>
            <label className="toggle">
              <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} />
              In stock only
            </label>
          </div>
        )}
        {searching && <div className="progress" aria-hidden="true"><span style={{ width: `${(finished.length / data.length) * 100}%` }} /></div>}

        <div className="results">
          {submitted && shops.map((s, i) => <ShopCard key={s.site} shop={s} data={data[i]} inStockOnly={inStockOnly} query={submitted} />)}
        </div>
        </>}
      </main>
      <footer className="wrap foot">Prices and stock are read live from each shop and cached for a few minutes.</footer>
    </>
  );
}
