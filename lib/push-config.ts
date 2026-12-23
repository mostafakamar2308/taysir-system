import crypto from "node:crypto";

export interface VapidConfig {
  subject: string;
  publicKey: string;
  privateKey: string;
}

export type VapidConfigResult =
  | { config: VapidConfig; error?: undefined }
  | { config?: undefined; error: string };

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

function readEnv(env: Record<string, string | undefined>, key: string): string | undefined {
  const value = env[key]?.trim();
  return value ? value : undefined;
}

export function deriveVapidPublicKey(privateKey: string): string | null {
  try {
    if (!BASE64URL_PATTERN.test(privateKey)) return null;
    const privateKeyBytes = Buffer.from(privateKey, "base64url");
    if (privateKeyBytes.length !== 32) return null;

    const ecdh = crypto.createECDH("prime256v1");
    ecdh.setPrivateKey(privateKeyBytes);
    return ecdh.getPublicKey().toString("base64url");
  } catch {
    return null;
  }
}

export function getVapidConfig(
  env: Record<string, string | undefined> = process.env,
): VapidConfigResult {
  const subject = readEnv(env, "VAPID_SUBJECT");
  // VAPID_PUBLIC_KEY is the canonical runtime variable. Keep reading the old
  // NEXT_PUBLIC name at runtime so existing deployments can migrate without
  // rebuilding the client or changing their env files.
  const publicKey =
    readEnv(env, "VAPID_PUBLIC_KEY") ??
    readEnv(env, "NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  const privateKey = readEnv(env, "VAPID_PRIVATE_KEY");

  if (!subject) return { error: "VAPID_SUBJECT is not configured" };
  try {
    const parsedSubject = new URL(subject);
    if (parsedSubject.protocol !== "https:" && parsedSubject.protocol !== "mailto:") {
      return { error: "VAPID_SUBJECT must be an https: or mailto: URL" };
    }
  } catch {
    return { error: "VAPID_SUBJECT is not a valid URL" };
  }

  if (!publicKey) return { error: "VAPID_PUBLIC_KEY is not configured" };
  if (!BASE64URL_PATTERN.test(publicKey)) {
    return { error: "VAPID_PUBLIC_KEY must be base64url encoded" };
  }
  if (Buffer.from(publicKey, "base64url").length !== 65) {
    return { error: "VAPID_PUBLIC_KEY must be 65 bytes long when decoded" };
  }

  if (!privateKey) return { error: "VAPID_PRIVATE_KEY is not configured" };
  if (!BASE64URL_PATTERN.test(privateKey)) {
    return { error: "VAPID_PRIVATE_KEY must be base64url encoded" };
  }
  if (Buffer.from(privateKey, "base64url").length !== 32) {
    return { error: "VAPID_PRIVATE_KEY must be 32 bytes long when decoded" };
  }

  if (deriveVapidPublicKey(privateKey) !== publicKey) {
    return {
      error: "VAPID_PUBLIC_KEY does not match the configured VAPID_PRIVATE_KEY",
    };
  }

  return { config: { subject, publicKey, privateKey } };
}
