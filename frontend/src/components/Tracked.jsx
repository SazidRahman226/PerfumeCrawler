import { useEffect, useState } from "react";
import { checkTracked, testNotification } from "../api.js";
import { money } from "../format.js";
import { useTracking } from "../tracking.jsx";

const ago = (iso) => {
  if (!iso) return "never";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

function Item({ t }) {
  const tracking = useTracking();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const snap = t.snapshot ?? { variants: [] };
  const first = t.history?.[0]?.price;
  const change = first != null && snap.price != null && snap.price !== first ? Math.round((snap.price / first - 1) * 100) : 0;

  async function run(fn) {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(e.message); }
    setBusy(false);
  }

  return (
    <article className="product tracked">
      {t.image ? <img src={t.image} alt="" loading="lazy" /> : <div className="noimg" aria-hidden="true" />}
      <div className="product-body">
        <a className="name" href={t.url} target="_blank" rel="noopener noreferrer">{t.name}</a>
        <div className="meta">
          <span className="muted">{t.shop}</span>
          {snap.price != null && <span className="price">{snap.variants.length ? "from " : ""}{money(snap.price, t.currency)}</span>}
          {change !== 0 && <span className={`badge ${change < 0 ? "ok" : "bad"}`}>{change > 0 ? "+" : ""}{change}% since tracked</span>}
          {t.lowestPrice != null && <span className="muted">lowest seen {money(t.lowestPrice, t.currency)}</span>}
        </div>
        {snap.variants.length > 0 && (
          <div className="muted sizes">
            {snap.variants.map((v) => `${v.name} ${money(v.price, t.currency)}${v.available ? "" : " (sold out)"}`).join(" · ")}
          </div>
        )}
        {t.lastDrop && (
          <div className="drop">
            📉 {t.lastDrop.items.map((d) => `${d.label}: ${money(d.from, t.currency)} → ${money(d.to, t.currency)}`).join(", ")}
            <span className="muted"> · {ago(t.lastDrop.at)}{t.lastDrop.notified ? "" : " · not sent to Telegram"}</span>
          </div>
        )}
        {(t.lastError || error) && <div className="empty err small">Last check failed: {error ?? t.lastError}</div>}
        <div className="meta actions">
          <span className="muted">checked {ago(t.lastCheckedAt)}</span>
          <button type="button" className="linkbtn" disabled={busy}
            onClick={() => run(async () => tracking.replace(await checkTracked(t.id)))}>Check now</button>
          <button type="button" className="linkbtn danger" disabled={busy} onClick={() => run(() => tracking.untrack(t.id))}>Stop tracking</button>
        </div>
      </div>
    </article>
  );
}

export default function Tracked() {
  const tracking = useTracking();
  const [test, setTest] = useState(null);

  useEffect(() => {
    tracking.refresh();
    const id = setInterval(tracking.refresh, 60_000);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function sendTest() {
    setTest("Sending…");
    try { setTest((await testNotification()).sent ? "Sent. Check Telegram." : "Telegram rejected the message."); }
    catch (e) { setTest(e.message); }
  }

  if (tracking.error) return <div className="empty err">Couldn’t load tracked products ({tracking.error}).</div>;
  return (
    <>
      <div className="toolbar">
        <div className="summary">
          Checked every {tracking.meta.intervalMinutes} min.{" "}
          {tracking.meta.telegram
            ? <>Telegram alerts on. <button type="button" className="linkbtn" onClick={sendTest}>Send test message</button> {test}</>
            : <>Telegram isn’t set up, so drops only show here. Set <code>TELEGRAM_BOT_TOKEN</code> and <code>TELEGRAM_CHAT_ID</code> on the backend.</>}
        </div>
      </div>
      <div className="results">
        {tracking.loaded && !tracking.items.length && (
          <div className="empty">Nothing tracked yet. Search for a perfume and press “Track price” on a result.</div>
        )}
        {tracking.items.length > 0 && <section className="shop found">{tracking.items.map((t) => <Item key={t.id} t={t} />)}</section>}
      </div>
    </>
  );
}
