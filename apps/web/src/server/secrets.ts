import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { eq, tenantSecrets, type Tx } from "@rentevent/db";
import { env } from "@/lib/env";

/**
 * Credentials each company connects itself, encrypted at rest with AES-256-GCM.
 * The tenant id and the secret name are authenticated data, so a value copied to
 * another company or another name does not decrypt.
 */
export type SecretName = "anthropic_api_key";

const VERSION = "v1";
let cachedKey: Buffer | null = null;
const masterKey = () => (cachedKey ??= Buffer.from(hkdfSync("sha256", env.secretsKey, "rentevent", "tenant-secrets v1", 32)));

export function sealSecret(tenantId: string, name: SecretName, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", masterKey(), iv);
  c.setAAD(Buffer.from(`${tenantId}:${name}`));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [VERSION, iv.toString("base64"), c.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}

/** Null when the value cannot be decrypted (other key, other tenant, tampered). */
export function openSecret(tenantId: string, name: SecretName, sealed: string): string | null {
  const [v, iv, tag, ct] = sealed.split(":");
  if (v !== VERSION || !iv || !tag || !ct) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(iv, "base64"));
    d.setAAD(Buffer.from(`${tenantId}:${name}`));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** "sk-ant-api03-…AbCd": enough to recognise the key, useless to use it. */
export const maskSecret = (s: string) => (s.length <= 12 ? "…" : `${s.slice(0, s.startsWith("sk-ant-") ? 13 : 4)}…${s.slice(-4)}`);

export type SecretInfo = { hint: string; updatedAt: Date; updatedBy: string | null; readable: boolean };

export async function secretInfo(tx: Tx, tenantId: string, name: SecretName): Promise<SecretInfo | null> {
  const [row] = await tx.select().from(tenantSecrets).where(eq(tenantSecrets.name, name));
  if (!row) return null;
  return { hint: row.hint, updatedAt: row.updatedAt, updatedBy: row.updatedBy, readable: openSecret(tenantId, name, row.value) !== null };
}

export async function readSecret(tx: Tx, tenantId: string, name: SecretName): Promise<string | null> {
  const [row] = await tx.select({ value: tenantSecrets.value }).from(tenantSecrets).where(eq(tenantSecrets.name, name));
  return row ? openSecret(tenantId, name, row.value) : null;
}

export async function writeSecret(tx: Tx, tenantId: string, name: SecretName, plain: string, by: string | null) {
  const row = { name, value: sealSecret(tenantId, name, plain), hint: maskSecret(plain), updatedBy: by, updatedAt: new Date() };
  await tx
    .insert(tenantSecrets)
    .values(row)
    .onConflictDoUpdate({ target: [tenantSecrets.tenantId, tenantSecrets.name], set: { value: row.value, hint: row.hint, updatedBy: row.updatedBy, updatedAt: row.updatedAt } });
}

export async function deleteSecret(tx: Tx, name: SecretName) {
  await tx.delete(tenantSecrets).where(eq(tenantSecrets.name, name));
}

/** The AI key a company uses: its own when connected, otherwise the platform's (if the installation has one). */
export async function aiKeyFor(tx: Tx, tenantId: string): Promise<{ key: string; source: "empresa" | "plataforma" } | null> {
  const own = await readSecret(tx, tenantId, "anthropic_api_key");
  if (own) return { key: own, source: "empresa" };
  return env.anthropicKey ? { key: env.anthropicKey, source: "plataforma" } : null;
}
