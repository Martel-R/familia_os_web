export const E2EE_PREFIX = 'enc:v1:'
export const ZK_VERIFIER_CONSTANT = 'FAMILIA_OS_ZK_VALID_V1'
export const ZK_DEFAULT_ITERATIONS = 310000
export const ZK_SALT_BYTES = 16
export const ZK_IV_BYTES = 12
export const ZK_TAG_BITS = 128

function ensureWebCrypto(): SubtleCrypto {
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) {
    throw new Error(
      'WebCrypto API (crypto.subtle) indisponível neste contexto. Utilize HTTPS ou localhost.'
    )
  }
  return globalThis.crypto.subtle
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const normalized = b64.trim().replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (normalized.length % 4)) % 4
  const padded = normalized + '='.repeat(padLen)
  const binary = atob(padded)
  const buffer = new ArrayBuffer(binary.length)
  const out = new Uint8Array(buffer)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

export function generateRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length)
  const arr = new Uint8Array(buffer)
  globalThis.crypto.getRandomValues(arr)
  return arr
}

export function generateSaltB64(byteLength: number = ZK_SALT_BYTES): string {
  return bytesToBase64(generateRandomBytes(byteLength))
}

export function isEncryptedE2EE(val: unknown): val is string {
  return typeof val === 'string' && val.startsWith(E2EE_PREFIX)
}

export async function deriveKeyPBKDF2(
  passphrase: string,
  saltB64: string,
  iterations: number = ZK_DEFAULT_ITERATIONS
): Promise<CryptoKey> {
  const subtle = ensureWebCrypto()
  const normalizedPass = passphrase.normalize('NFC')
  const encodedPass = new TextEncoder().encode(normalizedPass)
  const passBuffer = new ArrayBuffer(encodedPass.byteLength)
  new Uint8Array(passBuffer).set(encodedPass)

  const saltBytes = base64ToBytes(saltB64)
  if (saltBytes.byteLength < 8) {
    throw new Error('Salt criptográfico inválido para derivação PBKDF2.')
  }

  const baseKey = await subtle.importKey(
    'raw',
    passBuffer,
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  )

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: iterations > 0 ? iterations : ZK_DEFAULT_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    true,
    ['encrypt', 'decrypt']
  )
}

export async function exportRawKeyB64(key: CryptoKey): Promise<string> {
  const subtle = ensureWebCrypto()
  const raw = await subtle.exportKey('raw', key)
  return bytesToBase64(new Uint8Array(raw))
}

export async function importRawKeyB64(rawKeyB64: string): Promise<CryptoKey> {
  const subtle = ensureWebCrypto()
  const rawBytes = base64ToBytes(rawKeyB64)
  return subtle.importKey(
    'raw',
    rawBytes,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  )
}

export async function encryptE2EE(plaintext: string, key: CryptoKey): Promise<string> {
  const subtle = ensureWebCrypto()
  const iv = generateRandomBytes(ZK_IV_BYTES)
  const encoded = new TextEncoder().encode(plaintext)
  const plainBuffer = new ArrayBuffer(encoded.byteLength)
  new Uint8Array(plainBuffer).set(encoded)

  const cipherBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      tagLength: ZK_TAG_BITS,
    },
    key,
    plainBuffer
  )

  const ivB64 = bytesToBase64(iv)
  const cipherWithTagB64 = bytesToBase64(new Uint8Array(cipherBuffer))
  return `${E2EE_PREFIX}${ivB64}:${cipherWithTagB64}`
}

export async function decryptE2EE(payload: string, key: CryptoKey): Promise<string> {
  if (!isEncryptedE2EE(payload)) {
    return payload
  }

  const subtle = ensureWebCrypto()
  const body = payload.slice(E2EE_PREFIX.length)
  const sepIdx = body.indexOf(':')
  if (sepIdx <= 0) {
    throw new Error('Envelope E2EE enc:v1: malformado.')
  }

  const ivB64 = body.slice(0, sepIdx)
  const cipherB64 = body.slice(sepIdx + 1)

  const iv = base64ToBytes(ivB64)
  const cipherBytes = base64ToBytes(cipherB64)

  const plainBuffer = await subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
      tagLength: ZK_TAG_BITS,
    },
    key,
    cipherBytes
  )

  return new TextDecoder('utf-8', { fatal: true }).decode(plainBuffer)
}

export async function createZeroKnowledgeSetup(
  passphrase: string,
  iterations: number = ZK_DEFAULT_ITERATIONS
): Promise<{
  salt_b64: string
  iteracoes: number
  verificador_zk: string
  key: CryptoKey
}> {
  const salt_b64 = generateSaltB64(ZK_SALT_BYTES)
  const key = await deriveKeyPBKDF2(passphrase, salt_b64, iterations)
  const verificador_zk = await encryptE2EE(ZK_VERIFIER_CONSTANT, key)
  return {
    salt_b64,
    iteracoes: iterations,
    verificador_zk,
    key,
  }
}

export async function verifyAndDeriveZeroKnowledgeKey(
  passphrase: string,
  saltB64: string,
  verificadorZk: string,
  iterations: number = ZK_DEFAULT_ITERATIONS
): Promise<CryptoKey> {
  const key = await deriveKeyPBKDF2(passphrase, saltB64, iterations)
  try {
    const decryptedVerifier = await decryptE2EE(verificadorZk, key)
    if (decryptedVerifier !== ZK_VERIFIER_CONSTANT) {
      throw new Error('Verificador Zero-Knowledge divergente.')
    }
    return key
  } catch {
    throw new Error('Chave Mestra incorreta para o cofre desta família.')
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const subtle = ensureWebCrypto()
  const encoded = new TextEncoder().encode(input)
  const buf = new ArrayBuffer(encoded.byteLength)
  new Uint8Array(buf).set(encoded)
  const hashBuffer = await subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
