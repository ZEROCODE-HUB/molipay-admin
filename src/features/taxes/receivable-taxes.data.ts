/** Monto de impuesto: "$ 1.234,56". */
export function formatTaxAmount(n: number) {
  return `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
