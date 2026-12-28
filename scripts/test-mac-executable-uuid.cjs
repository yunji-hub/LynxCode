'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const hook = require('./mac-executable-uuid.cjs');
const { executableUuids, expectedUuid, verifyBundle } = hook;

function thin(cpu = 0x01000007, little = true, is64 = true, type = 2) {
  const header = is64 ? 32 : 28;
  const data = Buffer.alloc(header + 24 + 16, 0x5a);
  const write = (value, offset) => little ? data.writeUInt32LE(value, offset) : data.writeUInt32BE(value, offset);
  write(is64 ? 0xfeedfacf : 0xfeedface, 0);
  write(cpu, 4); write(3, 8); write(type, 12); write(1, 16); write(24, 20);
  write(0, 24); if (is64) write(0, 28);
  write(0x1b, header); write(24, header + 4);
  return data;
}

function fat(fat64 = false, little = false) {
  const slices = [thin(), thin(0x0100000c)];
  const data = Buffer.alloc(512);
  const w32 = (value, offset) => little ? data.writeUInt32LE(value, offset) : data.writeUInt32BE(value, offset);
  const w64 = (value, offset) => little ? data.writeBigUInt64LE(BigInt(value), offset) : data.writeBigUInt64BE(BigInt(value), offset);
  w32(fat64 ? 0xcafebabf : 0xcafebabe, 0); w32(2, 4);
  slices.forEach((slice, index) => {
    const cursor = 8 + index * (fat64 ? 32 : 20), start = 128 + index * 128;
    w32(index ? 0x0100000c : 0x01000007, cursor); w32(3, cursor + 4);
    if (fat64) { w64(start, cursor + 8); w64(slice.length, cursor + 16); }
    else { w32(start, cursor + 8); w32(slice.length, cursor + 12); }
    slice.copy(data, start);
  });
  return data;
}

test('parse thin 32/64 bit and both byte orders; ignore non-executables', () => {
  for (const little of [true, false]) for (const is64 of [true, false]) {
    assert.equal(executableUuids(thin(7, little, is64))[0].offset, (is64 ? 32 : 28) + 8);
    assert.deepEqual(executableUuids(thin(7, little, is64, 6)), []);
  }
  assert.deepEqual(executableUuids(Buffer.from('not a Mach-O')), []);
});

test('parse universal 32/64 bit architecture tables with both byte orders', () => {
  for (const fat64 of [true, false]) for (const little of [true, false]) {
    assert.deepEqual(executableUuids(fat(fat64, little)).map(entry => entry.cpu), [0x01000007, 0x0100000c]);
  }
});

test('UUID is stable and distinct per project, executable and CPU', () => {
  const args = ['com.lynxcode.websitebuilder', 'Contents/MacOS/LynxCode', 0x01000007, 3];
  const original = expectedUuid(...args);
  assert.deepEqual(original, expectedUuid(...args));
  assert.notDeepEqual(original, expectedUuid('org.genrev.desktop', ...args.slice(1)));
  assert.notDeepEqual(original, expectedUuid(args[0], 'Contents/MacOS/Helper', ...args.slice(2)));
  assert.notDeepEqual(original, expectedUuid(args[0], args[1], 0x0100000c, 3));
  assert.equal(original[6] >> 4, 8); assert.equal(original[8] >> 6, 2);
});

test('reject malformed, missing and duplicate UUID commands or unsafe fat slices', () => {
  const missing = thin(); missing.writeUInt32LE(0x1c, 32);
  assert.throws(() => executableUuids(missing), /exactly one/);
  const badLength = thin(); badLength.writeUInt32LE(1000, 36);
  assert.throws(() => executableUuids(badLength), /command size/);
  const duplicate = Buffer.concat([thin().subarray(0, 56), thin().subarray(32, 56)]);
  duplicate.writeUInt32LE(2, 16); duplicate.writeUInt32LE(48, 20);
  assert.throws(() => executableUuids(duplicate), /duplicate/);
  assert.throws(() => executableUuids(thin().subarray(0, 20)), /Truncated/);
  const overlap = fat(); overlap.writeUInt32BE(128, 36);
  assert.throws(() => executableUuids(overlap), /Overlapping/);
  const bounds = fat(); bounds.writeUInt32BE(10000, 16);
  assert.throws(() => executableUuids(bounds), /slice/);
});

test('afterPack rewrites main, Helpers, crash handler and bundled Node before signing; verification is read-only', async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'mac-uuid-test-'));
  const app = path.join(temporary, 'LynxCode.app');
  const names = [
    'Contents/MacOS/LynxCode',
    'Contents/Frameworks/LynxCode Helper.app/Contents/MacOS/LynxCode Helper',
    'Contents/Frameworks/LynxCode Helper (Renderer).app/Contents/MacOS/LynxCode Helper (Renderer)',
    'Contents/Frameworks/Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler',
    'Contents/Resources/runtime/node', 'Contents/Resources/runtime/bin/node',
  ];
  const original = fat();
  try {
    for (const relative of [...names, 'Contents/Frameworks/lib.dylib', 'Contents/Resources/unrelated']) {
      const file = path.join(app, relative);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, relative.endsWith('lib.dylib') ? thin(7, true, true, 6) : original, { mode: 0o755 });
    }
    const context = { electronPlatformName: 'darwin', appOutDir: temporary, packager: { appInfo: { id: 'com.lynxcode.websitebuilder', productFilename: 'LynxCode' } } };
    await assert.rejects(verifyBundle(app, context.packager.appInfo.id, 'LynxCode'), /mismatch/);
    await hook(context);
    assert.equal(await verifyBundle(app, context.packager.appInfo.id, 'LynxCode'), names.length * 2);
    const uuids = new Set();
    for (const relative of names) {
      const result = await fs.readFile(path.join(app, relative));
      const masked = Buffer.from(result);
      for (const entry of executableUuids(result)) {
        uuids.add(result.subarray(entry.offset, entry.offset + 16).toString('hex'));
        original.copy(masked, entry.offset, entry.offset, entry.offset + 16);
      }
      assert.deepEqual(masked, original, 'all bytes outside LC_UUID must remain intact');
      await hook(context);
      assert.deepEqual(await fs.readFile(path.join(app, relative)), result, 'repeat build must be stable');
    }
    assert.equal(uuids.size, names.length * 2);
    assert.deepEqual(await fs.readFile(path.join(app, 'Contents/Resources/unrelated')), original);
    assert.deepEqual(await fs.readFile(path.join(app, 'Contents/Frameworks/lib.dylib')), thin(7, true, true, 6));
    const main = path.join(app, names[0]);
    const tampered = await fs.readFile(main); tampered[executableUuids(tampered)[0].offset] ^= 1;
    await fs.writeFile(main, tampered);
    await assert.rejects(verifyBundle(app, context.packager.appInfo.id, 'LynxCode'), /mismatch/);
    assert.deepEqual(await fs.readFile(main), tampered, 'verification never modifies a signed artifact');
    await assert.doesNotReject(hook({ electronPlatformName: 'win32' }));
  } finally { await fs.rm(temporary, { recursive: true, force: true }); }
});
