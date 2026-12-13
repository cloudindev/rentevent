/**
 * The note printed under the quote lines. It depends on the quote, not on the company:
 * every amount covers the whole event, and per-day items say how many days they were priced for.
 */
export function quotePriceNote(rows: { priceMode: string }[], days: number): string {
  const d = Math.max(1, days);
  const daysText = `${d} día${d === 1 ? "" : "s"} de uso`;
  const base = `Los importes presupuestados corresponden a la duración total del evento (${daysText}).`;
  return rows.some((r) => r.priceMode === "dia") ? `${base} Los artículos con tarifa por día se calculan para ${daysText}.` : base;
}
