/**
 * Worker-compatible cryptography utilities (100% Web Crypto API).
 * Zero Node-only C++ addons or non-Worker dependencies.
 */

export const PBKDF2_WORK_FACTOR = 100_000;
export const PASSWORD_HASH_VERSION = "pbkdf2_sha256_v1";
const SALT_BYTES = 16;
const DERIVED_KEY_BYTES = 32;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toArrayBufferBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

export function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Constant-time byte comparison without length leak beyond differing buffer sizes.
 */
export function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function constantTimeEqualStrings(a: string, b: string): boolean {
  const ab = textEncoder.encode(a);
  const bb = textEncoder.encode(b);
  const len = Math.max(ab.byteLength, bb.byteLength);
  let diff = ab.byteLength ^ bb.byteLength;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Generates a cryptographically random URL-safe token.
 */
export function generateSecureToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return encodeBase64Url(bytes);
}

/**
 * Computes SHA-256 base64url digest for storing irreversible token/CSRF/IP hashes in D1.
 */
export async function sha256Base64Url(input: string): Promise<string> {
  const encoded = toArrayBufferBytes(textEncoder.encode(input));
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return encodeBase64Url(new Uint8Array(digest));
}

async function derivePbkdf2Bits(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<Uint8Array<ArrayBuffer>> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    toArrayBufferBytes(textEncoder.encode(password)),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    DERIVED_KEY_BYTES * 8
  );
  return new Uint8Array(bits);
}

/**
 * Versioned PBKDF2-SHA256 password hash (100,000 iterations — Cloudflare Workers compatible).
 * Format: `pbkdf2_sha256_v1$<iterations>$<salt_b64u>$<hash_b64u>`
 */
export async function hashPassword(
  password: string,
  iterations = PBKDF2_WORK_FACTOR
): Promise<string> {
  if (!password || password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const derived = await derivePbkdf2Bits(password, salt, iterations);
  return `${PASSWORD_HASH_VERSION}$${iterations}$${encodeBase64Url(salt)}$${encodeBase64Url(derived)}`;
}

/**
 * Verifies a plaintext password against a stored versioned PBKDF2-SHA256 hash in constant time.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== PASSWORD_HASH_VERSION) {
    return false;
  }

  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > PBKDF2_WORK_FACTOR) {
    return false;
  }

  try {
    const salt = decodeBase64Url(parts[2]);
    const expected = decodeBase64Url(parts[3]);
    const actual = await derivePbkdf2Bits(password, salt, iterations);
    return constantTimeEqualBytes(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Derives a 256-bit AES-GCM CryptoKey from a managed environment secret.
 */
async function importAesKeyFromSecret(secret: string): Promise<CryptoKey> {
  if (!secret || secret.length < 16) {
    throw new Error("MFA encryption secret must be at least 16 characters.");
  }
  const keyDigest = await crypto.subtle.digest(
    "SHA-256",
    toArrayBufferBytes(textEncoder.encode(secret))
  );
  return crypto.subtle.importKey("raw", keyDigest, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

/**
 * Encrypts sensitive secrets (e.g. Super Admin TOTP seeds) using AES-256-GCM.
 */
export async function encryptSecret(plaintext: string, encryptionKeySecret: string): Promise<string> {
  const key = await importAesKeyFromSecret(encryptionKeySecret);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    toArrayBufferBytes(textEncoder.encode(plaintext))
  );
  return `aes256gcm_v1$${encodeBase64Url(iv)}$${encodeBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptSecret(
  encryptedPayload: string,
  encryptionKeySecret: string
): Promise<string> {
  const parts = encryptedPayload.split("$");
  if (parts.length !== 3 || parts[0] !== "aes256gcm_v1") {
    throw new Error("Unsupported encrypted secret format.");
  }
  const key = await importAesKeyFromSecret(encryptionKeySecret);
  const iv = decodeBase64Url(parts[1]);
  const ciphertext = decodeBase64Url(parts[2]);
  const plaintextBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return textDecoder.decode(plaintextBuf);
}

/**
 * Signs and verifies compact HMAC-SHA256 payloads (e.g., short-lived R2 upload grants).
 */
export async function signHmacToken(payload: string, secret: string): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error("HMAC signing secret must be configured (>= 16 chars).");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBufferBytes(textEncoder.encode(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    toArrayBufferBytes(textEncoder.encode(payload))
  );
  const encodedPayload = encodeBase64Url(textEncoder.encode(payload));
  return `${encodedPayload}.${encodeBase64Url(new Uint8Array(sig))}`;
}

export async function verifyHmacToken(token: string, secret: string): Promise<string | null> {
  if (!secret || secret.length < 16) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  try {
    const payloadBytes = decodeBase64Url(parts[0]);
    const actualSig = decodeBase64Url(parts[1]);
    const key = await crypto.subtle.importKey(
      "raw",
      toArrayBufferBytes(textEncoder.encode(secret)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const expectedSig = new Uint8Array(await crypto.subtle.sign("HMAC", key, payloadBytes));
    if (!constantTimeEqualBytes(expectedSig, actualSig)) return null;
    return textDecoder.decode(payloadBytes);
  } catch {
    return null;
  }
}

// --- RFC 6238 TOTP (Super Admin MFA) ---
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(base32: string): Uint8Array<ArrayBuffer> {
  const cleaned = base32.trim().toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error("Invalid Base32 character in TOTP secret.");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateTotpSecret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return encodeBase32(bytes);
}

export function buildTotpOtpAuthUri(params: {
  secret: string;
  accountEmail: string;
  issuer?: string;
}): string {
  const issuer = params.issuer ?? "WebBharari";
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(params.accountEmail)}`;
  return `otpauth://totp/${label}?secret=${encodeURIComponent(params.secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateTotpCode(
  base32Secret: string,
  timestampMs = Date.now(),
  stepSeconds = 30
): Promise<string> {
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);

  const keyBytes = decodeBase32(base32Secret);
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const hmac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBytes));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export async function verifyTotpCodeAndGetStep(
  base32Secret: string,
  submittedCode: string,
  timestampMs = Date.now(),
  windowSteps = 1,
  stepSeconds = 30
): Promise<{ valid: boolean; step: number | null }> {
  const normalized = submittedCode.trim();
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, step: null };
  }

  const baseStep = Math.floor(timestampMs / 1000 / stepSeconds);
  let matchedStep: number | null = null;
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const candidateStep = baseStep + delta;
    const candidate = await generateTotpCode(
      base32Secret,
      timestampMs + delta * stepSeconds * 1000,
      stepSeconds
    );
    if (constantTimeEqualStrings(candidate, normalized)) {
      matchedStep = candidateStep;
    }
  }
  return { valid: matchedStep !== null, step: matchedStep };
}

export async function verifyTotpCode(
  base32Secret: string,
  submittedCode: string,
  timestampMs = Date.now(),
  windowSteps = 1
): Promise<boolean> {
  const res = await verifyTotpCodeAndGetStep(base32Secret, submittedCode, timestampMs, windowSteps);
  return res.valid;
}
