/**
 * A zip archive of files stored as they are, for the press kit (src/pages/healm-press-kit.zip.ts). No compression:
 * the kit is PNGs and SVGs, which deflate would barely shrink. Names are UTF-8 (flag bit 11). Every entry gets
 * the same date, so the same files always make the same zip. No imports, so node can test it as it is
 * (tests/press.test.ts).
 */
export type ZipEntry = { name: string; data: Uint8Array };

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 (IEEE), as zip uses it. */
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Reads an archive made by zip(): stored entries only. Throws on a bad signature, compression or a CRC mismatch. */
export function readZip(bytes: Uint8Array): ZipEntry[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  let end = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip: no end-of-central-directory record');
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || v.getUint32(at, true) !== 0x02014b50) {
      throw new Error(`bad zip: central directory header ${n} has a wrong signature`);
    }
    const method = v.getUint16(at + 10, true);
    const crc = v.getUint32(at + 16, true);
    const size = v.getUint32(at + 24, true);
    const nameLen = v.getUint16(at + 28, true);
    const extraLen = v.getUint16(at + 30, true);
    const commentLen = v.getUint16(at + 32, true);
    const local = v.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    if (method !== 0) throw new Error(`unsupported zip: ${name} uses compression method ${method}, only stored (0) is read`);
    if (local + 30 > bytes.length || v.getUint32(local, true) !== 0x04034b50) {
      throw new Error(`bad zip: ${name} has a wrong local header signature`);
    }
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    if (start + size > bytes.length) throw new Error(`bad zip: ${name} runs past the end of the file`);
    const data = bytes.slice(start, start + size);
    if (crc32(data) !== crc) throw new Error(`bad zip: CRC mismatch for ${name}`);
    out.push({ name, data });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** The archive's bytes.`date` is every entry's modified time (local, as zip stores it). */
export function zip(entries: ZipEntry[], date = new Date(2026, 11, 1, 12, 0, 0)): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const items = entries.map((e) => ({ ...e, nameBytes: enc.encode(e.name), crc: crc32(e.data), offset: 0 }));

  const localSize = items.reduce((n, i) => n + 30 + i.nameBytes.length + i.data.length, 0);
  const centralSize = items.reduce((n, i) => n + 46 + i.nameBytes.length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const v = new DataView(out.buffer);
  let at = 0;

  for (const i of items) {
    i.offset = at;
    v.setUint32(at, 0x04034b50, true); // local file header
    v.setUint16(at + 4, 20, true); // version needed: 2.0
    v.setUint16(at + 6, 0x0800, true); // UTF-8 names
    v.setUint16(at + 8, 0, true); // stored
    v.setUint16(at + 10, dosTime, true);
    v.setUint16(at + 12, dosDate, true);
    v.setUint32(at + 14, i.crc, true);
    v.setUint32(at + 18, i.data.length, true);
    v.setUint32(at + 22, i.data.length, true);
    v.setUint16(at + 26, i.nameBytes.length, true);
    v.setUint16(at + 28, 0, true);
    out.set(i.nameBytes, at + 30);
    out.set(i.data, at + 30 + i.nameBytes.length);
    at += 30 + i.nameBytes.length + i.data.length;
  }

  const centralAt = at;
  for (const i of items) {
    v.setUint32(at, 0x02014b50, true); // central directory header
    v.setUint16(at + 4, 20, true); // made by: 2.0
    v.setUint16(at + 6, 20, true);
    v.setUint16(at + 8, 0x0800, true);
    v.setUint16(at + 10, 0, true);
    v.setUint16(at + 12, dosTime, true);
    v.setUint16(at + 14, dosDate, true);
    v.setUint32(at + 16, i.crc, true);
    v.setUint32(at + 20, i.data.length, true);
    v.setUint32(at + 24, i.data.length, true);
    v.setUint16(at + 28, i.nameBytes.length, true);
    // extra, comment, disk, internal and external attributes: all 0
    v.setUint32(at + 42, i.offset, true);
    out.set(i.nameBytes, at + 46);
    at += 46 + i.nameBytes.length;
  }

  v.setUint32(at, 0x06054b50, true); // end of central directory
  v.setUint16(at + 8, items.length, true);
  v.setUint16(at + 10, items.length, true);
  v.setUint32(at + 12, at - centralAt, true);
  v.setUint32(at + 16, centralAt, true);
  return out;
}
