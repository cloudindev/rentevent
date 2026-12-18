import "server-only";
import { asc, contactPersons, contacts, eq, type Tx } from "@rentevent/db";
import { pickWhatsAppPhone } from "@/lib/whatsapp";

/** The client's phone to send WhatsApp messages to: its own, or one of its contact people. */
export async function clientWhatsAppPhone(tx: Tx, clientId: string | null): Promise<string | null> {
  if (!clientId) return null;
  const [c] = await tx.select({ phone: contacts.phone }).from(contacts).where(eq(contacts.id, clientId));
  const people = await tx.select({ phone: contactPersons.phone }).from(contactPersons).where(eq(contactPersons.contactId, clientId)).orderBy(asc(contactPersons.createdAt));
  return pickWhatsAppPhone([c?.phone, ...people.map((p) => p.phone)]);
}
