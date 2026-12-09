const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const telegramConfigured = () => Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

/** Send an HTML message to the configured chat. Returns true when Telegram accepted it. */
export async function sendTelegram(html) {
  if (!telegramConfigured()) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: process.env.TELEGRAM_CHAT_ID, text: html, parse_mode: "HTML", disable_web_page_preview: false,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) console.error(`[telegram] HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`); // never log the token
    return r.ok;
  } catch (e) {
    console.error(`[telegram] send failed: ${e.cause?.code ?? e.message}`);
    return false;
  }
}

export { esc as escapeHtml };
