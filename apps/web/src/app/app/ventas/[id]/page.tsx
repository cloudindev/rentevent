import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, Receipt, ShieldCheck } from "lucide-react";
import { asc, contacts, eq, invoiceSeries } from "@rentevent/db";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { InvoiceActions } from "@/components/finance/invoice-actions";
import { InvoiceEditor, Totals } from "@/components/finance/invoice-editor";
import { InvoiceStatus, PAYMENT_METHODS } from "@/components/finance/status";
import { cn, formatDate, formatEUR, formatNumber } from "@/lib/utils";
import { daysUntil, deadlineTone, proformaDeadline } from "@/lib/proforma";
import { todayMadrid } from "@/server/finance/calc";
import { clientWhatsAppPhone } from "@/server/contact-phone";
import { tenantDb } from "@/server/context";
import { invoiceTotals, lineNet } from "@/server/finance/calc";
import { INVOICE_KIND_LABELS, SERIES_CODE, clientSnapshot, parseLines, type ClientSnapshot, type InvoiceKind } from "@/server/finance/invoicing";
import { tenantPricing } from "@/server/orders";
import { bankAccountOptions, clientOptions, invoiceDetail } from "@/server/finance/queries";

export const metadata: Metadata = { title: "Factura" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await tenantDb(async (tx) => {
    const d = await invoiceDetail(tx, id);
    if (!d) return null;
    const draft = !d.inv.fullNumber && !d.inv.proformaNumber;
    const [clients, accounts, email, liveClient, series, pricing, phone] = await Promise.all([
      clientOptions(tx),
      bankAccountOptions(tx),
      d.inv.clientId ? tx.select({ email: contacts.email }).from(contacts).where(eq(contacts.id, d.inv.clientId)).then((r) => r[0]?.email ?? null) : null,
      d.inv.clientSnapshot ? null : clientSnapshot(tx, d.inv.clientId),
      draft
        ? tx
            .select({ id: invoiceSeries.id, code: invoiceSeries.code, name: invoiceSeries.name, year: invoiceSeries.year })
            .from(invoiceSeries)
            .where(eq(invoiceSeries.kind, d.inv.kind))
            .orderBy(asc(invoiceSeries.code))
        : [],
      draft ? tenantPricing(tx).then((p) => p.pricing.vatRate) : 21,
      clientWhatsAppPhone(tx, d.inv.clientId),
    ]);
    return { ...d, clients, accounts, email, liveClient, series, generalVat: pricing, phone };
  }, "finanzas");
  if (!data) notFound();
  const { inv } = data;
  const lines = parseLines(inv.lines);
  const totals = invoiceTotals(lines);
  // a pro forma is no longer editable (it was sent as is); "Modificar" turns it back into a draft
  const proforma = !inv.fullNumber && !!inv.proformaNumber;
  const draft = !inv.fullNumber && !proforma;
  const client = (inv.clientSnapshot as ClientSnapshot | null) ?? data.liveClient;
  const today = todayMadrid();
  const deadline = proforma ? proformaDeadline({ kind: inv.kind, serviceEnd: data.order?.serviceEnd ?? null, proformaDate: inv.proformaDate, clientTaxId: client?.taxId ?? null }) : null;
  const deadlineDays = deadline?.date ? daysUntil(deadline.date, today) : null;
  // custom series of this kind, one entry per code (the issue year's series is used when it is emitted)
  const defaultCode = SERIES_CODE[inv.kind as InvoiceKind];
  const year = new Date().getFullYear();
  const byCode = new Map<string, (typeof data.series)[number]>();
  for (const s of data.series) {
    if (s.code === defaultCode && s.id !== inv.seriesId) continue;
    const prev = byCode.get(s.code);
    if (s.id === inv.seriesId || !prev || (prev.id !== inv.seriesId && Math.abs(s.year - year) < Math.abs(prev.year - year))) byCode.set(s.code, s);
  }
  const pickableSeries = [...byCode.values()];
  const title = proforma ? `${inv.kind === "anticipo" ? "Proforma de anticipo" : "Proforma"} ${inv.proformaNumber}` : `${INVOICE_KIND_LABELS[inv.kind] ?? "Factura"} ${inv.fullNumber ?? "· borrador"}`;

  return (
    <>
      <PageHeader icon={Receipt} back={{ href: "/app/ventas", label: "Ventas" }} title={title}>
        <InvoiceStatus status={inv.status} draft={!inv.fullNumber} proforma={proforma} overdue={proforma && !!inv.dueDate && inv.dueDate < today} />
        <InvoiceActions
          invoice={{
            id: inv.id,
            fullNumber: inv.fullNumber,
            proformaNumber: inv.proformaNumber,
            status: inv.status,
            kind: inv.kind,
            total: Number(inv.total),
            paid: Number(inv.paid),
            clientEmail: client?.email ?? data.email,
            clientPhone: data.phone,
            rectified: data.rectifiedBy.length > 0,
          }}
          accounts={data.accounts}
        />
      </PageHeader>
      <PageBody className="max-w-6xl">
        <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
          <div className="space-y-5">
            {deadline && (
              <div
                className={cn(
                  "flex gap-3 rounded-xl border px-4 py-3 text-sm",
                  deadlineDays != null && deadlineTone(deadlineDays) === "danger" ? "border-danger/30 bg-danger-bg text-danger" : deadlineDays != null && deadlineTone(deadlineDays) === "warning" ? "border-warning/30 bg-warning-bg text-warning" : "bg-subtle",
                )}
              >
                <CalendarClock className="mt-0.5 size-4 shrink-0" />
                <div className="space-y-1">
                  {deadline.rule === "anticipo" ? (
                    <p>
                      <span className="font-medium">Un anticipo se factura al cobrarlo.</span> Registra el cobro y se emitirá la factura de anticipo con la fecha de ese día.
                    </p>
                  ) : (
                    <>
                      <p className="font-medium">
                        {deadlineDays! < 0
                          ? `El plazo legal para emitir la factura terminó el ${formatDate(deadline.date)}: emítela ya.`
                          : deadlineDays === 0
                            ? "Hoy es el último día para emitir la factura."
                            : `Emite la factura antes del ${formatDate(deadline.date)} (${deadlineDays} día${deadlineDays === 1 ? "" : "s"}), aunque no se haya cobrado.`}
                      </p>
                      <p className="text-muted-foreground">
                        {deadline.rule === "empresa"
                          ? `Cliente empresa u organismo: la factura se emite antes del día 16 del mes siguiente al servicio (${formatDate(deadline.serviceDate)}).`
                          : `Cliente particular o sin NIF de empresa: la factura se emite en el momento del servicio (${formatDate(deadline.serviceDate)}).`}{" "}
                        La proforma no retrasa el IVA, que se devenga con el servicio.
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}
            {draft ? (
              <Card>
                <CardHeader>
                  <CardTitle>Borrador</CardTitle>
                </CardHeader>
                <CardContent>
                  <InvoiceEditor
                    invoiceId={inv.id}
                    clients={data.clients}
                    series={pickableSeries}
                    defaultSeriesCode={defaultCode}
                    generalVat={data.generalVat}
                    initial={{ clientId: inv.clientId, seriesId: inv.seriesId, lines, notes: inv.notes, dueDate: inv.dueDate }}
                  />
                </CardContent>
              </Card>
            ) : (
              <>
                <Table>
                  <THead>
                    <TR>
                      <TH>Concepto</TH>
                      <TH className="text-right">Cant.</TH>
                      <TH className="text-right">Precio</TH>
                      <TH className="text-right">Dto.</TH>
                      <TH className="text-right">IVA</TH>
                      <TH className="text-right">Importe</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {lines.map((l, i) => (
                      <TR key={i}>
                        <TD>{l.description}</TD>
                        <TD className="text-right tabular">{formatNumber(l.quantity)}</TD>
                        <TD className="text-right tabular">{formatEUR(l.unitPrice)}</TD>
                        <TD className="text-right tabular">{l.discountPct ? `${formatNumber(l.discountPct)} %` : "—"}</TD>
                        <TD className="text-right tabular">{l.taxRate} %</TD>
                        <TD className="text-right tabular font-medium">{formatEUR(lineNet(l))}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
                <div className="flex justify-end">
                  <Totals totals={totals} paid={Number(inv.paid)} />
                </div>
                {inv.notes && <p className="rounded-xl border bg-subtle p-4 text-sm text-muted-foreground">{inv.notes}</p>}
              </>
            )}

            {inv.fullNumber && (
              <Card>
                <CardHeader>
                  <CardTitle>Cobros</CardTitle>
                </CardHeader>
                <CardContent>
                  {data.payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Todavía no hay cobros registrados.</p>
                  ) : (
                    <ul className="divide-y text-sm">
                      {data.payments.map((p) => (
                        <li key={p.id} className="flex items-center justify-between py-2">
                          <span>
                            {formatDate(p.paidOn)} · {PAYMENT_METHODS[p.method] ?? p.method}
                            {p.reference ? <span className="text-muted-foreground"> · {p.reference}</span> : null}
                          </span>
                          <span className="tabular font-medium">{formatEUR(Number(p.amount))}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          <aside className="space-y-4">
            <Card>
              <CardContent className="space-y-3 pt-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Cliente</p>
                  <p className="font-medium">{client?.legalName || client?.name || "Sin cliente"}</p>
                  {client?.taxId ? <p>NIF {client.taxId}</p> : <p className="text-warning">Sin NIF</p>}
                  {client?.address && <p className="text-muted-foreground">{client.address}</p>}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Fecha</p>
                    <p className="tabular">{(proforma ? inv.proformaDate : inv.issueDate) ? formatDate((proforma ? inv.proformaDate : inv.issueDate)!) : "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Vencimiento</p>
                    <p className="tabular">{inv.dueDate ? formatDate(inv.dueDate) : "—"}</p>
                  </div>
                </div>
                {inv.fullNumber && inv.proformaNumber && (
                  <div>
                    <p className="text-xs text-muted-foreground">Proforma</p>
                    <p className="tabular">
                      {inv.proformaNumber} · {inv.proformaDate ? formatDate(inv.proformaDate) : ""}
                    </p>
                  </div>
                )}
                {data.order && (
                  <div>
                    <p className="text-xs text-muted-foreground">Pedido</p>
                    <Link className="text-link hover:underline" href={`/app/pedidos/${data.order.id}`}>
                      {data.order.number} · {data.order.title}
                    </Link>
                  </div>
                )}
                {data.rectifies && (
                  <div>
                    <p className="text-xs text-muted-foreground">Rectifica a</p>
                    <Link className="text-link hover:underline" href={`/app/ventas/${data.rectifies.id}`}>
                      {data.rectifies.fullNumber}
                    </Link>
                    {inv.rectificationReason && <p className="text-muted-foreground">{inv.rectificationReason}</p>}
                  </div>
                )}
                {data.rectifiedBy.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground">Rectificada por</p>
                    {data.rectifiedBy.map((r) => (
                      <Link key={r.id} className="block text-link hover:underline" href={`/app/ventas/${r.id}`}>
                        {r.fullNumber ?? "Borrador"}
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            {inv.fullNumber && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-muted-foreground" /> Registro Verifactu
                  </CardTitle>
                  <Badge>{inv.verifactuStatus === "simulada" ? "Simulado" : inv.verifactuStatus.replace("_", " ")}</Badge>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Huella</p>
                    <p className="break-all font-mono">{inv.recordHash ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Huella anterior</p>
                    <p className="break-all font-mono">{inv.previousHash ?? "Primer registro"}</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </aside>
        </div>
      </PageBody>
    </>
  );
}
