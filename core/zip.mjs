import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { target } from './paths.mjs'
import { AgkError } from './errors.mjs'

const EOCD_SIG = 0x06054b50
const CDH_SIG = 0x02014b50
const LFH_SIG = 0x04034b50

function findEocd(buf) {
  const minOffset = Math.max(0, buf.length - 65557)
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      const commentLen = buf.readUInt16LE(i + 20)
      if (i + 22 + commentLen === buf.length) return i
    }
  }
  return -1
}

export function listZipEntries(zipPath) {
  if (!fs.existsSync(zipPath)) {
    throw new AgkError(`Archive not found: ${zipPath}`, 4, 'ARCHIVE_MISSING')
  }
  const buf = fs.readFileSync(zipPath)
  if (buf.length < 22) {
    throw new AgkError(`Corrupt or truncated ZIP archive: ${zipPath}`, 4, 'INVALID_ARCHIVE')
  }
  const eocdOffset = findEocd(buf)
  if (eocdOffset < 0) {
    throw new AgkError(`Missing ZIP End of Central Directory: ${zipPath}`, 4, 'INVALID_ARCHIVE')
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10)
  const cdSize = buf.readUInt32LE(eocdOffset + 12)
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)
  if (cdOffset + cdSize > eocdOffset) {
    throw new AgkError(`Invalid ZIP central directory bounds: ${zipPath}`, 4, 'INVALID_ARCHIVE')
  }

  const entries = []
  let ptr = cdOffset
  for (let idx = 0; idx < totalEntries; idx++) {
    if (ptr + 46 > buf.length || buf.readUInt32LE(ptr) !== CDH_SIG) {
      throw new AgkError(`Corrupt ZIP central directory entry at index ${idx}`, 4, 'INVALID_ARCHIVE')
    }
    const flags = buf.readUInt16LE(ptr + 8)
    const method = buf.readUInt16LE(ptr + 10)
    const crc32 = buf.readUInt32LE(ptr + 16)
    const compSize = buf.readUInt32LE(ptr + 20)
    const uncompSize = buf.readUInt32LE(ptr + 24)
    const nameLen = buf.readUInt16LE(ptr + 28)
    const extraLen = buf.readUInt16LE(ptr + 30)
    const commentLen = buf.readUInt16LE(ptr + 32)
    const extAttr = buf.readUInt32LE(ptr + 38)
    const localOffset = buf.readUInt32LE(ptr + 42)
    if (ptr + 46 + nameLen > buf.length) {
      throw new AgkError('Truncated ZIP filename record', 4, 'INVALID_ARCHIVE')
    }
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8')
    const unixType = (extAttr >>> 16) & 0o170000
    if (unixType === 0o120000) {
      throw new AgkError(`Unsafe symlink entry in ZIP: ${name}`, 4, 'UNSAFE_ARCHIVE_ENTRY')
    }
    if (flags & 0x01) {
      throw new AgkError(`Encrypted ZIP entries are unsupported: ${name}`, 4, 'INVALID_ARCHIVE')
    }
    const executable = ((extAttr >>> 16) & 0o111) !== 0
    entries.push({ name, method, crc32, compSize, uncompSize, localOffset, executable, isDir: name.endsWith('/') })
    ptr += 46 + nameLen + extraLen + commentLen
  }
  return { buf, entries }
}

export function extractZip(zipPath, destDir) {
  const { buf, entries } = listZipEntries(zipPath)
  fs.mkdirSync(destDir, { recursive: true })
  const root = path.resolve(destDir)
  const extracted = []

  for (const entry of entries) {
    const cleanRel = entry.name.replaceAll('\\', '/').replace(/\/+$/, '')
    if (!cleanRel) continue
    const outPath = target(root, cleanRel)

    if (entry.isDir) {
      fs.mkdirSync(outPath, { recursive: true })
      continue
    }

    const lo = entry.localOffset
    if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== LFH_SIG) {
      throw new AgkError(`Corrupt ZIP local header for ${entry.name}`, 4, 'INVALID_ARCHIVE')
    }
    const lfhNameLen = buf.readUInt16LE(lo + 26)
    const lfhExtraLen = buf.readUInt16LE(lo + 28)
    const dataStart = lo + 30 + lfhNameLen + lfhExtraLen
    const dataEnd = dataStart + entry.compSize
    if (dataEnd > buf.length) {
      throw new AgkError(`Truncated ZIP payload for ${entry.name}`, 4, 'INVALID_ARCHIVE')
    }

    const rawSlice = buf.subarray(dataStart, dataEnd)
    let content
    try {
      if (entry.method === 0) content = Buffer.from(rawSlice)
      else if (entry.method === 8) content = zlib.inflateRawSync(rawSlice)
      else throw new Error(`Unsupported compression method ${entry.method}`)
    } catch (e) {
      throw new AgkError(`Corrupt ZIP compressed stream for ${entry.name}: ${e.message}`, 4, 'INVALID_ARCHIVE')
    }

    if (content.length !== entry.uncompSize || (zlib.crc32(content) >>> 0) !== (entry.crc32 >>> 0)) {
      throw new AgkError(`CRC-32 or size mismatch for ${entry.name}`, 4, 'INVALID_ARCHIVE')
    }

    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, content, { flag: 'wx' })
    if (process.platform !== 'win32' && entry.executable) {
      fs.chmodSync(outPath, 0o755)
    }
    extracted.push(cleanRel)
  }

  return extracted
}

