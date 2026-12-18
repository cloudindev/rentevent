import { randomBytes } from "node:crypto";
import { and, contacts, eq, purchases, sql, tenantSettings, withTenant } from "@rentevent/db";
import { putObject } from "@/lib/adapters/storage";
import { can } from "@/lib/permissions";
import { getAppContext } from "@/server/context";
import { audit } from "@/server/audit";
import { aiKeyFor } from "@/server/secrets";
import { todayMadrid } from "@/server/finance/calc";
import { analyzeInvoice, matchSupplier, nameTwin } from "@/server/finance/purchase-ocr";
import { InvoiceReadError, READABLE_TYPES, readSupplierInvoice, sniffType } from "@/server/ai/invoice-reader";

// reading a long PDF with careful reasoning can take a while
export const maxDuration = 120;

/** Request bodies above ~4.5 MB are rejected by the hosting platform; photos are downscaled in the browser first. */
const MAX_BYTES = 4 * 1024 * 1024;

const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status });

/**
 * Reads a supplier invoice (PDF or photo) and returns a purchase draft with checks.
 * Nothing is saved as a purchase here: the user reviews the form first. The original
 * is stored so it can be attached when the purchase is saved.
 */
export async function POST(req: Request) {
  const ctx = await getAppContext();
  if (!ctx) return fail("Tu sesión ha caducado. Vuelve a iniciar sesión.", 401);
  if (!can(ctx.role, "finanzas")) return fail("No tienes permiso para registrar gastos.", 403);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("No se ha recibido el archivo. Inténtalo de nuevo.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("No se ha recibido el archivo.");
  if (file.size > MAX_BYTES) return fail("El archivo pesa más de 4 MB. Si es un PDF escaneado, súbelo como foto o reduce su tamaño.", 413);
  const data = Buffer.from(await file.arrayBuffer());
  const type = sniffType(data);
  if (!type) return fail("Formato no admitido: sube un PDF o una foto (JPG, PNG o WEBP).", 415);

  const { settings, suppliers, ai } = await withTenant(ctx.tenantId, async (tx) => ({
    settings: (await tx.select({ legalName: tenantSettings.legalName, taxId: tenantSettings.taxId }).from(tenantSettings))[0],
    suppliers: await tx.select({ id: contacts.id, name: contacts.name, legalName: contacts.legalName, taxId: contacts.taxId }).from(contacts).where(eq(contacts.kind, "proveedor")),
    ai: await aiKeyFor(tx, ctx.tenantId),
  }));
  if (!ai) return fail("El lector de facturas necesita una clave de IA. Conéctala en Configuración › Inteligencia artificial.", 409);

  let read;
  try {
    read = await readSupplierInvoice({ apiKey: ai.key, keySource: ai.source, data, type, company: { name: settings?.legalName || ctx.tenantName, taxId: settings?.taxId || null } });
  } catch (e) {
    if (e instanceof InvoiceReadError) return fail(e.message, 422);
    console.error("compras/leer", e);
    return fail("No se ha podido leer el documento. Inténtalo de nuevo o rellena los datos a mano.", 500);
  }

  const analysis = analyzeInvoice(read, { companyTaxId: settings?.taxId ?? null, today: todayMadrid() });
  const supplier = matchSupplier(suppliers, analysis.draft.supplier);
  const twin = supplier ? null : nameTwin(suppliers, analysis.draft.supplier);
  if (twin) analysis.checks.unshift({ level: "warning", text: `Ya tienes un proveedor «${twin.name}» con otro NIF (${twin.taxId}), distinto del de la factura (${analysis.draft.supplier.taxId}). Si es el mismo, elígelo en Proveedor y corrige su NIF en Contactos; si no, se creará uno nuevo.` });

  // the same supplier invoice registered before
  let duplicate: { id: string; issueDate: string; concept: string } | null = null;
  if (supplier && analysis.draft.number) {
    const norm = analysis.draft.number.replace(/\s+/g, "").toUpperCase();
    duplicate =
      (await withTenant(ctx.tenantId, (tx) =>
        tx
          .select({ id: purchases.id, issueDate: purchases.issueDate, concept: purchases.concept })
          .from(purchases)
          .where(and(eq(purchases.supplierId, supplier.id), sql`upper(replace(${purchases.number}, ' ', '')) = ${norm}`))
          .limit(1),
      ))[0] ?? null;
    if (duplicate) analysis.checks.unshift({ level: "error", text: `Esta factura ya está registrada (${duplicate.concept}, ${duplicate.issueDate.split("-").reverse().join("/")}). Comprueba que no la estás metiendo dos veces.` });
  }

  const ext = READABLE_TYPES[type];
  const name = (file.name || `factura.${ext}`).replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ ]+/g, "_").slice(0, 120);
  const key = `${ctx.tenantId}/gastos/${todayMadrid().slice(0, 7)}/${randomBytes(8).toString("hex")}.${ext}`;
  await putObject(key, data, type);
  await withTenant(ctx.tenantId, (tx) => audit(tx, ctx, "purchase", "lector", "importar", { archivo: name, tipo: analysis.documentLabel, proveedor: analysis.draft.supplier.name, total: analysis.draft.total }));

  return Response.json({
    ok: true,
    analysis,
    supplier: supplier ? { id: supplier.id, name: supplier.name } : null,
    duplicate,
    attachment: { key, name, contentType: type, size: data.byteLength },
  });
}
