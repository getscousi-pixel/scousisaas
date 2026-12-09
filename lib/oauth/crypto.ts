import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function getSecretSeed(): string {
  const secret =
    process.env.OAUTH_ENCRYPTION_KEY ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "scousi-dev-oauth-fallback-key";
  return secret;
}

function getAesKey(): Buffer {
  return createHash("sha256").update(getSecretSeed(), "utf8").digest();
}

export function encryptToken(plaintext: string): string {
  const key = getAesKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptToken(ciphertext: string): string {
  const parts = ciphertext.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted token format");
  const [ivB64, tagB64, dataB64] = parts;
  const key = getAesKey();
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(dataB64, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export type OAuthStatePayload = {
  platform: "youtube" | "reddit";
  organizationId: string;
  userId: string;
  nonce: string;
  exp: number;
};

export function signOAuthState(payload: OAuthStatePayload): string {
  const jsonB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getAesKey()).update(jsonB64).digest("base64url");
  return `${jsonB64}.${sig}`;
}

export function verifyOAuthState(token: string): OAuthStatePayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [jsonB64, sigB64] = parts;
  const expected = createHmac("sha256", getAesKey()).update(jsonB64).digest("base64url");
  const a = Buffer.from(sigB64, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(jsonB64, "base64url").toString("utf8")) as OAuthStatePayload;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function generateNonce(): string {
  return randomBytes(16).toString("hex");
}
