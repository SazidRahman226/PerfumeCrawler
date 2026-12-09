import { readFile } from "node:fs/promises";

const URL_RE = /https?:\/\/[^\s<>")\]]+/g;
const HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** Parse unique shop base URLs (scheme://host) out of markdown text. */
export function parseLinks(text) {
  text = text.replace(/<!--[\s\S]*?-->/g, "");
  const bases = [];
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*[#>]/.test(line)) continue;
    for (const raw of line.match(URL_RE) ?? []) {
      let p;
      try {
        p = new URL(raw.replace(/[.,;]+$/, ""));
      } catch {
        continue;
      }
      if (!HOST_RE.test(p.host.toLowerCase())) continue; // skips placeholders like https://...
      const base = `${p.protocol}//${p.host}`;
      if (!bases.includes(base)) bases.push(base);
    }
  }
  return bases;
}

export const readLinks = async (path) => parseLinks(await readFile(path, "utf8"));

export const shopName = (base) => new URL(base).host.replace(/^www\./, "");
