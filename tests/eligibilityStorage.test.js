// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Only generated colored pixels; never opens real identity documents.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir, writeFile, utimes, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createLocalPrivateStore, normalizeImage, documentLimits, validateFilename, imageSignature } from '../src/services/documentStorage.js';
process.env.NODE_ENV = 'test';
const image = async (format = 'png', size = 8) => sharp({ create: { width: size, height: size, channels: 3, background: '#4e3370' } }).withMetadata().toFormat(format).toBuffer();
async function fixture(action) {
    const directory = await mkdtemp(path.join(tmpdir(), 'trike-synthetic-documents-'));
    try { return await action(directory, await createLocalPrivateStore({ root: directory, environment: 'test', syntheticOnly: true })); }
    finally {
        assert.equal(path.dirname(path.resolve(directory)), path.resolve(tmpdir()));
        await rm(directory, { recursive: true, force: true });
    }
}
test('JPEG/PNG are fully re-encoded and EXIF/ICC metadata is removed', async () => {
    for (const format of ['jpeg', 'png']) {
        const bytes = await image(format), original = await sharp(bytes).metadata();
        assert.ok(original.exif || original.icc);
        const result = await normalizeImage({ bytes, filename: 'synthetic.' + format, mimeType: 'image/' + format });
        const metadata = await sharp(result.bytes).metadata();
        assert.equal(metadata.format, format); assert.equal(metadata.exif, undefined); assert.equal(metadata.icc, undefined); assert.equal(metadata.xmp, undefined);
        assert.equal(result.width, 8); assert.equal(result.height, 8); assert.equal(result.byteSize, result.bytes.length);
        assert.match(result.sha256, /^[a-f0-9]{64}$/);
    }
});
test('Unsafe names, paths, Windows devices, control characters and disguised extensions are rejected', () => {
    for (const filename of ['../a.png', '..\\a.png', '/a.png', 'C:\\secret.png', 'a/b.png', 'a:b.png', 'nul.png', 'CON.jpg', 'a\0.png', 'a.png.html', 'a..png', '.png']) assert.throws(() => validateFilename(filename));
    for (const filename of ['synthetic.png', 'test 1.jpeg', 'a-b.JPG']) validateFilename(filename);
});
test('Signature alone is insufficient; corrupt pixels and mismatched MIME/extensions fail', async () => {
    const bytes = await image();
    assert.throws(() => imageSignature(Buffer.from('<svg>')));
    await assert.rejects(normalizeImage({ bytes, filename: 'fake.jpg', mimeType: 'image/jpeg' }));
    await assert.rejects(normalizeImage({ bytes, filename: 'fake.png', mimeType: 'text/html' }));
    await assert.rejects(normalizeImage({ bytes: bytes.subarray(0, 40), filename: 'broken.png', mimeType: 'image/png' }), /decoded/);
    const corrupted = Buffer.from(bytes); const idat = corrupted.indexOf(Buffer.from('IDAT'));
    corrupted[idat + 7] ^= 255;
    await assert.rejects(normalizeImage({ bytes: corrupted, filename: 'corrupt.png', mimeType: 'image/png' }), /decoded/);
});
test('Byte size, dimensions, pixels and configuration ceilings are enforced', async () => {
    const input = { bytes: await image(), filename: 'synthetic.png', mimeType: 'image/png' };
    for (const overrides of [{ maxBytes: 10 }, { maxWidth: 4 }, { maxHeight: 4 }, { maxPixels: 10 }]) await assert.rejects(normalizeImage(input, documentLimits(overrides)));
    for (const overrides of [{ maxFiles: 0 }, { maxBytes: Infinity }, { maxPixels: 24000001 }, { maxFiles: 11 }, { unknown: 1 }]) assert.throws(() => documentLimits(overrides));
});
test('Production/default collection is disabled and repository storage is rejected', async () => {
    for (const options of [{}, { root: tmpdir(), environment: 'production', syntheticOnly: true }, { root: tmpdir(), environment: 'test' }, { root: 'relative', environment: 'test', syntheticOnly: true },
        { root: process.cwd(), environment: 'test', syntheticOnly: true }, { root: path.parse(process.cwd()).root, environment: 'test', syntheticOnly: true }]) await assert.rejects(createLocalPrivateStore(options));
    await fixture(async (directory, store) => {
        process.env.NODE_ENV = 'production';
        try { await assert.rejects(store.read('0'.repeat(64)), /disabled/); }
        finally { process.env.NODE_ENV = 'test'; }
    });
});
test('Private adapter uses random keys, exposes no URL and never persists original filenames', async () => fixture(async (directory, store) => {
    const input = { bytes: await image(), filename: 'synthetic-name.png', mimeType: 'image/png', synthetic: true };
    const a = await store.put(input), b = await store.put(input);
    assert.match(a.key, /^[a-f0-9]{64}$/); assert.notEqual(a.key, b.key); assert.equal(a.url, undefined); assert.equal(a.filename, undefined);
    assert.deepEqual((await readdir(path.join(directory, 'objects'))).sort(), [a.key, b.key].sort());
    assert.deepEqual(await readdir(path.join(directory, 'pending')), []);
    assert.equal((await store.read(a.key)).length, a.byteSize);
    await store.remove(a.key); await store.remove(a.key); await assert.rejects(store.read(a.key));
    await assert.rejects(store.put({ ...input, synthetic: false }), /Synthetic/);
    for (const key of ['../x', '..\\x', 'C:\\x', 'a'.repeat(63), 'A'.repeat(64)]) {
        await assert.rejects(store.read(key)); await assert.rejects(store.remove(key));
    }
}));
test('Cleanup preserves referenced/recent files and removes aged incomplete and orphan files', async () => fixture(async (directory, store) => {
    const input = { bytes: await image(), filename: 'synthetic.png', mimeType: 'image/png', synthetic: true };
    const kept = await store.put(input), orphan = await store.put(input), recent = await store.put(input), pending = 'a'.repeat(64);
    const old = new Date(Date.now() - 120000);
    await writeFile(path.join(directory, 'pending', pending), Buffer.from('incomplete synthetic bytes'));
    for (const filename of [path.join(directory, 'objects', kept.key), path.join(directory, 'objects', orphan.key), path.join(directory, 'pending', pending)]) await utimes(filename, old, old);
    assert.throws(() => store.cleanup({ olderThanMs: 60000 }), /reference/);
    assert.equal(await store.cleanup({ olderThanMs: 60000, referencedKeys: new Set([kept.key]) }), 2);
    assert.deepEqual((await readdir(path.join(directory, 'objects'))).sort(), [kept.key, recent.key].sort());
    assert.deepEqual(await readdir(path.join(directory, 'pending')), []);
}));
test('Replaced storage directory or linked entries fail closed', async t => fixture(async (directory, store) => {
    const target = path.join(directory, 'outside.txt'), key = 'b'.repeat(64);
    await writeFile(target, 'synthetic');
    try { await symlink(target, path.join(directory, 'objects', key)); }
    catch (error) { if (error.code === 'EPERM') { t.skip('OS does not permit test symlink creation'); return; } throw error; }
    await assert.rejects(store.read(key), /Unsafe/); await assert.rejects(store.remove(key), /Unsafe/);
}));
