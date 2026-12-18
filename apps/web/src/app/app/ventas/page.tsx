import type { Metadata } from "next";
import Link from "next/link";
import { Download, Receipt } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { FilterBar } from "@/components/finance/filter-bar";
import { NewInvoiceDialog, NewSeriesDialog } from "@/components/finance/new-invoice-dialog";
import { InvoiceStatus, Kpi } from "@/components/finance/status";
import { cn, formatDate, formatEUR } from "@/lib/utils";
import { daysUntil, deadlineTone, proformaDeadline } from "@/lib/proforma";
import { todayMadrid } from "@/server/finance/calc";
import { DEFAULT_PRICING } from "@rentevent/core";
import { tenantSettings } from "@rentevent/db";
import { tenantDb } from "@/server/context";
import { INVOICE_KIND_LABELS, refreshOverdue } from "@/server/finance/invoicing";
import { clientOptions, invoiceableOrders, listInvoices, listSeries, receivablesSummary } from "@/server/finance/queries";

export const metadata: Metadata = { title: "Ventas" };

type SP = { vista?: string; estado?: string; serie?: string; desde?: string; hasta?: string; q?: string; pedido?: string };

const TABS = [
  { key: "facturas", label: "Facturas" },
  { key: "proformas", label: "Proformas" },
  { key: "anticipos", label: "Anticipos" },
  { key: "rectificativas", label: "Rectificativas" },
  { key: "series", label: "Series" },
];

