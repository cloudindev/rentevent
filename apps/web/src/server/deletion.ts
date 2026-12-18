import "server-only";
import {
  and,
  count,
  deliveryNotes,
  eq,
  files,
  inArray,
  invoices,
  isNull,
  itemUnits,
  jobReports,
  movements,
  ne,
  or,
  orders,
  projects,
  purchases,
  quotes,
  repairs,
  shifts,
  subrentals,
  tasks,
  timeEntries,
  venues,
  type Tx,
} from "@rentevent/db";

const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;

/** Order states that can be deleted for good: nothing was promised to the client or it was called off. */
export const DELETABLE_ORDER_STATUSES = ["borrador", "cancelado"] as const;

/**
 * The project created together with an order ("Nuevo pedido" without picking a project)
 * when nothing else hangs from it once that order is gone. Used by "Descartar" and "Eliminar pedido".
 */
export async function autoProjectLeftEmpty(tx: Tx, o: { id: string; projectId: string; createdAt: Date }) {
  const [p] = await tx.select().from(projects).where(eq(projects.id, o.projectId));
  if (!p || Math.abs(p.createdAt.getTime() - o.createdAt.getTime()) >= 60_000) return null;
  const busy =
    (await n(tx.select({ n: count() }).from(orders).where(and(eq(orders.projectId, p.id), ne(orders.id, o.id))))) +
    (await n(tx.select({ n: count() }).from(tasks).where(eq(tasks.projectId, p.id)))) +
    // the order's own shifts go with it
    (await n(tx.select({ n: count() }).from(shifts).where(and(eq(shifts.projectId, p.id), or(isNull(shifts.orderId), ne(shifts.orderId, o.id)))))) +
    (await n(tx.select({ n: count() }).from(invoices).where(eq(invoices.projectId, p.id)))) +
    (await n(tx.select({ n: count() }).from(purchases).where(eq(purchases.projectId, p.id)))) +
    (await n(tx.select({ n: count() }).from(subrentals).where(eq(subrentals.projectId, p.id)))) +
    (await n(tx.select({ n: count() }).from(files).where(and(eq(files.entity, "project"), eq(files.entityId, p.id)))));
  return busy ? null : p;
}

export type OrderDeletion = {
  /** why it can't be deleted (empty = it can); the first one is the one shown */
  blockers: string[];
  quotes: number;
  shifts: number;
  /** project removed with it (created with the order and left empty) */
  projectGoes: { number: string; name: string } | null;
};

/**
 * Whether an order can be deleted for good, and what goes with it.
 * Anything with fiscal, legal or physical consequences blocks: invoices of any kind (Verifactu),
 * delivery notes, subrentals, warehouse movements and crew time records.
 */
export async function orderDeletion(tx: Tx, o: { id: string; status: string; projectId: string; createdAt: Date }): Promise<OrderDeletion> {
  const id = o.id;
  const blockers: string[] = [];
  if (!(DELETABLE_ORDER_STATUSES as readonly string[]).includes(o.status)) blockers.push("Cancélalo primero: solo se pueden eliminar pedidos en borrador o cancelados.");
  const [inv, notesCount, subs, moves, outUnits, reps, shiftRows, quoteCount] = await Promise.all([
    n(tx.select({ n: count() }).from(invoices).where(eq(invoices.orderId, id))),
    n(tx.select({ n: count() }).from(deliveryNotes).where(eq(deliveryNotes.orderId, id))),
    n(tx.select({ n: count() }).from(subrentals).where(eq(subrentals.orderId, id))),
    n(tx.select({ n: count() }).from(movements).where(eq(movements.orderId, id))),
    n(tx.select({ n: count() }).from(itemUnits).where(eq(itemUnits.currentOrderId, id))),
    n(tx.select({ n: count() }).from(repairs).where(eq(repairs.orderId, id))),
    tx.select({ id: shifts.id }).from(shifts).where(eq(shifts.orderId, id)),
    n(tx.select({ n: count() }).from(quotes).where(eq(quotes.orderId, id))),
  ]);
  if (inv) blockers.push("Tiene facturas (aunque sean borradores o proformas): no se puede eliminar. Déjalo cancelado.");
  if (notesCount) blockers.push("Tiene albaranes de entrega o recogida: no se puede eliminar. Déjalo cancelado.");
  if (subs) blockers.push("Tiene subalquileres vinculados: quítales el pedido en Subalquileres antes de eliminarlo.");
  if (moves || outUnits || reps) blockers.push("Tiene movimientos de almacén (salidas, devoluciones o reparaciones): no se puede eliminar. Déjalo cancelado.");
  const shiftIds = shiftRows.map((s) => s.id);
  if (shiftIds.length) {
    const records =
      (await n(tx.select({ n: count() }).from(timeEntries).where(inArray(timeEntries.shiftId, shiftIds)))) +
      (await n(tx.select({ n: count() }).from(jobReports).where(inArray(jobReports.shiftId, shiftIds))));
    if (records) blockers.push("Sus turnos tienen fichajes o partes de trabajo del personal: no se puede eliminar. Déjalo cancelado.");
  }
  const p = blockers.length ? null : await autoProjectLeftEmpty(tx, o);
  return { blockers, quotes: quoteCount, shifts: shiftIds.length, projectGoes: p ? { number: p.number, name: p.name } : null };
}

export type ContactDeletion = {
  blockers: string[];
  /** projects that keep existing without a client */
  projects: number;
  /** venues that lose their link to this contact */
  venues: number;
};

/**
 * Whether a contact can be deleted for good. Orders and invoices (as client), purchases and
 * subrentals (as supplier) block it: those records must keep pointing at who they were for.
 * Projects and venues only lose the link.
 */
export async function contactDeletion(tx: Tx, contactId: string): Promise<ContactDeletion> {
  const [ords, invs, purs, subs, projs, vens] = await Promise.all([
    n(tx.select({ n: count() }).from(orders).where(eq(orders.clientId, contactId))),
    n(tx.select({ n: count() }).from(invoices).where(eq(invoices.clientId, contactId))),
    n(tx.select({ n: count() }).from(purchases).where(eq(purchases.supplierId, contactId))),
    n(tx.select({ n: count() }).from(subrentals).where(eq(subrentals.supplierId, contactId))),
    n(tx.select({ n: count() }).from(projects).where(eq(projects.clientId, contactId))),
    n(tx.select({ n: count() }).from(venues).where(eq(venues.contactId, contactId))),
  ]);
  const uses = [
    ords && `${ords} ${ords === 1 ? "pedido" : "pedidos"}`,
    invs && `${invs} ${invs === 1 ? "factura" : "facturas"}`,
    purs && `${purs} ${purs === 1 ? "compra o gasto" : "compras o gastos"}`,
    subs && `${subs} ${subs === 1 ? "subalquiler" : "subalquileres"}`,
  ].filter(Boolean);
  const list = uses.length > 1 ? `${uses.slice(0, -1).join(", ")} y ${uses.at(-1)}` : uses[0];
  const blockers = uses.length ? [`Tiene ${list}: no se puede eliminar. Archívalo para que deje de aparecer en las listas.`] : [];
  return { blockers, projects: projs, venues: vens };
}
