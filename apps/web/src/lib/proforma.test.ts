import { describe, expect, it } from "vitest";
import { daysUntil, deadlineTone, isBusinessTaxId, proformaDeadline } from "./proforma";
import { pickWhatsAppPhone, waPhone, waUrl } from "./whatsapp";

describe("proformaDeadline", () => {
  it("a company or public body: the 15th of the month after the service", () => {
    expect(proformaDeadline({ kind: "normal", serviceEnd: "2026-12-14", proformaDate: "2026-12-01", clientTaxId: "B74348871" })).toEqual({ rule: "empresa", date: "2027-01-15", serviceDate: "2026-12-14" });
    expect(proformaDeadline({ kind: "normal", serviceEnd: "2026-08-31", proformaDate: null, clientTaxId: "P3304400I" })?.date).toBe("2026-09-15");
  });
  it("uses the Madrid calendar day of the service end", () => {
    // 31 Jan 23:30 UTC is already 1 Feb in Madrid
    expect(proformaDeadline({ kind: "normal", serviceEnd: new Date("2027-01-31T23:30:00Z"), proformaDate: null, clientTaxId: "B1" })?.date).toBe("2027-03-15");
  });
  it("a private person (NIF, NIE or none): the day of the service", () => {
    expect(proformaDeadline({ kind: "normal", serviceEnd: "2026-12-14", proformaDate: null, clientTaxId: "12345678Z" })).toEqual({ rule: "particular", date: "2026-12-14", serviceDate: "2026-12-14" });
    expect(proformaDeadline({ kind: "normal", serviceEnd: "2026-12-14", proformaDate: null, clientTaxId: "X1234567L" })?.rule).toBe("particular");
    expect(proformaDeadline({ kind: "normal", serviceEnd: null, proformaDate: "2026-12-10", clientTaxId: null })?.date).toBe("2026-12-10");
  });
  it("an advance is invoiced when collected", () => {
    expect(proformaDeadline({ kind: "anticipo", serviceEnd: "2026-12-14", proformaDate: null, clientTaxId: "B1" })?.rule).toBe("anticipo");
  });
  it("helpers", () => {
    expect(isBusinessTaxId(" g33000000")).toBe(true);
    expect(isBusinessTaxId("71234567K")).toBe(false);
    expect(daysUntil("2027-01-15", "2027-01-10")).toBe(5);
    expect(deadlineTone(-1)).toBe("danger");
    expect(deadlineTone(5)).toBe("warning");
    expect(deadlineTone(20)).toBe("neutral");
  });
});

describe("whatsapp", () => {
  it("normalises Spanish and international phones", () => {
    expect(waPhone("675 054 934")).toBe("34675054934");
    expect(waPhone("+34 675-054-934")).toBe("34675054934");
    expect(waPhone("0034675054934")).toBe("34675054934");
    expect(waPhone("985 123 456")).toBe("34985123456");
    expect(waPhone("+33 6 12 34 56 78")).toBe("33612345678");
    expect(waPhone("123")).toBeNull();
    expect(waPhone("")).toBeNull();
  });
  it("builds the click-to-chat link", () => {
    expect(waUrl("675054934", "Hola & adiós")).toBe("https://wa.me/34675054934?text=Hola%20%26%20adi%C3%B3s");
    expect(waUrl(null, "x")).toBe("https://wa.me/?text=x");
  });
  it("prefers a mobile among the contact's phones", () => {
    expect(pickWhatsAppPhone(["985 12 34 56 / 675 05 49 34", null])).toBe("675 05 49 34");
    expect(pickWhatsAppPhone(["985123456", "650 11 22 33"])).toBe("650 11 22 33");
    expect(pickWhatsAppPhone(["985123456"])).toBe("985123456");
    expect(pickWhatsAppPhone([null, "", "abc"])).toBeNull();
  });
});
