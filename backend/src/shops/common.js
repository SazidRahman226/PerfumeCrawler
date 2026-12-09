/** Derive product-level price/availability from its sizes. */
export function finalizeVariants(res) {
  const vs = res.variants;
  if (!vs.length) return;
  res.available = vs.some((v) => v.available);
  const inStock = vs.filter((v) => v.available && v.price != null).map((v) => v.price);
  const priced = inStock.length ? inStock : vs.filter((v) => v.price != null).map((v) => v.price);
  if (priced.length) {
    res.price = Math.min(...priced);
    res.regular_price = null;
  }
}

/** Extract the first balanced JSON object/array starting at index i of s. */
export function extractJson(s, i) {
  const open = s[i];
  const close = open === "{" ? "}" : "]";
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return JSON.parse(s.slice(i, j + 1));
  }
  throw new Error("unterminated JSON");
}

export const MAX_PAGE_FETCHES = 10; // max product pages read per search
