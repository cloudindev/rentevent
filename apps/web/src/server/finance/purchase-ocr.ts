/**
 * Supplier invoice reading (pure part): the JSON schema the model fills in, and the checks that
 * turn its answer into a purchase draft. Nothing the model returns is saved as is: amounts are
 * reconciled, tax ids validated, dates checked and every doubt becomes a visible warning; the
 * user reviews the form before saving.
 */
import { checkTaxId, normalizeTaxId, sameTaxId } from "@/lib/tax-id";

export const PURCHASE_CATEGORY_KEYS = ["general", "subalquiler", "mantenimiento", "transporte", "personal", "material", "seguros", "suministros"] as const;
export type PurchaseCategoryKey = (typeof PURCHASE_CATEGORY_KEYS)[number];

export const DOCUMENT_TYPES = ["factura_completa", "factura_simplificada", "factura_rectificativa", "proforma", "albaran", "presupuesto", "otro"] as const;

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });
const str = { type: "string" };
const num = { type: "number" };

/** Structured output schema (Messages API `output_config.format`). Every field is required; unknown values are null. */
export const OCR_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "is_invoice",
    "legible",
    "document_type",
    "supplier_name",
    "supplier_legal_name",
    "supplier_tax_id",
    "supplier_address",
    "recipient_name",
    "recipient_tax_id",
    "invoice_number",
    "issue_date",
    "due_date",
    "currency",
    "concept",
    "category",
    "vat_lines",
    "base_total",
    "vat_total",
    "vat_included_rate",
    "withholding_rate",
    "withholding_amount",
    "total",
    "doubtful_fields",
    "notes",
  ],
  properties: {
    is_invoice: { type: "boolean", description: "true if the document is an invoice or a ticket/receipt for a purchase (or a delivery note, quote or pro forma); false for anything else" },
    legible: { type: "boolean", description: "false if part of the key data (amounts, numbers, dates, tax ids) cannot be read with certainty" },
    document_type: { type: "string", enum: [...DOCUMENT_TYPES] },
    supplier_name: nullable({ ...str, description: "Trade name of the issuer (who sells)" }),
    supplier_legal_name: nullable({ ...str, description: "Legal name of the issuer (S.L., S.A., person's full name)" }),
    supplier_tax_id: nullable({ ...str, description: "Issuer's NIF/CIF/NIE or VAT number exactly as printed" }),
    supplier_address: nullable(str),
    recipient_name: nullable({ ...str, description: "Who the invoice is addressed to (the buyer), if shown" }),
    recipient_tax_id: nullable({ ...str, description: "Buyer's NIF/CIF as printed, if shown" }),
    invoice_number: nullable({ ...str, description: "Invoice or ticket number exactly as printed, including series" }),
    issue_date: nullable({ ...str, description: "Issue date as YYYY-MM-DD" }),
    due_date: nullable({ ...str, description: "Payment due date as YYYY-MM-DD, only if printed" }),
    currency: { type: "string", description: "ISO code, EUR unless another currency is printed" },
    concept: { type: "string", description: "Short description in Spanish of what was bought (max 120 characters), e.g. 'Gasóleo furgoneta', 'Alquiler de 40 sillas'" },
    category: { type: "string", enum: [...PURCHASE_CATEGORY_KEYS] },
    vat_lines: {
      type: "array",
      description: "One entry per VAT rate in the tax summary (IVA, or IGIC/IPSI if that is what is printed). Empty if no breakdown is printed.",
      items: { type: "object", additionalProperties: false, required: ["rate", "base", "vat"], properties: { rate: num, base: num, vat: num } },
    },
    base_total: nullable({ ...num, description: "Total taxable base (base imponible) as printed" }),
    vat_total: nullable({ ...num, description: "Total VAT amount (cuota) as printed" }),
    vat_included_rate: nullable({ ...num, description: "If prices are 'IVA incluido' with no breakdown, the rate stated (e.g. 21); else null" }),
    withholding_rate: nullable({ ...num, description: "IRPF withholding rate (retención), e.g. 15, if any" }),
    withholding_amount: nullable({ ...num, description: "IRPF withholding amount as a positive number, if any" }),
    total: nullable({ ...num, description: "Amount payable (total factura / total a pagar) as printed" }),
    doubtful_fields: { type: "array", items: { type: "string" }, description: "Names of the fields above whose value you are not sure about" },
    notes: { type: "string", description: "Anything the user should know, in Spanish (empty string if nothing)" },
  },
} as const;

