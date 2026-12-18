/**
 * Click-to-chat links (wa.me): the message is sent from the user's own WhatsApp,
 * with no Business API, templates or per-message cost.
 */

/** Phone in international format without "+" (e.g. 34675054934), or null when it does not look like a phone. */
export function waPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.trim();
  const plus = d.startsWith("+");
  d = d.replace(/\D/g, "");
  if (!plus && d.startsWith("00")) d = d.slice(2);
  // a Spanish number written without prefix: 9 digits starting with 6, 7, 8 or 9
  else if (!plus && /^[6789]\d{8}$/.test(d)) d = `34${d}`;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

export function waUrl(phone: string | null, text: string): string {
  const p = waPhone(phone);
  return `https://wa.me/${p ?? ""}?text=${encodeURIComponent(text)}`;
}

/**
 * Best number for WhatsApp among a contact's phones (a field may hold several: "985 12 34 56 / 675 05 49 34"):
 * a Spanish mobile (6xx, 7xx) or a foreign number first, then any valid one. Returned as written.
 */
export function pickWhatsAppPhone(candidates: (string | null | undefined)[]): string | null {
  const all = candidates.flatMap((c) => (c ?? "").split(/[/,;|]|\s+(?:y|o)\s+/i)).map((p) => p.trim()).filter((p) => waPhone(p));
  const mobile = all.find((p) => {
    const n = waPhone(p)!;
    return /^34[67]/.test(n) || !n.startsWith("34");
  });
  return mobile ?? all[0] ?? null;
}
