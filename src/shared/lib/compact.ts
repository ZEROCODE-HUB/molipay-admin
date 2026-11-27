/** Formatos cortos para tableros (es-AR). Solo presentacion. */

/** "$ 1,2 M" para ejes y tarjetas. */
export function compactMoney(n: number): string {
  const a = Math.abs(n);
  const f = (v: number, d: number) => v.toFixed(d).replace(".", ",");
  if (a >= 1e9) return `$ ${f(n / 1e9, 2)} MM`;
  if (a >= 1e6) return `$ ${f(n / 1e6, 2)} M`;
  if (a >= 1e3) return `$ ${f(n / 1e3, 1)} mil`;
  return `$ ${Math.round(n).toLocaleString("es-AR")}`;
}

/** 0.125 -> "12,5%". Sin valor: "—". */
export const percent = (n: number | null, digits = 1) =>
  n == null ? "—" : `${(n * 100).toFixed(digits).replace(".", ",")}%`;
