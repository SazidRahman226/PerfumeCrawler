import test from "node:test";
import assert from "node:assert/strict";
import { keep, matchScore, searchVariants, tokens } from "../src/lib/text.js";
import { parseLinks } from "../src/lib/links.js";

test("tokens decode entities and lowercase", () => {
  assert.deepEqual(tokens("Bleu &amp; De Chanel"), ["bleu", "de", "chanel"]);
});

test("filler words do not hurt matching", () => {
  assert.equal(matchScore("the one", "Dolce Gabbana The One EDP"), 1);
  assert.equal(matchScore("lattafa khamrah", "Lattafa Khamrah 100ml"), 1);
  assert.equal(matchScore("lattafa khamrah", "Lattafa Asad"), 0.5);
});

test("keep: single word must match, multi-word needs half", () => {
  assert.equal(keep("khamrah", 0.5), false);
  assert.equal(keep("lattafa khamrah", 0.5), true);
});

test("searchVariants goes from specific to loose", () => {
  const v = searchVariants("the lattafa khamrah");
  assert.equal(v[0], "the lattafa khamrah");
  assert.ok(v.includes("lattafa khamrah"));
  assert.ok(v.includes("khamrah"));
});

test("parseLinks handles bullets, markdown links, comments and placeholders", () => {
  const md = `# title\n<!-- - https://hidden.com/ -->\n- https://a.com/\n- [B](https://www.b.com.bd/x)\n> https://quoted.com\nhttps://...\n- https://a.com/again`;
  assert.deepEqual(parseLinks(md), ["https://a.com", "https://www.b.com.bd"]);
});
