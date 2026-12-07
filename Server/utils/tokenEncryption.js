const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const KEY_VERSION = 'v1';

function parseEncryptionKey(rawKey = process.env.TOKEN_ENCRYPTION_KEY) {
  if (!rawKey || typeof rawKey !== 'string') {
    throw new Error('TOKEN_ENCRYPTION_KEY environment variable is required for token encryption');
  }

  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  const b64 = Buffer.from(trimmed, 'base64');
  if (b64.length === 32) {
    return b64;
  }

  throw new Error('TOKEN_ENCRYPTION_KEY must be a 32-byte key (64 hex characters or base64)');
}

function isTokenEncryptionConfigured() {
  try {
    parseEncryptionKey();
    return true;
  } catch {
    return false;
  }
}

function encryptToken(plaintext) {
  if (!plaintext) return null;
  const key = parseEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${KEY_VERSION}:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptToken(payload) {
  if (!payload) return null;
  if (typeof payload !== 'string') {
    throw new Error('Invalid encrypted token format');
  }

  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== KEY_VERSION) {
    throw new Error('Unsupported encrypted token version or format');
  }

  const [, ivB64, tagB64, ctB64] = parts;
  const key = parseEncryptionKey();
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(ctB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

module.exports = {
  encryptToken,
  decryptToken,
  isTokenEncryptionConfigured,
};
