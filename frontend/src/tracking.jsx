import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fetchTracked, trackProduct, untrackProduct } from "./api.js";

const Ctx = createContext(null);
export const useTracking = () => useContext(Ctx);

/** Holds the watchlist so the search results and the Tracked tab stay in sync. */
export function TrackingProvider({ children }) {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ telegram: false, intervalMinutes: 60 });
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const { items, ...rest } = await fetchTracked();
      setItems(items); setMeta(rest); setError(null);
    } catch (e) { setError(e.message); }
    setLoaded(true);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const value = useMemo(() => ({
    items, meta, error, loaded, refresh,
    find: (site, url) => items.find((t) => t.site === site && t.url === url),
    async track(site, query, product) {
      const t = await trackProduct(site, query, product);
      setItems((prev) => (prev.some((x) => x.id === t.id) ? prev : [t, ...prev]));
    },
    async untrack(id) {
      await untrackProduct(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
    },
    replace: (t) => setItems((prev) => prev.map((x) => (x.id === t.id ? t : x))),
  }), [items, meta, error, loaded, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
