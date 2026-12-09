import { decode } from "./entities.js";

export const tokens = (text) => decode(String(text ?? "")).toLowerCase().match(/[a-z0-9]+/g) ?? [];

// Filler words people type that shops often leave out of product names.
const STOPWORDS = new Set(["the", "a", "an", "of", "by", "for", "and", "&", "de", "la", "le", "les", "du", "di", "pour"]);

/** Query words that matter for matching (filler dropped, unless nothing else is left). */
export function keyTokens(query) {
  const t = tokens(query);
  const core = t.filter((w) => !STOPWORDS.has(w));
  return core.length ? core : t;
}

/**
 * Search strings to send to a shop, most specific first. Shop search engines usually
 * require every word to appear, so an extra word such as "the" hides the product. We also
 * try the query without filler words, then the most distinctive single words, and rank
 * everything locally with matchScore.
 */
export function searchVariants(query) {
  const full = tokens(query).join(" ");
  const core = keyTokens(query);
  const out = [full, core.join(" ")];
  if (core.length > 1) {
    out.push(core.slice(0, 2).join(" "));
    out.push(...core.filter((w) => w.length >= 4).sort((a, b) => b.length - a.length).slice(0, 2));
  }
  return [...new Set(out.filter(Boolean))];
}

export function matchScore(query, name) {
  const q = keyTokens(query);
  if (!q.length) return 0;
  const nameTokens = tokens(name);
  const joined = nameTokens.join("");
  const hits = q.filter((t) => nameTokens.includes(t) || (t.length > 3 && joined.includes(t))).length;
  return hits / q.length;
}

/** Single word: must match; multi-word: at least half the words must match. */
export const keep = (query, score) => score >= (tokens(query).length === 1 ? 1 : 0.5);

export function cleanHtml(s) {
  if (!s) return null;
  const out = decode(String(s).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return out || null;
}
