import { useState } from "react";
import { useTracking } from "../tracking.jsx";

export default function TrackButton({ site, query, product }) {
  const tracking = useTracking();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const existing = tracking.find(site, product.url);

  async function toggle() {
    setBusy(true); setError(null);
    try {
      if (existing) await tracking.untrack(existing.id);
      else await tracking.track(site, query, product);
    } catch (e) { setError(e.message); }
    setBusy(false);
  }

  return (
    <span className="track">
      <button type="button" className={`trackbtn${existing ? " on" : ""}`} onClick={toggle} disabled={busy}
        aria-pressed={Boolean(existing)}
        title={existing ? "Stop watching this price" : "Get notified when the price drops"}>
        {existing ? "✓ Tracking" : "🔔 Track price"}
      </button>
      {error && <span className="muted"> {error}</span>}
    </span>
  );
}
