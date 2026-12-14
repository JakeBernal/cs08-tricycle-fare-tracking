// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Provider-independent contract: put, read, remove, cleanup. No public URLs.
import { randomBytes, createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, lstat, realpath, open, rename, unlink, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export class DocumentError extends Error {
    constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; }
}
export const defaultDocumentLimits = Object.freeze({ maxBytes: 5 * 1024 * 1024, maxWidth: 4096, maxHeight: 4096, maxPixels: 12000000, maxFiles: 3 });
export function documentLimits(overrides = {}) {
    if (Object.keys(overrides).some(key => !(key in defaultDocumentLimits))) throw new DocumentError('Unknown document limit.');
    const limits = { ...defaultDocumentLimits, ...overrides };
    for (const value of Object.values(limits)) if (!Number.isSafeInteger(value) || value < 1) throw new DocumentError('Invalid document limit.');
    if (limits.maxBytes > 20 * 1024 * 1024 || limits.maxWidth > 8192 || limits.maxHeight > 8192 || limits.maxPixels > 24000000 || limits.maxFiles > 10) throw new DocumentError('Document limit exceeds development safety ceiling.');
    return Object.freeze(limits);
}
export function requireSyntheticMode(environment, syntheticOnly, staging = false) {
    if (environment === 'synthetic-staging' && syntheticOnly === true && staging === true) return;
    if (!['development', 'test'].includes(environment) || syntheticOnly !== true || process.env.NODE_ENV === 'production') {
        throw new DocumentError('Eligibility collection is disabled outside synthetic development/testing.', 503);
    }
}
export function validateFilename(filename) {
    if (typeof filename !== 'string' || filename.length > 100 || !/^[a-zA-Z0-9][a-zA-Z0-9 _.-]*\.(jpe?g|png)$/i.test(filename) ||
        filename.includes('..') || /[\\/:\x00-\x1f\x7f]/.test(filename) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(filename)) {
        throw new DocumentError('Use a simple JPEG or PNG filename.');
    }
}
export function imageSignature(bytes) {
    if (!Buffer.isBuffer(bytes)) throw new DocumentError('Image bytes are required.');
    if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
    if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
    throw new DocumentError('Only JPEG and PNG image content is supported.');
}
export async function normalizeImage({ bytes, filename, mimeType }, limits = documentLimits()) {
    validateFilename(filename);
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > limits.maxBytes) throw new DocumentError('Image exceeds the allowed byte size.', 413);
    const format = imageSignature(bytes);
    if ((/\.png$/i.test(filename) ? 'png' : 'jpeg') !== format || mimeType !== 'image/' + format) throw new DocumentError('Image name, type and signature must match.');
    try {
        const image = sharp(bytes, { failOn: 'warning', limitInputPixels: limits.maxPixels, pages: 1 });
        const metadata = await image.metadata();
        if (metadata.format !== format || !metadata.width || !metadata.height || metadata.width > limits.maxWidth || metadata.height > limits.maxHeight ||
            metadata.width * metadata.height > limits.maxPixels || (metadata.pages || 1) !== 1 || metadata.pageHeight || (metadata.orientation > 4 && (metadata.width > limits.maxHeight || metadata.height > limits.maxWidth))) throw new Error('Invalid image dimensions or frames.');
        // metadata() alone does NOT decode pixels. toBuffer() forces a full decode
        // and re-encode. No keepMetadata/withMetadata: EXIF, GPS, XMP are stripped.
        const { data, info } = await image.rotate().toFormat(format).timeout({ seconds: 10 }).toBuffer({ resolveWithObject: true });
        if (!data.length || data.length > limits.maxBytes || info.width > limits.maxWidth || info.height > limits.maxHeight) throw new Error('Invalid normalized size.');
        return { bytes: data, mimeType: 'image/' + format, width: info.width, height: info.height,
            byteSize: data.length, sha256: createHash('sha256').update(data).digest('hex') };
    } catch {
        throw new DocumentError('Image could not be safely decoded within the configured limits.');
    }
}
const isWithin = (parent, child) => {
    const relative = path.relative(parent, child);
    return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
};
const validKey = key => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key);
export async function createLocalPrivateStore({ root, environment = 'disabled', syntheticOnly = false, limits: overrides, now = Date.now } = {}) {
    requireSyntheticMode(environment, syntheticOnly);
    const limits = documentLimits(overrides);
    const repository = await realpath(fileURLToPath(new URL('../../', import.meta.url)));
    if (typeof root !== 'string' || !path.isAbsolute(root) || isWithin(repository, path.resolve(root)) || isWithin(path.resolve(root), repository)) throw new DocumentError('Private storage must be outside and separate from the repository.');
    // Operator/test harness provisions the root first. Do not create a path
    // whose parent might redirect through a junction into the public webroot.
    const rootStat = await lstat(root);
    const resolved = await realpath(root);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || isWithin(repository, resolved) || isWithin(resolved, repository)) throw new DocumentError('Unsafe private storage directory.');
    const objects = path.join(resolved, 'objects'), pending = path.join(resolved, 'pending');
    for (const directory of [objects, pending]) await mkdir(directory, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    const guard = async () => {
        requireSyntheticMode(environment, syntheticOnly);
        for (const directory of [resolved, objects, pending]) {
            const stat = await lstat(directory);
            if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(directory) !== directory) throw new DocumentError('Private storage directory changed.', 503);
        }
    };
    await guard();
    const location = (directory, key) => {
        if (!validKey(key)) throw new DocumentError('Invalid private storage key.');
        return path.join(directory, key);
    };
    const safeUnlink = async filename => {
        const stat = await lstat(filename).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
        if (!stat) return;
        if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw new DocumentError('Unsafe private storage entry.', 503);
        await unlink(filename);
    };
    let work = Promise.resolve(), activePuts = 0;
    // Serializes writes/cleanup in this local adapter; no cross-process guarantees.
    const exclusive = action => {
        const result = work.then(action); work = result.catch(() => {}); return result;
    };
    return Object.freeze({
        limits,
        async put(input) {
            await guard();
            if (input.synthetic !== true) throw new DocumentError('Synthetic evidence acknowledgement is required.');
            if (activePuts >= 2) throw new DocumentError('Private image processing is busy.', 503);
            activePuts++;
            try {
                const image = await normalizeImage(input, limits);
                return await exclusive(async () => {
                    await guard();
                    const key = randomBytes(32).toString('hex');
                    const temporary = location(pending, key), destination = location(objects, key);
                    let file;
                    try {
                        file = await open(temporary, 'wx', 0o600);
                        await file.writeFile(image.bytes); await file.sync(); await file.close(); file = null;
                        // An existing random destination is never overwritten.
                        if (await lstat(destination).catch(error => { if (error.code === 'ENOENT') return null; throw error; })) throw new DocumentError('Storage collision.', 503);
                        await rename(temporary, destination);
                        const { bytes: discarded, ...metadata } = image;
                        void discarded;
                        return { key, ...metadata };
                    } finally {
                        if (file) await file.close();
                        await safeUnlink(temporary);
                    }
                });
            } finally { activePuts--; }
        },
        async read(key) {
            await guard();
            const filename = location(objects, key);
            const stat = await lstat(filename);
            if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > limits.maxBytes) throw new DocumentError('Unsafe private storage entry.', 503);
            const file = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
            try {
                const opened = await file.stat();
                if (!opened.isFile() || opened.nlink !== 1 || opened.size !== stat.size || opened.ino !== stat.ino) throw new DocumentError('Private storage entry changed.', 503);
                const bytes = await file.readFile();
                if (bytes.length > limits.maxBytes) throw new DocumentError('Private storage entry exceeds limits.', 503);
                return bytes;
            } finally { await file.close(); }
        },
        remove(key) { return exclusive(async () => { await guard(); await safeUnlink(location(objects, key)); }); },
        cleanup({ olderThanMs, referencedKeys } = {}) {
            // A complete authoritative key set is mandatory. Missing DB state must
            // never be interpreted as an empty set. Caller holds maintenance lock.
            if (!(referencedKeys instanceof Set) || [...referencedKeys].some(key => !validKey(key)) || !Number.isSafeInteger(olderThanMs) || olderThanMs < 60000) throw new DocumentError('Cleanup requires a complete reference set and an explicit grace period.');
            return exclusive(async () => {
                await guard(); let removed = 0;
                for (const directory of [pending, objects]) for (const key of await readdir(directory)) {
                    if (!validKey(key) || (directory === objects && referencedKeys.has(key))) continue;
                    const filename = location(directory, key), stat = await lstat(filename);
                    if (now() - stat.mtimeMs >= olderThanMs) { await safeUnlink(filename); removed++; }
                }
                return removed;
            });
        }
    });
}
