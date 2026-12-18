/**
 * Spanish tax ids (NIF of people, NIE of foreigners, NIF of legal entities, formerly CIF)
 * with their control character. EU VAT numbers of other countries are recognised but not checked.
 */
export type TaxIdCheck = { normalized: string; kind: "dni" | "nie" | "especial" | "entidad" | "extranjero" | "desconocido"; valid: boolean | null };

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const ENTITY_LETTERS = "ABCDEFGHJNPQRSUVW";
const EU_PREFIX = /^(AT|BE|BG|CY|CZ|DE|DK|EE|EL|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|XI)[0-9A-Z]{2,13}$/;

/** Upper case, without spaces, dots, dashes or slashes; a leading "ES" (VAT prefix) is dropped. */
export function normalizeTaxId(raw: string | null | undefined): string {
  if (!raw) return "";
  const s = raw.toUpperCase().replace(/[\s.\-/]/g, "");
  return /^ES[0-9A-Z]{9}$/.test(s) ? s.slice(2) : s;
}

function entityControl(digits: string): { digit: string; letter: string } {
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const n = Number(digits[i]);
    if (i % 2 === 1) sum += n;
    else {
      const d = n * 2;
      sum += Math.floor(d / 10) + (d % 10);
    }
  }
  const c = (10 - (sum % 10)) % 10;
  return { digit: String(c), letter: "JABCDEFGHI"[c]! };
}

export function checkTaxId(raw: string | null | undefined): TaxIdCheck {
  const s = normalizeTaxId(raw);
  if (!s) return { normalized: "", kind: "desconocido", valid: null };
  if (/^\d{8}[A-Z]$/.test(s)) return { normalized: s, kind: "dni", valid: DNI_LETTERS[Number(s.slice(0, 8)) % 23] === s[8] };
  if (/^[XYZ]\d{7}[A-Z]$/.test(s)) {
    const n = Number(`${"XYZ".indexOf(s[0]!)}${s.slice(1, 8)}`);
    return { normalized: s, kind: "nie", valid: DNI_LETTERS[n % 23] === s[8] };
  }
  if (/^[KLM]\d{7}[A-Z]$/.test(s)) return { normalized: s, kind: "especial", valid: DNI_LETTERS[Number(s.slice(1, 8)) % 23] === s[8] };
  if (new RegExp(`^[${ENTITY_LETTERS}]\\d{7}[0-9A-J]$`).test(s)) {
    const { digit, letter } = entityControl(s.slice(1, 8));
    const ctrl = s[8]!;
    // these entity types always end in a letter; these others always in a digit
    const mustLetter = "NPQRSW".includes(s[0]!) || s.slice(1, 3) === "00";
    const mustDigit = "ABEH".includes(s[0]!);
    const valid = mustLetter ? ctrl === letter : mustDigit ? ctrl === digit : ctrl === digit || ctrl === letter;
    return { normalized: s, kind: "entidad", valid };
  }
  if (EU_PREFIX.test(s)) return { normalized: s, kind: "extranjero", valid: null };
  return { normalized: s, kind: "desconocido", valid: false };
}

/** Same tax id once normalised (both present). */
export const sameTaxId = (a: string | null | undefined, b: string | null | undefined) => {
  const x = normalizeTaxId(a);
  return !!x && x === normalizeTaxId(b);
};