export type OcrVatLine = { rate: number; base: number; vat: number };
export type OcrInvoice = {
  is_invoice: boolean;
  legible: boolean;
  document_type: (typeof DOCUMENT_TYPES)[number];
  supplier_name: string | null;
  supplier_legal_name: string | null;
  supplier_tax_id: string | null;
  supplier_address: string | null;
  recipient_name: string | null;
  recipient_tax_id: string | null;
  invoice_number: string | null;
  issue_date: string | null;
  due_date: string | null;
  currency: string;
  concept: string;
  category: PurchaseCategoryKey;
  vat_lines: OcrVatLine[];
  base_total: number | null;
  vat_total: number | null;
  vat_included_rate: number | null;
  withholding_rate: number | null;
  withholding_amount: number | null;
  total: number | null;
  doubtful_fields: string[];
  notes: string;
};

export type OcrCheck = { level: "error" | "warning" | "info" | "ok"; text: string };

export type PurchaseDraft = {
  kind: "factura" | "ticket" | "gasto";
  number: string;
  issueDate: string;
  dueDate: string;
  concept: string;
  category: PurchaseCategoryKey;
  base: number;
  vat: number;
  /** a single rate, or null when the invoice mixes several (the VAT amount is then kept as read) */
  vatRate: number | null;
  withholding: number;
  total: number;
  supplier: { name: string; legalName: string | null; taxId: string | null; address: string | null };
};

export type OcrAnalysis = {
  /** false: not an invoice, or nothing usable was read */
  usable: boolean;
  documentLabel: string;
  draft: PurchaseDraft;
  /** null when it does not apply (no VAT) */
  vatDeductible: boolean | null;
  checks: OcrCheck[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const eur = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: "always" }).format(n);
const isIsoDate = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const finite = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);
/** amounts agree within a cent, or 0.5 % for large ones (rounding per line) */
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.005);

const LABEL: Record<OcrInvoice["document_type"], string> = {
  factura_completa: "Factura completa",
  factura_simplificada: "Factura simplificada (ticket)",
  factura_rectificativa: "Factura rectificativa",
  proforma: "Factura proforma",
  albaran: "Albarán",
  presupuesto: "Presupuesto",
  otro: "Documento",
};

const FIELD_LABEL: Record<string, string> = {
  supplier_name: "proveedor",
  supplier_legal_name: "razón social",
  supplier_tax_id: "NIF del proveedor",
  recipient_tax_id: "NIF del destinatario",
  invoice_number: "número de factura",
  issue_date: "fecha",
  due_date: "vencimiento",
  vat_lines: "desglose de IVA",
  base_total: "base imponible",
  vat_total: "IVA",
  withholding_amount: "retención",
  total: "total",
};

/**
 * Turns the model's reading into a purchase draft plus checks.
 * `companyTaxId`: the user's own company (the invoice should be addressed to it).
 */
