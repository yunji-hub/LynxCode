'use strict';

// electron-builder afterPack hook: change LC_UUID before signing, never afterwards.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

function executableUuids(data) {
  const found = [];
  function thin(start, size) {
    if (size < 4 || start < 0 || start + size > data.length) throw new Error('Invalid Mach-O slice');
    const magic = data.readUInt32BE(start);
    const little = magic === 0xcefaedfe || magic === 0xcffaedfe;
    const is64 = magic === 0xfeedfacf || magic === 0xcffaedfe;
    if (!little && magic !== 0xfeedface && magic !== 0xfeedfacf) throw new Error('Invalid Mach-O magic');
    const header = is64 ? 32 : 28;
    if (size < header) throw new Error('Truncated Mach-O header');
    const read = offset => little ? data.readUInt32LE(start + offset) : data.readUInt32BE(start + offset);
    if (read(12) !== 2) return; // MH_EXECUTE only; leave dylibs and debug symbols alone.
    const count = read(16), commandsSize = read(20);
    if (header + commandsSize > size || count > commandsSize / 8) throw new Error('Invalid Mach-O load commands');
    const end = header + commandsSize;
    let cursor = header, uuid;
    for (let index = 0; index < count; index++) {
      if (cursor + 8 > end) throw new Error('Truncated Mach-O load command');
      const command = read(cursor), length = read(cursor + 4);
      if (length < 8 || cursor + length > end) throw new Error('Invalid Mach-O load command size');
      if (command === 0x1b) {
        if (length !== 24 || uuid !== undefined) throw new Error('Invalid or duplicate LC_UUID');
        uuid = start + cursor + 8;
      }
      cursor += length;
    }
    if (cursor !== end || uuid === undefined) throw new Error('Executable must contain exactly one LC_UUID');
    found.push({ offset: uuid, cpu: read(4), subtype: read(8) });
  }
  if (data.length < 4) return found;
  const magic = data.readUInt32BE(0);
  if ([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe].includes(magic)) {
    thin(0, data.length);
  } else if ([0xcafebabe, 0xcafebabf, 0xbebafeca, 0xbfbafeca].includes(magic)) {
    if (data.length < 8) throw new Error('Truncated fat Mach-O header');
    const little = magic === 0xbebafeca || magic === 0xbfbafeca;
    const fat64 = magic === 0xcafebabf || magic === 0xbfbafeca;
    const u32 = offset => little ? data.readUInt32LE(offset) : data.readUInt32BE(offset);
    const u64 = offset => {
      const value = little ? data.readBigUInt64LE(offset) : data.readBigUInt64BE(offset);
      if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Mach-O offset exceeds safe integer range');
      return Number(value);
    };
    const count = u32(4), stride = fat64 ? 32 : 20;
    const tableEnd = 8 + count * stride;
    if (!count || tableEnd > data.length) throw new Error('Invalid fat Mach-O architecture table');
    const ranges = [];
    for (let i = 0; i < count; i++) {
      const entry = 8 + i * stride;
      const start = fat64 ? u64(entry + 8) : u32(entry + 8);
      const size = fat64 ? u64(entry + 16) : u32(entry + 12);
      if (start < tableEnd || ranges.some(range => start < range.end && start + size > range.start)) throw new Error('Overlapping Mach-O slices');
      ranges.push({ start, end: start + size });
      thin(start, size);
    }
  }
  return found;
}

function expectedUuid(appId, relative, cpu, subtype) {
  // Stable per product, executable and architecture, including across app upgrades.
  // Version 8 UUID: a product-scoped SHA-256 name, not Electron's shared LC_UUID.
  const result = crypto.createHash('sha256')
    .update(JSON.stringify(['open-core-macos-executable-v1', appId, relative.replace(/\\/g, '/'), cpu, subtype]))
    .digest().subarray(0, 16);
  result[6] = (result[6] & 0x0f) | 0x80;
  result[8] = (result[8] & 0x3f) | 0x80;
  return result;
}

async function processBundle(app, appId, productName, verify = false) {
  const files = [];
  async function walk(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || entry.name === '_CodeSignature' || entry.name === 'Resources') continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(file);
      else if (entry.isFile()) files.push(file);
    }
  }
  await walk(path.join(app, 'Contents'));
  // LynxCode ships two copies of Node; they are signed by the existing binaries list.
  for (const relative of ['Contents/Resources/runtime/node', 'Contents/Resources/runtime/bin/node']) {
    const file = path.join(app, relative);
    const stat = await fs.lstat(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
    if (stat?.isFile()) files.push(file);
  }
  let mainFound = false, helperFound = false, slices = 0;
  const seen = new Set();
  for (const file of files.sort()) {
    const handle = await fs.open(file, 'r');
    const header = Buffer.alloc(32);
    try { await handle.read(header, 0, 32, 0); } finally { await handle.close(); }
    const magic = header.readUInt32BE(0);
    if (![0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xcafebabf, 0xbebafeca, 0xbfbafeca].includes(magic)) continue;
    // Avoid reading the large Electron dylib when it cannot contain executable UUIDs.
    if ([0xfeedface, 0xfeedfacf].includes(magic) && header.readUInt32BE(12) !== 2) continue;
    if ([0xcefaedfe, 0xcffaedfe].includes(magic) && header.readUInt32LE(12) !== 2) continue;
    const data = await fs.readFile(file);
    const entries = executableUuids(data);
    const relative = path.relative(app, file).split(path.sep).join('/');
    let changed = false;
    for (const entry of entries) {
      const uuid = expectedUuid(appId, relative, entry.cpu, entry.subtype);
      const key = uuid.toString('hex');
      if (seen.has(key)) throw new Error(`Duplicate executable UUID: ${relative}`);
      seen.add(key);
      if (!data.subarray(entry.offset, entry.offset + 16).equals(uuid)) {
        if (verify) throw new Error(`Packaged executable UUID mismatch: ${relative}`);
        uuid.copy(data, entry.offset);
        changed = true;
      }
      slices++;
    }
    if (entries.length) {
      if (relative === `Contents/MacOS/${productName}`) mainFound = true;
      if (/\.app\/Contents\/MacOS\//.test(relative)) helperFound = true;
    }
    // In-place write preserves executable mode. The following builder signing step
    // replaces the now-stale downloaded signature; never run this on an installed app.
    if (changed) await fs.writeFile(file, data);
  }
  if (!mainFound || !helperFound) throw new Error('Missing main executable or Electron Helper UUIDs');
  console.log(`macOS executable UUIDs ${verify ? 'verified' : 'prepared before signing'}: ${slices} slices (${appId})`);
  return slices;
}

module.exports = async context => {
  if (context.electronPlatformName !== 'darwin') return;
  const { id, productFilename } = context.packager.appInfo;
  await processBundle(path.join(context.appOutDir, `${productFilename}.app`), id, productFilename);
};
module.exports.verifyBundle = (app, appId, productName) => processBundle(app, appId, productName, true);
module.exports.executableUuids = executableUuids;
module.exports.expectedUuid = expectedUuid;
