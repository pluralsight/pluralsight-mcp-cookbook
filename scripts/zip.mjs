/**
 * Zips a folder into a Buffer with no dependencies. The output is the same bytes every time
 * (fixed timestamp, sorted entries), so a rebuild with no changes gives an identical download.
 * Every entry sits inside `<rootName>/`, so unzipping into ~/.claude/skills/ creates that folder.
 * An empty `rootName` puts the entries at the top level of the archive.
 */
import { Buffer } from 'node:buffer';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 2026-01-01

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const listFiles = (dir, prefix = '') => readdirSync(dir).sort().flatMap((name) => {
  const abs = join(dir, name);
  return statSync(abs).isDirectory() ? listFiles(abs, `${prefix}${name}/`) : [{ abs, name: `${prefix}${name}` }];
});

export function zipDirectory(dir, rootName) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const { abs, name } of listFiles(dir)) {
    const data = readFileSync(abs);
    const packed = deflateRawSync(data);
    const entryName = Buffer.from(rootName ? `${rootName}/${name}` : name);
    const crc = crc32(data);
    const mode = statSync(abs).mode & 0o111 ? 0o755 : 0o644;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(entryName.length, 26);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE((3 << 8) | 20, 4); // made on Unix, so the mode below is honored
    local.copy(entry, 6, 4, 30); // version needed .. name length are the same in both headers
    entry.writeUInt32LE(((0o100000 | mode) << 16) >>> 0, 38); // regular file + permissions
    entry.writeUInt32LE(offset, 42);

    parts.push(local, entryName, packed);
    central.push(entry, entryName);
    offset += local.length + entryName.length + packed.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, end]);
}