export default async function SalesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const vista = TABS.some((t) => t.key === sp.vista) ? sp.vista! : "facturas";
  const data = await tenantDb(async (tx) => {
    await refreshOverdue(tx);
    const tipo = vista === "anticipos" ? "anticipo" : vista === "rectificativas" ? "rectificativa" : vista === "facturas" ? "normal" : undefined;
    const [rows, series, orders, clients, summary, [st]] = await Promise.all([
      vista === "series" ? Promise.resolve([]) : listInvoices(tx, vista === "proformas" ? { ...sp, estado: "proforma" } : { ...sp, tipo }),
      listSeries(tx),
      invoiceableOrders(tx),
      clientOptions(tx),
      receivablesSummary(tx),
      tx.select({ pricing: tenantSettings.pricing }).from(tenantSettings),
    ]);
    return { rows, series, orders, clients, summary, depositPct: (st?.pricing as { depositPct?: number } | undefined)?.depositPct ?? DEFAULT_PRICING.depositPct };
  }, "finanzas");

  const today = todayMadrid();
  const totals = data.rows.reduce((a, r) => ({ base: a.base + Number(r.subtotal), total: a.total + Number(r.total), pend: a.pend + (r.fullNumber && r.status !== "anulada" ? Number(r.total) - Number(r.paid) : 0) }), { base: 0, total: 0, pend: 0 });
  const year = new Date().getFullYear();
  const exportHref = `/app/ventas/export?desde=${sp.desde ?? `${year}-01-01`}&hasta=${sp.hasta ?? `${year}-12-31`}`;

  return (
    <>
      <PageHeader icon={Receipt} title="Ventas" subtitle="Facturas, proformas, anticipos, rectificativas y cobros">
        <Button asChild variant="outline" size="sm">
          <a href={exportHref}>
            <Download /> Libro de emitidas
          </a>
        </Button>
        {vista === "series" ? <NewSeriesDialog /> : <NewInvoiceDialog orders={data.orders} clients={data.clients} defaultOrderId={sp.pedido} depositPct={data.depositPct} />}
      </PageHeader>
      <PageBody>
        <div className="grid gap-3 sm:grid-cols-4">
          <Kpi label="Pendiente de cobro" value={formatEUR(data.summary.pending)} />
          <Kpi label="Vencido" value={formatEUR(data.summary.overdue)} tone={data.summary.overdue > 0 ? "danger" : undefined} hint={`${data.summary.overdueCount} factura${data.summary.overdueCount === 1 ? "" : "s"}`} />
          <Kpi label="Proformas sin facturar" value={formatEUR(data.summary.proformas)} hint={`${data.summary.proformaCount} proforma${data.summary.proformaCount === 1 ? "" : "s"} · ${data.summary.drafts} borrador${data.summary.drafts === 1 ? "" : "es"}`} />
          <Kpi label="Base en la vista" value={formatEUR(totals.base)} hint={`${data.rows.length} documentos`} />
        </div>

        <nav className="flex gap-1 border-b" aria-label="Vistas de ventas">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/app/ventas?vista=${t.key}`}
              aria-current={vista === t.key ? "page" : undefined}
              className={cn("-mb-px border-b-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground", vista === t.key ? "border-foreground font-medium text-foreground" : "border-transparent")}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {vista === "series" ? (
          data.series.length === 0 ? (
            <EmptyState icon={Receipt} title="Sin series" description="Las series se crean automáticamente al emitir la primera factura del año." />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Código</TH>
                  <TH>Nombre</TH>
                  <TH>Tipo</TH>
                  <TH>Año</TH>
                  <TH className="text-right">Siguiente número</TH>
                </TR>
              </THead>
              <TBody>
                {data.series.map((s) => (
                  <TR key={s.id}>
                    <TD className="font-medium">{s.code}</TD>
                    <TD>{s.name}</TD>
                    <TD>{INVOICE_KIND_LABELS[s.kind] ?? s.kind}</TD>
                    <TD className="tabular">{s.year}</TD>
                    <TD className="text-right tabular">
                      {s.code}
                      {s.year}-{String(s.nextNumber).padStart(4, "0")}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )
        ) : (
          <>
            <FilterBar
              resetHref={`/app/ventas?vista=${vista}`}
              hidden={{ vista }}
              values={sp}
              fields={[
                { type: "search", name: "q", placeholder: "Número, cliente o NIF" },
                {
                  type: "select",
                  name: "estado",
                  label: "Estado",
                  options: [
                    { value: "borrador", label: "Borrador" },
                    { value: "proforma", label: "Proforma" },
                    { value: "emitida", label: "Emitida" },
                    { value: "vencida", label: "Vencida" },
                    { value: "cobrada", label: "Cobrada" },
                    { value: "anulada", label: "Anulada" },
                  ],
                },
                { type: "select", name: "serie", label: "Serie", options: data.series.map((s) => ({ value: s.id, label: `${s.code} ${s.year}` })) },
                { type: "date", name: "desde", label: "Desde" },
                { type: "date", name: "hasta", label: "Hasta" },
              ]}
            />
            {data.rows.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title={vista === "anticipos" ? "Sin anticipos" : vista === "rectificativas" ? "Sin rectificativas" : vista === "proformas" ? "Sin proformas pendientes" : "Sin facturas"}
                description={
                  vista === "facturas"
                    ? "Crea una factura desde un pedido confirmado o en blanco."
                    : vista === "proformas"
                      ? "Crea una factura desde un pedido y pulsa «Generar proforma» para pedir el pago al cliente. Al cobrarla se convierte en factura."
                      : "Cambia los filtros o crea una desde un pedido."
                }
              />
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>Número</TH>
                    <TH>Fecha</TH>
                    <TH>Cliente</TH>
                    <TH>Pedido</TH>
                    <TH>Vencimiento</TH>
                    <TH className="text-right">Base</TH>
                    <TH className="text-right">Total</TH>
                    <TH className="text-right">Pendiente</TH>
                    <TH>Estado</TH>
                  </TR>
                </THead>
                <TBody>
                  {data.rows.map((r) => {
                    const proforma = !r.fullNumber && !!r.proformaNumber;
                    const pending = r.fullNumber && r.status !== "anulada" ? Number(r.total) - Number(r.paid) : 0;
                    const dl = proforma ? proformaDeadline({ kind: r.kind, serviceEnd: r.serviceEnd, proformaDate: r.proformaDate, clientTaxId: r.clientTaxId }) : null;
                    const dlDays = dl?.date ? daysUntil(dl.date, today) : null;
                    return (
                      <TR key={r.id} className="relative">
                        <TD className="whitespace-nowrap font-medium">
                          <Link href={`/app/ventas/${r.id}`} className="after:absolute after:inset-0">
                            {r.fullNumber ?? r.proformaNumber ?? <span className="text-muted-foreground">Borrador</span>}
                          </Link>
                          {r.kind !== "normal" && (vista === "facturas" || vista === "proformas") && <Badge className="ml-2">{INVOICE_KIND_LABELS[r.kind]}</Badge>}
                        </TD>
                        <TD className="tabular whitespace-nowrap">{(r.issueDate ?? r.proformaDate) ? formatDate((r.issueDate ?? r.proformaDate)!) : "—"}</TD>
                        <TD className="max-w-56 truncate">{r.clientName ?? "—"}</TD>
                        <TD className="tabular text-muted-foreground">{r.orderNumber ?? "—"}</TD>
                        <TD className={cn("tabular whitespace-nowrap", (r.status === "vencida" || (proforma && r.dueDate && r.dueDate < today)) && "text-danger")}>{r.dueDate ? formatDate(r.dueDate) : "—"}</TD>
                        <TD className="text-right tabular">{formatEUR(Number(r.subtotal))}</TD>
                        <TD className="text-right tabular font-medium">{formatEUR(Number(r.total))}</TD>
                        <TD className="text-right tabular">{pending > 0.005 ? formatEUR(pending) : proforma ? <span className="text-muted-foreground">{formatEUR(Number(r.total))}</span> : "—"}</TD>
                        <TD>
                          <InvoiceStatus status={r.status} draft={!r.fullNumber} proforma={proforma} overdue={proforma && !!r.dueDate && r.dueDate < today} />
                          {dl?.date && dlDays != null && (
                            <p className={cn("mt-0.5 whitespace-nowrap text-xs", deadlineTone(dlDays) === "danger" ? "text-danger" : deadlineTone(dlDays) === "warning" ? "text-warning" : "text-muted-foreground")}>
                              {dlDays < 0 ? `Facturar ya (plazo ${formatDate(dl.date)})` : `Facturar antes del ${formatDate(dl.date)}`}
                            </p>
                          )}
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
                <tfoot>
                  <tr className="border-t bg-subtle text-sm">
                    <td colSpan={5} className="px-4 py-2.5 text-muted-foreground">
                      {data.rows.length} documentos
                    </td>
                    <td className="px-4 py-2.5 text-right tabular font-medium">{formatEUR(totals.base)}</td>
                    <td className="px-4 py-2.5 text-right tabular font-medium">{formatEUR(totals.total)}</td>
                    <td className="px-4 py-2.5 text-right tabular font-medium">{formatEUR(totals.pend)}</td>
                    <td />
                  </tr>
                </tfoot>
              </Table>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}