export function analyzeInvoice(x: OcrInvoice, opts: { companyTaxId: string | null; today: string }): OcrAnalysis {
  const checks: OcrCheck[] = [];
  const documentLabel = LABEL[x.document_type] ?? "Documento";
  const simplified = x.document_type === "factura_simplificada";

  // not an invoice at all: say only that (amount or date warnings would just add noise)
  if (!x.is_invoice) {
    const notes = x.notes?.trim();
    return {
      usable: false,
      documentLabel,
      vatDeductible: null,
      checks: [{ level: "error", text: "El documento no parece una factura ni un ticket. Sube la factura del proveedor." }, ...(notes ? [{ level: "info" as const, text: notes }] : [])],
      draft: { kind: "factura", number: "", issueDate: opts.today, dueDate: "", concept: "", category: "general", base: 0, vat: 0, vatRate: 21, withholding: 0, total: 0, supplier: { name: "", legalName: null, taxId: null, address: null } },
    };
  }

  // ── amounts
  const lines = (x.vat_lines ?? []).filter((l) => finite(l.base) && finite(l.vat) && finite(l.rate));
  let base: number | null = lines.length ? r2(lines.reduce((s, l) => s + l.base, 0)) : finite(x.base_total) ? r2(x.base_total) : null;
  let vat: number | null = lines.length ? r2(lines.reduce((s, l) => s + l.vat, 0)) : finite(x.vat_total) ? r2(x.vat_total) : null;
  const withholding = finite(x.withholding_amount) ? r2(Math.abs(x.withholding_amount)) : 0;
  let total = finite(x.total) ? r2(x.total) : null;
  let vatShown = lines.length > 0 || (finite(x.vat_total) && x.vat_total !== 0);

  if (base == null && total != null && finite(x.vat_included_rate)) {
    base = r2(total / (1 + x.vat_included_rate / 100));
    vat = r2(total - base);
    vatShown = false;
    checks.push({ level: "info", text: `El IVA viene incluido en el precio (${x.vat_included_rate} %): la base y el IVA se han calculado a partir del total.` });
  }
  if (base == null && total != null) {
    base = total;
    vat = 0;
    vatShown = false;
    checks.push({ level: "warning", text: "No aparece el IVA desglosado: se ha tomado el total como base. Revisa la base y el IVA." });
  }
  if (base != null && vat == null) vat = 0;
  if (total == null && base != null) {
    total = r2(base + (vat ?? 0) - withholding);
    checks.push({ level: "warning", text: "No se ha leído el total: se ha calculado con la base y el IVA. Compruébalo con el documento." });
  }
  if (base == null || total == null) checks.push({ level: "error", text: "No se han podido leer los importes. Escríbelos a mano." });

  if (base != null && vat != null && total != null) {
    const expected = r2(base + vat - withholding);
    if (close(expected, total)) checks.push({ level: "ok", text: `Los importes cuadran: base ${eur(base)} + IVA ${eur(vat)}${withholding ? ` − retención ${eur(withholding)}` : ""} = ${eur(total)}.` });
    else checks.push({ level: "warning", text: `Los importes no cuadran: base ${eur(base)} + IVA ${eur(vat)}${withholding ? ` − retención ${eur(withholding)}` : ""} = ${eur(expected)}, pero el total leído es ${eur(total)}. Revísalos con el documento.` });
  }
  for (const l of lines) {
    if (!close(r2((l.base * l.rate) / 100), l.vat)) checks.push({ level: "warning", text: `El IVA del ${l.rate} % (${eur(l.vat)}) no corresponde a su base (${eur(l.base)}). Revísalo.` });
  }
  if (withholding) checks.push({ level: "info", text: `Lleva retención de IRPF${finite(x.withholding_rate) ? ` del ${x.withholding_rate} %` : ""} (${eur(withholding)}): se paga al proveedor el total y la retención se ingresa en Hacienda (modelo 111).` });
  if (total != null && total < 0) checks.push({ level: "info", text: "Los importes son negativos: es un abono o una factura rectificativa del proveedor." });
  if (x.currency && x.currency.toUpperCase() !== "EUR") checks.push({ level: "warning", text: `Los importes están en ${x.currency}: conviértelos a euros antes de guardar.` });

  const rates = [...new Set(lines.map((l) => l.rate))];
  const vatRate = rates.length === 1 ? rates[0]! : rates.length === 0 ? (finite(x.vat_included_rate) ? x.vat_included_rate : base && vat ? null : 0) : null;
  if (rates.length > 1) checks.push({ level: "info", text: `Tiene varios tipos de IVA (${rates.map((r) => `${r} %`).join(", ")}): se guarda la suma de las cuotas.` });

  // ── document type
  if (["proforma", "albaran", "presupuesto"].includes(x.document_type)) {
    checks.push({ level: "warning", text: `Es un ${documentLabel.toLowerCase()}, no una factura: no sirve para justificar el gasto ni para deducir el IVA. Pide la factura al proveedor.` });
  } else if (x.document_type === "factura_rectificativa") checks.push({ level: "info", text: "Es una factura rectificativa: corrige una factura anterior del proveedor." });
  if (!x.legible) checks.push({ level: "warning", text: "Parte del documento no se lee bien: comprueba los datos con el original." });

  // ── tax ids
  const supplierId = checkTaxId(x.supplier_tax_id);
  if (!supplierId.normalized) {
    if (!simplified && x.is_invoice) checks.push({ level: "warning", text: "No aparece el NIF del proveedor: una factura completa tiene que llevarlo." });
  } else if (supplierId.valid === false) checks.push({ level: "warning", text: `El NIF del proveedor (${supplierId.normalized}) no es válido: la letra o el dígito de control no cuadran. Revísalo.` });

  const company = normalizeTaxId(opts.companyTaxId);
  const recipient = checkTaxId(x.recipient_tax_id);
  const toUs = company ? sameTaxId(recipient.normalized, company) : null;
  let vatDeductible: boolean | null = null;
  if ((vat ?? 0) !== 0) {
    if (simplified) {
      // art. 7.2 RD 1619/2012: a simplified invoice allows deduction only with the buyer's NIF and the VAT shown separately
      vatDeductible = !!toUs && vatShown;
      checks.push(
        vatDeductible
          ? { level: "ok", text: "Factura simplificada con tu NIF y el IVA desglosado: el IVA es deducible." }
          : { level: "warning", text: `Factura simplificada ${!toUs ? "sin tu NIF" : ""}${!toUs && !vatShown ? " y " : ""}${!vatShown ? "sin el IVA desglosado" : ""}: el IVA no es deducible. Para deducirlo, pide una factura completa o una simplificada con tu NIF y domicilio.` },
      );
    } else if (x.document_type === "factura_completa" || x.document_type === "factura_rectificativa") {
      if (!recipient.normalized) {
        vatDeductible = false;
        checks.push({ level: "warning", text: "La factura no muestra el NIF del destinatario: para deducir el IVA tiene que ir a nombre de tu empresa." });
      } else if (company && !toUs) {
        vatDeductible = false;
        checks.push({ level: "warning", text: `La factura está a nombre de otro NIF (${recipient.normalized}), no del de tu empresa (${company}): el IVA no es deducible.` });
      } else {
        vatDeductible = true;
        if (company) checks.push({ level: "ok", text: "La factura está a nombre de tu empresa." });
      }
    }
  }

  // ── dates
  let issueDate = isIsoDate(x.issue_date) ? x.issue_date : "";
  if (x.issue_date && !issueDate) checks.push({ level: "warning", text: `La fecha leída (${x.issue_date}) no es válida: escríbela a mano.` });
  if (!issueDate) {
    issueDate = opts.today;
    checks.push({ level: "warning", text: "No se ha leído la fecha de la factura: se ha puesto la de hoy." });
  } else {
    const days = (Date.parse(`${issueDate}T00:00:00Z`) - Date.parse(`${opts.today}T00:00:00Z`)) / 86_400_000;
    if (days > 1) checks.push({ level: "warning", text: "La fecha de la factura es futura: revísala." });
    if (days < -4 * 365) checks.push({ level: "warning", text: "La factura tiene más de 4 años: el IVA ya no se puede deducir." });
  }
  let dueDate = isIsoDate(x.due_date) ? x.due_date : "";
  if (dueDate && dueDate < issueDate) dueDate = "";

  // ── doubts
  const doubts = [...new Set((x.doubtful_fields ?? []).map((f) => FIELD_LABEL[f]).filter(Boolean))];
  if (doubts.length) checks.push({ level: "warning", text: `Revisa con el original: ${doubts.join(", ")}.` });
  if (x.notes?.trim()) checks.push({ level: "info", text: x.notes.trim() });

  const number = (x.invoice_number ?? "").trim().slice(0, 60);
  if (!number && !simplified) checks.push({ level: "warning", text: "No se ha leído el número de factura." });

  const concept = (x.concept || "").trim().slice(0, 300) || (x.supplier_name ? `Factura ${x.supplier_name}` : "Gasto");
  const supplierName = (x.supplier_name || x.supplier_legal_name || "").trim().slice(0, 200);

  return {
    usable: base != null && total != null,
    documentLabel,
    vatDeductible,
    checks,
    draft: {
      kind: simplified ? "ticket" : "factura",
      number,
      issueDate,
      dueDate,
      concept,
      category: (PURCHASE_CATEGORY_KEYS as readonly string[]).includes(x.category) ? x.category : "general",
      base: base ?? 0,
      vat: vat ?? 0,
      vatRate,
      withholding,
      total: total ?? 0,
      supplier: { name: supplierName, legalName: x.supplier_legal_name?.trim() || null, taxId: supplierId.normalized || null, address: x.supplier_address?.trim() || null },
    },
  };
}

