export function money(n, cur) {
  if (n == null) return "—";
  const symbol = !cur || cur === "BDT" ? "৳" : `${cur} `;
  return symbol + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
