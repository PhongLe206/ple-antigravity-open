import fs from 'node:fs'
import { createHash, verify as cryptoVerify, createPublicKey } from 'node:crypto'
import { AgkError } from './errors.mjs'

export function sha256File(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toUpperCase()
}

export function verifyChecksum(filePath, expectedHex) {
  if (!expectedHex || typeof expectedHex !== 'string') {
    throw new AgkError('Missing expected SHA-256 checksum', 4, 'CHECKSUM_MISSING')
  }
  const actual = sha256File(filePath)
  if (actual !== expectedHex.trim().toUpperCase()) {
    throw new AgkError(`SHA-256 mismatch for ${filePath}: expected ${expectedHex}, got ${actual}`, 4, 'CHECKSUM_MISMATCH')
  }
  return actual
}

export function verifyBundleSignature({ archivePath, signaturePath, trustedKeys = [] }) {
  if (!fs.existsSync(archivePath)) {
    throw new AgkError(`Archive not found: ${archivePath}`, 4, 'ARCHIVE_MISSING')
  }
  if (!signaturePath || !fs.existsSync(signaturePath)) {
    throw new AgkError('Missing detached signature file', 4, 'SIGNATURE_MISSING')
  }
  if (!Array.isArray(trustedKeys) || trustedKeys.length === 0) {
    throw new AgkError('No trusted public keys configured; cannot trust bundle signature automatically', 4, 'NO_TRUSTED_KEYS')
  }

  const data = fs.readFileSync(archivePath)
  const rawSig = fs.readFileSync(signaturePath, 'utf8').trim()
  const sigBuf = Buffer.from(rawSig, 'base64')

  for (const keyItem of trustedKeys) {
    const pem = keyItem.includes('BEGIN PUBLIC KEY') ? keyItem : fs.readFileSync(keyItem, 'utf8')
    const keyObj = createPublicKey(pem)
    if (cryptoVerify(null, data, keyObj, sigBuf)) {
      return { verified: true, keySource: keyItem.includes('BEGIN PUBLIC KEY') ? 'inline-pem' : keyItem }
    }
  }

  throw new AgkError('Digital signature verification failed against configured trusted public keys', 4, 'INVALID_SIGNATURE')
}
