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

/** The archive's bytes. `date` is every entry's modified time (local, as zip stores it). */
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
