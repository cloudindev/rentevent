"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteOrderAction } from "@/server/actions/orders";

export type DeleteOrderInfo = {
  id: string;
  number: string;
  title: string;
  quotes: number;
  /** null when unknown (orders list) */
  shifts: number | null;
  projectName: string | null;
  /** the project was created with this order and is left empty: it goes too (null when unknown) */
  projectGoes: boolean | null;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Confirmation for "Eliminar pedido" (order page and orders list). */
export function DeleteOrderDialog({ order, onOpenChange, onDeleting }: { order: DeleteOrderInfo | null; onOpenChange: (open: boolean) => void; onDeleting?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const remove = () => {
    if (!order) return;
    onDeleting?.();
    start(async () => {
      const r = await deleteOrderAction({ orderId: order.id });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`Pedido ${order.number} eliminado`);
      onOpenChange(false);
      router.push("/app/pedidos");
      router.refresh();
    });
  };
  const extras = [
    order?.quotes ? plural(order.quotes, "presupuesto (su enlace público dejará de funcionar)", "presupuestos (sus enlaces públicos dejarán de funcionar)") : null,
    "sus líneas y carpas",
    "las reservas de material",
    order?.shifts ? plural(order.shifts, "turno de personal", "turnos de personal") : order?.shifts === null ? "sus turnos de personal" : null,
    "sus notas",
  ].filter(Boolean);
  return (
    <Dialog open={!!order} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Eliminar el pedido {order?.number}</DialogTitle>
          <DialogDescription>No se puede deshacer.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          <p>
            Se borrará «{order?.title}» junto con {extras.slice(0, -1).join(", ")} y {extras.at(-1)}.
          </p>
          {order?.projectGoes ? (
            <p className="text-muted-foreground">El proyecto {order.projectName} se creó con este pedido y se queda vacío, así que también se borra.</p>
          ) : order?.projectGoes === null ? (
            <p className="text-muted-foreground">El proyecto{order.projectName ? ` ${order.projectName}` : ""} se conserva, salvo que se creara con este pedido y se quede vacío. Los correos enviados siguen en la bandeja, sin vincular.</p>
          ) : (
            <p className="text-muted-foreground">El proyecto{order?.projectName ? ` ${order.projectName}` : ""} se conserva, aunque se quede sin pedidos. Los correos enviados siguen en la bandeja, sin vincular.</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="danger" disabled={pending} onClick={remove}>
            {pending ? "Eliminando…" : "Eliminar pedido"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
