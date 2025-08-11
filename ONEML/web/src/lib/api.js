const API = "/api"; // Firebase rewrite -> Cloud Function

export async function fetchMeta() {
  const r = await fetch(`${API}/meta`);
  return r.json();
}

export async function searchProducts(params = {}) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${API}/products?${qs}`);
  return r.json();
}

export function pourCost({ price, size, ml }) {
  if (!price || !size || !ml) return 0;
  return (Number(price) / Number(size)) * Number(ml);
}

export function currency(n) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(n || 0);
}
