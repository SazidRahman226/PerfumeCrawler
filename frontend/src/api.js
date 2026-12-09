const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

async function request(path, options) {
  const r = await fetch(`${BASE}${path}`, options);
  if (!r.ok) {
    const msg = await r.json().then((b) => b.error).catch(() => null);
    throw new Error(msg ?? `Server error ${r.status}`);
  }
  return r.status === 204 ? null : r.json();
}
const send = (method, body) => ({
  method, ...(body && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
});

export const fetchShops = () => request("/api/shops");
export const searchShop = (site, q) =>
  request(`/api/search?site=${encodeURIComponent(site)}&q=${encodeURIComponent(q)}`);

export const fetchTracked = () => request("/api/tracked");
export const trackProduct = (site, query, product) => request("/api/tracked", send("POST", { site, query, product }));
export const untrackProduct = (id) => request(`/api/tracked/${id}`, send("DELETE"));
export const checkTracked = (id) => request(`/api/tracked/${id}/check`, send("POST"));
export const testNotification = () => request("/api/tracked/test-notification", send("POST"));
