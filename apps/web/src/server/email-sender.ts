import "server-only";
import { tenantSettings, type Tx } from "@rentevent/db";
import type { AppContext } from "./context";

/**
 * Mail a company sends to its clients (quotes, invoices, messages): shown with the company's
 * name and replies go to its address (Configuración › Empresa), or to the user's if it has none.
 */
export async function companySender(tx: Tx, ctx: Pick<AppContext, "tenantName" | "user">): Promise<{ fromName: string; replyTo: string }> {
  const [s] = await tx.select({ email: tenantSettings.email }).from(tenantSettings);
  return { fromName: ctx.tenantName, replyTo: s?.email || ctx.user.email };
}
