import { describe, expect, it } from "vitest";
import { checkTaxId, normalizeTaxId } from "@/lib/tax-id";
import { analyzeInvoice, matchSupplier, nameTwin, supplierKey, type OcrInvoice } from "./purchase-ocr";

const COMPANY = "B74348871";
const TODAY = "2026-12-18";

const inv = (o: Partial<OcrInvoice> = {}): OcrInvoice => ({
  is_invoice: true,
  legible: true,
  document_type: "factura_completa",
  supplier_name: "Lonas del Norte",
  supplier_legal_name: "Lonas del Norte, S.L.",
  supplier_tax_id: "B88688817",
  supplier_address: "Calle Mayor 1, Oviedo",
  recipient_name: "Animapro, S.L.",
  recipient_tax_id: "B-74348871",
  invoice_number: "A-2026/154",
  issue_date: "2026-12-10",
  due_date: "2027-01-09",
  currency: "EUR",
  concept: "Reparación de lonas",
  category: "mantenimiento",
  vat_lines: [{ rate: 21, base: 100, vat: 21 }],
  base_total: 100,
  vat_total: 21,
  vat_included_rate: null,
  withholding_rate: null,
  withholding_amount: null,
  total: 121,
  doubtful_fields: [],
  notes: "",
  ...o,
});

const levels = (a: ReturnType<typeof analyzeInvoice>, level: string) => a.checks.filter((c) => c.level === level).map((c) => c.text);

describe("tax ids", () => {
  it("validates control characters", () => {
    expect(checkTaxId("B74348871").valid).toBe(true);
    expect(checkTaxId("B74348872").valid).toBe(false);
    expect(checkTaxId("12345678Z")).toMatchObject({ kind: "dni", valid: true });
    expect(checkTaxId("12345678A").valid).toBe(false);
    expect(checkTaxId("X1234567L")).toMatchObject({ kind: "nie", valid: true });
    expect(checkTaxId("P3304400I")).toMatchObject({ kind: "entidad", valid: true }); // public body: control letter
    expect(checkTaxId("FR12345678901")).toMatchObject({ kind: "extranjero", valid: null });
    expect(checkTaxId("")).toMatchObject({ kind: "desconocido", valid: null });
  });
  it("normalises", () => {
    expect(normalizeTaxId(" es b-74.348.871 ")).toBe("B74348871");
  });
});

