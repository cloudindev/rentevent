import { and, eq, invoices, isNotNull, or, organization, systemDb, withTenant } from "@rentevent/db";
import { renderInvoicePdf } from "@/server/pdf/invoice";

/** Client-facing PDF of an issued invoice or a pro forma (the link sent by WhatsApp). The token is the only secret. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return new Response("No encontrado", { status: 404 });
  const [row] = await systemDb()
    .select({ id: invoices.id, tenantId: invoices.tenantId, tenantName: organization.name })
    .from(invoices)
    .innerJoin(organization, eq(organization.id, invoices.tenantId))
    .where(and(eq(invoices.publicToken, token), or(isNotNull(invoices.fullNumber), isNotNull(invoices.proformaNumber))));
  if (!row) return new Response("No encontrado", { status: 404 });
  const pdf = await withTenant(row.tenantId, (tx) => renderInvoicePdf(tx, row.id, row.tenantName));
  if (!pdf) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(pdf.buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdf.fileName}"`, "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" },
  });
}
