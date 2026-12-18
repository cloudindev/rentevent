import { notFound } from "next/navigation";
import { can, canSeeField } from "@/lib/permissions";
import { eq, orders } from "@rentevent/db";
import { tenantDb } from "@/server/context";
import { orderDeletion } from "@/server/deletion";
import { loadOrderWorkspace } from "@/server/orders";
import { OrderWorkspace } from "./workspace";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  void params;
  return { title: "Pedido" };
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data, deletion, ctx } = await tenantDb(async (tx, ctx) => {
    const data = await loadOrderWorkspace(tx, id);
    const [o] = data ? await tx.select({ id: orders.id, status: orders.status, projectId: orders.projectId, createdAt: orders.createdAt }).from(orders).where(eq(orders.id, id)) : [];
    return { data, deletion: o ? await orderDeletion(tx, o) : null, ctx };
  });
  if (!data || !deletion) notFound();
  return (
    <OrderWorkspace
      data={data}
      perms={{
        edit: can(ctx.role, "comercial"),
        confirm: can(ctx.role, "confirmar"),
        margin: canSeeField(ctx.role, "margen", ctx.fieldPermissions),
        finance: can(ctx.role, "finanzas"),
      }}
      deletion={deletion}
    />
  );
}