describe("analyzeInvoice", () => {
  it("a complete invoice addressed to us: everything reconciles", () => {
    const a = analyzeInvoice(inv(), { companyTaxId: COMPANY, today: TODAY });
    expect(a.usable).toBe(true);
    expect(a.draft).toMatchObject({ kind: "factura", base: 100, vat: 21, vatRate: 21, total: 121, withholding: 0, number: "A-2026/154", issueDate: "2026-12-10", dueDate: "2027-01-09", category: "mantenimiento" });
    expect(a.draft.supplier.taxId).toBe("B88688817");
    expect(a.vatDeductible).toBe(true);
    expect(levels(a, "warning")).toEqual([]);
    expect(levels(a, "error")).toEqual([]);
  });

  it("amounts that do not add up are flagged", () => {
    const a = analyzeInvoice(inv({ total: 130 }), { companyTaxId: COMPANY, today: TODAY });
    expect(levels(a, "warning").join(" ")).toMatch(/no cuadran/);
  });

  it("several VAT rates: sum of bases and quotas, no single rate", () => {
    const a = analyzeInvoice(inv({ vat_lines: [{ rate: 21, base: 100, vat: 21 }, { rate: 10, base: 50, vat: 5 }], base_total: 150, vat_total: 26, total: 176 }), { companyTaxId: COMPANY, today: TODAY });
    expect(a.draft).toMatchObject({ base: 150, vat: 26, vatRate: null, total: 176 });
    expect(levels(a, "warning")).toEqual([]);
  });

  it("IRPF withholding: total = base + VAT - withholding", () => {
    const a = analyzeInvoice(inv({ vat_lines: [{ rate: 21, base: 1000, vat: 210 }], base_total: 1000, vat_total: 210, withholding_rate: 15, withholding_amount: 150, total: 1060 }), { companyTaxId: COMPANY, today: TODAY });
    expect(a.draft).toMatchObject({ base: 1000, vat: 210, withholding: 150, total: 1060 });
    expect(levels(a, "warning")).toEqual([]);
    expect(levels(a, "info").join(" ")).toMatch(/retención de IRPF del 15 %/);
  });

  it("simplified ticket without our tax id: VAT not deductible", () => {
    const a = analyzeInvoice(
      inv({ document_type: "factura_simplificada", recipient_name: null, recipient_tax_id: null, invoice_number: "T-88", vat_lines: [], base_total: null, vat_total: null, vat_included_rate: 21, total: 60.5 }),
      { companyTaxId: COMPANY, today: TODAY },
    );
    expect(a.draft).toMatchObject({ kind: "ticket", base: 50, vat: 10.5, total: 60.5, vatRate: 21 });
    expect(a.vatDeductible).toBe(false);
    expect(levels(a, "warning").join(" ")).toMatch(/sin tu NIF y sin el IVA desglosado: el IVA no es deducible/);
  });

  it("simplified invoice with our tax id and VAT shown: deductible", () => {
    const a = analyzeInvoice(inv({ document_type: "factura_simplificada" }), { companyTaxId: COMPANY, today: TODAY });
    expect(a.draft.kind).toBe("ticket");
    expect(a.vatDeductible).toBe(true);
  });

  it("invoice addressed to someone else", () => {
    const a = analyzeInvoice(inv({ recipient_tax_id: "B88688817" }), { companyTaxId: COMPANY, today: TODAY });
    expect(a.vatDeductible).toBe(false);
    expect(levels(a, "warning").join(" ")).toMatch(/a nombre de otro NIF/);
  });

  it("invalid supplier tax id, bad dates and doubts become warnings", () => {
    const a = analyzeInvoice(inv({ supplier_tax_id: "B88688818", issue_date: "2026-02-30", due_date: "2026-01-01", doubtful_fields: ["total", "invoice_number"] }), { companyTaxId: COMPANY, today: TODAY });
    const w = levels(a, "warning").join(" ");
    expect(w).toMatch(/NIF del proveedor \(B88688818\) no es válido/);
    expect(w).toMatch(/no es válida/);
    expect(w).toMatch(/total, número de factura|número de factura, total/);
    expect(a.draft.issueDate).toBe(TODAY);
    expect(a.draft.dueDate).toBe(""); // before the issue date
  });

  it("a delivery note or something that is not an invoice", () => {
    expect(levels(analyzeInvoice(inv({ document_type: "albaran" }), { companyTaxId: COMPANY, today: TODAY }), "warning").join(" ")).toMatch(/albarán, no una factura/);
    const other = analyzeInvoice(inv({ is_invoice: false, document_type: "otro", total: null, base_total: null, vat_lines: [], vat_total: null }), { companyTaxId: COMPANY, today: TODAY });
    expect(other.usable).toBe(false);
    expect(other.checks.map((c) => c.level)).toEqual(["error"]); // only "not an invoice", no amount noise
  });

  it("only a total, no VAT information", () => {
    const a = analyzeInvoice(inv({ vat_lines: [], base_total: null, vat_total: null, total: 45 }), { companyTaxId: COMPANY, today: TODAY });
    expect(a.draft).toMatchObject({ base: 45, vat: 0, total: 45 });
    expect(levels(a, "warning").join(" ")).toMatch(/No aparece el IVA desglosado/);
  });

  it("credit note with negative amounts", () => {
    const a = analyzeInvoice(inv({ document_type: "factura_rectificativa", vat_lines: [{ rate: 21, base: -100, vat: -21 }], base_total: -100, vat_total: -21, total: -121 }), { companyTaxId: COMPANY, today: TODAY });
    expect(a.draft).toMatchObject({ base: -100, vat: -21, total: -121 });
    expect(levels(a, "warning")).toEqual([]);
  });
});

describe("supplier matching", () => {
  const suppliers = [
    { id: "1", name: "Lonas y Toldos del Norte", legalName: null, taxId: "B88688817" },
    { id: "2", name: "Estructuras Cantábricas, S.L.", legalName: null, taxId: null },
    { id: "3", name: "Repsol", legalName: null, taxId: "A28015865" },
  ];
  it("by tax id first, then by name ignoring legal form and accents", () => {
    expect(matchSupplier(suppliers, { name: "Otro nombre", legalName: null, taxId: "B-88688817" })?.id).toBe("1");
    expect(matchSupplier(suppliers, { name: "ESTRUCTURAS CANTABRICAS SL", legalName: null, taxId: "B12345674" })?.id).toBe("2");
    // same name but a different tax id is another company
    expect(matchSupplier(suppliers, { name: "Repsol", legalName: null, taxId: "B12345674" })).toBeNull();
    expect(matchSupplier(suppliers, { name: "Nadie", legalName: null, taxId: null })).toBeNull();
  });
  it("flags a supplier with the same name and another tax id", () => {
    expect(nameTwin(suppliers, { name: "Repsol", legalName: null, taxId: "B12345674" })?.id).toBe("3");
    expect(nameTwin(suppliers, { name: "Repsol", legalName: null, taxId: "A28015865" })).toBeNull();
  });
  it("normalises names", () => {
    expect(supplierKey("Lonas del Norte, S.L.U.")).toBe("lonas del norte");
    expect(supplierKey("Cántabra S.A.")).toBe("cantabra");
  });
});
