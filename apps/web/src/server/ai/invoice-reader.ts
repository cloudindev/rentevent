import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { ClaudeApiError, claudeRequest } from "@/lib/adapters/ai";
import { DOCUMENT_TYPES, OCR_SCHEMA, PURCHASE_CATEGORY_KEYS, type OcrInvoice } from "../finance/purchase-ocr";

/** Formats the reader accepts (what the Messages API takes as image or document blocks). */
export const READABLE_TYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" } as const;
export type ReadableType = keyof typeof READABLE_TYPES;

/** Error with a message meant for the user. */
export class InvoiceReadError extends Error {}

/** Actual file type from its first bytes (the extension or the browser's type can lie). */
export function sniffType(b: Uint8Array): ReadableType | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((x, k) => b[i + k] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46)) return "application/pdf"; // %PDF
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp"; // RIFF....WEBP
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  return null;
}

const ocrSchema = z.object({
  is_invoice: z.boolean(),
  legible: z.boolean(),
  document_type: z.enum(DOCUMENT_TYPES),
  supplier_name: z.string().nullable(),
  supplier_legal_name: z.string().nullable(),
  supplier_tax_id: z.string().nullable(),
  supplier_address: z.string().nullable(),
  recipient_name: z.string().nullable(),
  recipient_tax_id: z.string().nullable(),
  invoice_number: z.string().nullable(),
  issue_date: z.string().nullable(),
  due_date: z.string().nullable(),
  currency: z.string(),
  concept: z.string(),
  category: z.enum(PURCHASE_CATEGORY_KEYS),
  vat_lines: z.array(z.object({ rate: z.number(), base: z.number(), vat: z.number() })),
  base_total: z.number().nullable(),
  vat_total: z.number().nullable(),
  vat_included_rate: z.number().nullable(),
  withholding_rate: z.number().nullable(),
  withholding_amount: z.number().nullable(),
  total: z.number().nullable(),
  doubtful_fields: z.array(z.string()),
  notes: z.string(),
});

function systemPrompt(company: { name: string; taxId: string | null }) {
  return [
    `Lees facturas de proveedores recibidas por ${company.name}${company.taxId ? ` (NIF ${company.taxId})` : ""}, una empresa española de alquiler de carpas y material para eventos, para registrarlas como gasto.`,
    "Transcribe los datos tal como aparecen en el documento. No inventes ni completes nada que no se vea: si un dato no aparece o no se lee con seguridad, devuelve null y añade el campo a doubtful_fields.",
    "Importes: números en euros con punto decimal (1.234,56 € → 1234.56), tal como están impresos en el resumen de impuestos y totales; no los recalcules. En abonos y rectificativas, negativos.",
    "Fechas en formato YYYY-MM-DD; las fechas españolas son día/mes/año.",
    "Tipo de documento según el Reglamento de facturación (RD 1619/2012): factura_completa si identifica al destinatario con su NIF y desglosa el IVA; factura_simplificada si es un ticket o factura simplificada (sin datos del destinatario, o titulada así, normalmente de hasta 400 €); factura_rectificativa si corrige otra factura; proforma, albaran o presupuesto si es eso aunque lleve importes; otro si no es nada de lo anterior.",
    "supplier_* es siempre quien emite la factura (el vendedor), no el cliente. recipient_* es a quien va dirigida.",
    "vat_lines: una línea por cada tipo de IVA del cuadro de impuestos, con su base y su cuota. Si solo pone «IVA incluido» sin desglose, deja vat_lines vacío y pon el tipo en vat_included_rate.",
    "Retención: si hay retención de IRPF, ponla en positivo en withholding_amount; total es el importe a pagar (base + IVA − retención).",
    "category: elige la que mejor encaje (subalquiler de material a otra empresa, mantenimiento y reparaciones, transporte y combustible, personal y montadores, material comprado, seguros, suministros como luz, agua o teléfono; general si no encaja ninguna).",
    "concept: resumen breve en español de lo comprado. notes: solo lo que el usuario deba saber (vacío si nada).",
  ].join("\n");
}

/**
 * Reads a supplier invoice (PDF or photo) with Claude and returns its fields, schema-checked.
 * Throws InvoiceReadError with a message for the user when it cannot be read.
 */
export async function readSupplierInvoice(input: { apiKey: string; keySource: "empresa" | "plataforma"; data: Buffer; type: ReadableType; company: { name: string; taxId: string | null } }): Promise<OcrInvoice> {
  const b64 = input.data.toString("base64");
  const source = { type: "base64", media_type: input.type, data: b64 };
  const block = input.type === "application/pdf" ? { type: "document", source } : { type: "image", source };
  let res;
  try {
    res = await claudeRequest(
      input.apiKey,
      {
        model: env.ocrModel,
        max_tokens: 16000,
        system: systemPrompt(input.company),
        output_config: { effort: "high", format: { type: "json_schema", schema: OCR_SCHEMA } },
        messages: [{ role: "user", content: [block, { type: "text", text: "Extrae los datos de este documento." }] }],
      },
      { timeoutMs: 100_000, retries: 2 },
    );
  } catch (e) {
    console.error("invoice-reader", e);
    const own = input.keySource === "empresa";
    if (e instanceof ClaudeApiError && e.status === 401) {
      throw new InvoiceReadError(own ? "La clave de IA de tu empresa no es válida o se ha revocado. Revísala en Configuración › Inteligencia artificial." : "El lector de facturas no está disponible en este momento. Rellena los datos a mano.");
    }
    if (e instanceof ClaudeApiError && e.status === 403) {
      throw new InvoiceReadError(own ? "La clave de IA de tu empresa no tiene permiso para usar este modelo. Revísala en tu cuenta de Anthropic." : "El lector de facturas no está disponible en este momento. Rellena los datos a mano.");
    }
    if (e instanceof ClaudeApiError && e.status === 400 && /credit|balance|billing/i.test(e.message)) {
      throw new InvoiceReadError(own ? "Tu cuenta de Anthropic no tiene saldo. Añade crédito en console.anthropic.com (Billing) y vuelve a intentarlo." : "El lector de facturas no está disponible en este momento. Rellena los datos a mano.");
    }
    if (e instanceof ClaudeApiError && e.status === 400 && /pdf|document|password|encrypt/i.test(e.message)) {
      throw new InvoiceReadError("No se ha podido abrir el PDF (¿está protegido con contraseña o dañado?). Prueba con una foto o con otro PDF.");
    }
    if (e instanceof ClaudeApiError && (e.status === 429 || e.status >= 500 || e.status === 0)) {
      throw new InvoiceReadError("El servicio de lectura está saturado en este momento. Inténtalo de nuevo en un minuto o rellena los datos a mano.");
    }
    throw new InvoiceReadError("No se ha podido leer el documento. Inténtalo de nuevo o rellena los datos a mano.");
  }
  if (res.stop_reason === "refusal") throw new InvoiceReadError("No se ha podido leer este documento. Rellena los datos a mano.");
  if (res.stop_reason === "max_tokens") throw new InvoiceReadError("El documento es demasiado largo para leerlo de una vez. Sube solo la página de la factura.");
  const text = [...res.content].reverse().find((b) => b.type === "text")?.text;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text ?? "");
  } catch {
    throw new InvoiceReadError("La lectura no ha devuelto datos válidos. Inténtalo de nuevo.");
  }
  const ok = ocrSchema.safeParse(parsed);
  if (!ok.success) {
    console.error("invoice-reader schema", ok.error.issues.slice(0, 5));
    throw new InvoiceReadError("La lectura no ha devuelto datos válidos. Inténtalo de nuevo.");
  }
  return ok.data;
}
