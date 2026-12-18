"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { MoreHorizontal, Plus, Trash2 } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, type SavedView } from "@/components/app/data-table";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { ORDER_STATUS } from "@/components/app/order-status";
import { formatEUR, formatRange } from "@/lib/utils";
import { DeleteOrderDialog, type DeleteOrderInfo } from "./delete-order-dialog";

type Row = { id: string; number: string; title: string; status: string; periodStart: string; periodEnd: string; client: string; project: string; projectId: string | null; total: number | null; quoteCount: number; hasInvoices: boolean };

/** Why the row can't be deleted from the list (the server re-checks everything, e.g. delivery notes or warehouse movements). */
function deleteBlocker(r: Row) {
  if (r.status !== "borrador" && r.status !== "cancelado") return "Cancélalo primero: solo se eliminan pedidos en borrador o cancelados.";
  if (r.hasInvoices) return "Tiene facturas: no se puede eliminar.";
  return null;
}

export function OrdersTable({ rows, views, canCreate, canDelete }: { rows: Row[]; views: SavedView[]; canCreate: boolean; canDelete: boolean }) {
  const [toDelete, setToDelete] = useState<DeleteOrderInfo | null>(null);
  const columns = useMemo<ColumnDef<Row, unknown>[]>(
    () => [
      { accessorKey: "number", header: "Nº", cell: ({ getValue }) => <span className="tabular text-muted-foreground">{getValue() as string}</span> },
      { accessorKey: "title", header: "Pedido", cell: ({ row }) => <Link href={`/app/pedidos/${row.original.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{row.original.title}</Link> },
      { accessorKey: "client", header: "Cliente" },
      { accessorKey: "periodStart", header: "Carga – retorno", cell: ({ row }) => <span className="whitespace-nowrap">{formatRange(row.original.periodStart, row.original.periodEnd)}</span> },
      { accessorKey: "status", header: "Estado", filterFn: "equalsString", cell: ({ getValue }) => { const s = ORDER_STATUS[getValue() as string]; return <StatusPill tone={s?.tone ?? "neutral"}>{s?.label ?? (getValue() as string)}</StatusPill>; } },
      { accessorKey: "project", header: "Proyecto" },
      { accessorKey: "total", header: "Último presupuesto", meta: { align: "right" }, cell: ({ getValue }) => (getValue() != null ? formatEUR(getValue() as number) : <span className="text-muted-foreground">—</span>) },
      ...(canDelete
        ? [
            {
              id: "actions",
              header: () => <span className="sr-only">Acciones</span>,
              enableSorting: false,
              enableHiding: false,
              meta: { align: "right" },
              cell: ({ row }) => {
                const r = row.original;
                const blocked = deleteBlocker(r);
                return (
                  // keeps clicks in the menu (rendered in a portal, but inside the row in React's tree) from opening the order
                  <div onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Acciones del pedido ${r.number}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-72">
                        <DropdownMenuItem
                          disabled={!!blocked}
                          className="items-start text-danger"
                          onSelect={() => setToDelete({ id: r.id, number: r.number, title: r.title, quotes: r.quoteCount, shifts: null, projectName: r.project || null, projectGoes: null })}
                        >
                          <Trash2 className="mt-0.5" />
                          <span className="text-left">
                            <span className="block">Eliminar pedido</span>
                            <span className="block text-xs text-muted-foreground">{blocked ?? "Lo borra con sus presupuestos. No se puede deshacer."}</span>
                          </span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              },
            } satisfies ColumnDef<Row, unknown>,
          ]
        : []),
    ],
    [canDelete],
  );
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        entity="orders"
        views={views}
        getRowId={(r) => r.id}
        rowHref={(r) => `/app/pedidos/${r.id}`}
        searchPlaceholder="Buscar por número, título o cliente…"
        filters={[{ columnId: "status", label: "Estado", options: Object.entries(ORDER_STATUS).map(([value, s]) => ({ value, label: s.label })) }]}
        toolbar={canCreate && <Button size="sm" asChild><Link href="/app/pedidos/nuevo"><Plus /> Nuevo pedido</Link></Button>}
        empty="Aún no hay pedidos."
      />
      <DeleteOrderDialog order={toDelete} onOpenChange={(o) => !o && setToDelete(null)} />
    </>
  );
}
