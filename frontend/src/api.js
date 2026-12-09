const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

async function request(path) {
  const r = await fetch(`${BASE}${path}`);
  if (!r.ok) throw new Error(`Server error ${r.status}`);
  return r.json();
}

export const fetchShops = () => request("/api/shops");
export const searchShop = (site, q) =>
  request(`/api/search?site=${encodeURIComponent(site)}&q=${encodeURIComponent(q)}`);