export function createZip(entries, outPath) {
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name))
  const localParts = []
  const cdParts = []
  let offset = 0

  // Deterministic DOS timestamp: 2026-01-01 00:00:00
  const dosTime = 0
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1

  for (const item of sorted) {
    const name = item.name.replaceAll('\\', '/').replace(/^\/+/, '')
    if (!name || name.includes('..') || path.isAbsolute(name)) {
      throw new AgkError(`Unsafe ZIP entry name: ${item.name}`, 4, 'UNSAFE_ARCHIVE_ENTRY')
    }
    const data = Buffer.isBuffer(item.data) ? item.data : fs.readFileSync(item.srcPath)
    const crc = zlib.crc32(data) >>> 0
    const compressed = zlib.deflateRawSync(data, { level: 9 })
    const useDeflate = compressed.length < data.length
    const method = useDeflate ? 8 : 0
    const payload = useDeflate ? compressed : data
    const nameBuf = Buffer.from(name, 'utf8')
    const unixMode = (item.executable ? 0o100755 : 0o100644) << 16

    const lfh = Buffer.alloc(30)
    lfh.writeUInt32LE(LFH_SIG, 0)
    lfh.writeUInt16LE(20, 4) // version needed 2.0
    lfh.writeUInt16LE(0x0800, 6) // UTF-8
    lfh.writeUInt16LE(method, 8)
    lfh.writeUInt16LE(dosTime, 10)
    lfh.writeUInt16LE(dosDate, 12)
    lfh.writeUInt32LE(crc, 14)
    lfh.writeUInt32LE(payload.length, 18)
    lfh.writeUInt32LE(data.length, 22)
    lfh.writeUInt16LE(nameBuf.length, 26)
    lfh.writeUInt16LE(0, 28)

    localParts.push(lfh, nameBuf, payload)

    const cdh = Buffer.alloc(46)
    cdh.writeUInt32LE(CDH_SIG, 0)
    cdh.writeUInt16LE((3 << 8) | 20, 4) // Unix + 2.0
    cdh.writeUInt16LE(20, 6)
    cdh.writeUInt16LE(0x0800, 8)
    cdh.writeUInt16LE(method, 10)
    cdh.writeUInt16LE(dosTime, 12)
    cdh.writeUInt16LE(dosDate, 14)
    cdh.writeUInt32LE(crc, 16)
    cdh.writeUInt32LE(payload.length, 20)
    cdh.writeUInt32LE(data.length, 24)
    cdh.writeUInt16LE(nameBuf.length, 28)
    cdh.writeUInt16LE(0, 30)
    cdh.writeUInt16LE(0, 32)
    cdh.writeUInt16LE(0, 34)
    cdh.writeUInt16LE(0, 36)
    cdh.writeUInt32LE(unixMode >>> 0, 38)
    cdh.writeUInt32LE(offset, 42)

    cdParts.push(cdh, nameBuf)
    offset += lfh.length + nameBuf.length + payload.length
  }

  const cdOffset = offset
  const cdBuf = Buffer.concat(cdParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(EOCD_SIG, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(sorted.length, 8)
  eocd.writeUInt16LE(sorted.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(cdOffset, 16)
  eocd.writeUInt16LE(0, 20)

  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const finalBuf = Buffer.concat([...localParts, cdBuf, eocd])
  const tmpOut = `${outPath}.${process.pid}.tmp`
  fs.writeFileSync(tmpOut, finalBuf)
  fs.renameSync(tmpOut, outPath)
  return { entries: sorted.length, bytes: finalBuf.length }
}
