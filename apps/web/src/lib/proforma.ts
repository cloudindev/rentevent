/**
 * Legal deadline to turn a pro forma into the invoice (art. 11 RD 1619/2012, Reglamento de facturación):
 * - the recipient is a business or a public body: before day 16 of the month after the service (last day: the 15th);
 * - otherwise (a private person, or no tax id): when the service is provided;
 * - an advance payment (anticipo) accrues VAT when it is collected, so it is invoiced on payment.
 * The pro forma itself has no fiscal value: it never delays the VAT.
 */
export type ProformaDeadline =
  | { rule: "empresa" | "particular"; date: string; serviceDate: string }
  | { rule: "anticipo"; date: null; serviceDate: null };

/** Spanish tax ids of legal entities start with these letters (NIF of companies, associations, public bodies…). */
const ENTITY_TAX_ID = /^[ABCDEFGHJNPQRSUVW]/i;

export const isBusinessTaxId = (taxId: string | null | undefined) => !!taxId && ENTITY_TAX_ID.test(taxId.trim());

/** Calendar date (YYYY-MM-DD) in Madrid. */
export const madridDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d);

export function proformaDeadline(input: { kind: string; serviceEnd: Date | string | null; proformaDate: string | null; clientTaxId: string | null }): ProformaDeadline | null {
  if (input.kind === "anticipo") return { rule: "anticipo", date: null, serviceDate: null };
  const service = input.serviceEnd ? (typeof input.serviceEnd === "string" ? input.serviceEnd.slice(0, 10) : madridDate(input.serviceEnd)) : input.proformaDate;
  if (!service) return null;
  if (!isBusinessTaxId(input.clientTaxId)) return { rule: "particular", date: service, serviceDate: service };
  const [y, m] = service.split("-").map(Number);
  const next = new Date(Date.UTC(y!, m!, 15)); // month index m = the following month
  return { rule: "empresa", date: next.toISOString().slice(0, 10), serviceDate: service };
}

/** Whole days from `today` to `date` (negative once it has passed). */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export type DeadlineTone = "danger" | "warning" | "neutral";
/** Passed or due today: danger; within a week: warning. */
export const deadlineTone = (days: number): DeadlineTone => (days <= 0 ? "danger" : days <= 7 ? "warning" : "neutral");