/** Case- and accent-insensitive name for supplier matching ("Lonas y Toldos del Norte, S.L." → "lonas y toldos del norte"). */
export function supplierKey(name: string | null | undefined): string {
  return (name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(/\b(s\s?l\s?u?|s\s?a\s?u?|s\s?coop|sociedad limitada|sociedad anonima|c\s?b|s\s?c)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Existing supplier for the invoice: same tax id first, then the same normalised name. */
export function matchSupplier<T extends { id: string; name: string; legalName?: string | null; taxId: string | null }>(suppliers: T[], s: { name: string; legalName: string | null; taxId: string | null }): T | null {
  if (s.taxId) {
    const byId = suppliers.find((x) => sameTaxId(x.taxId, s.taxId));
    if (byId) return byId;
  }
  const keys = [supplierKey(s.name), supplierKey(s.legalName)].filter((k) => k.length >= 3);
  return suppliers.find((x) => !x.taxId || !s.taxId ? keys.some((k) => k === supplierKey(x.name) || k === supplierKey(x.legalName)) : false) ?? null;
}

/** A supplier with the same name but another tax id: either a different company or a typo in one of the two records. */
export function nameTwin<T extends { id: string; name: string; legalName?: string | null; taxId: string | null }>(suppliers: T[], s: { name: string; legalName: string | null; taxId: string | null }): T | null {
  if (!s.taxId) return null;
  const keys = [supplierKey(s.name), supplierKey(s.legalName)].filter((k) => k.length >= 3);
  return suppliers.find((x) => x.taxId && !sameTaxId(x.taxId, s.taxId) && keys.some((k) => k === supplierKey(x.name) || k === supplierKey(x.legalName))) ?? null;
}
