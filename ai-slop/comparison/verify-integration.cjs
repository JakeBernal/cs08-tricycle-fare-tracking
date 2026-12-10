// CS08 - Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 10, 2026
// Offline documentation/integrity checks; does not execute comparison assertions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const base = path.join(root, 'ai-slop');
const read = file => fs.readFileSync(file, 'utf8');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const copied = JSON.parse(read(path.join(base, 'integration-integrity.json')));
for (const row of copied.files) assert.equal(hash(path.resolve(base, row.copy)), row.sha256, row.copy);
const readme = read(path.join(root, 'README.md'));
assert.deepEqual([...readme.matchAll(/^## (\d+)\./gm)].map(match => Number(match[1])), Array.from({ length: 16 }, (_, i) => i + 1));
for (const [, link] of readme.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(?:https?:|mailto:|#)/.test(link)) continue;
    const target = decodeURIComponent(link.split('#')[0]);
    assert.ok(fs.existsSync(path.resolve(root, target)), 'README link: ' + link);
}
for (const relative of ['public/architecture.html', 'docs/architecture.html']) {
    const file = path.join(root, relative);
    const html = read(file);
    for (const [, link] of html.matchAll(/(?:href|src)="([^\"]+)"/g)) {
        if (/^(?:https?:|mailto:)/.test(link)) continue;
        const [pathname, fragment] = link.split('#');
        const target = pathname ? path.resolve(pathname.startsWith('/') ? path.join(root, 'public') : path.dirname(file), pathname.replace(/^\//, '')) : file;
        assert.ok(fs.existsSync(target), relative + ': ' + link);
        if (fragment && target.endsWith('.html')) assert.ok(read(target).includes('id="' + fragment + '"'), link);
    }
    for (const marker of ['id="comparison"', 'href="#comparison"', 'arch-auto', 'arch-light', 'arch-dark', 'Status and color legend', 'Build and deployment pipeline', 'Numbered runtime workflows']) assert.ok(html.includes(marker), relative + ': ' + marker);
    assert.equal((html.match(/<img src="[^\"]*assets\/comparison\//g) || []).length, 6);
    assert.doesNotMatch(html, /AI Slop comparison &mdash; pending/);
}
const css = read(path.join(root, 'public/css/architecture.css'));
assert.match(css, /arch-screenshot-pair img\{[^}]*width:100%;height:auto/);
assert.match(css, /@media\(max-width:800px\).*arch-criteria,.arch-screenshot-pair/);
assert.match(css, /prefers-color-scheme:dark/);
assert.match(css, /--arch-ink:#edf2ff/);
assert.equal(fs.readdirSync(path.join(root, 'public/assets/comparison')).length, 6);
for (const file of fs.readdirSync(path.join(root, 'public/assets/comparison'))) assert.match(file, /\.png$/);
assert.equal(JSON.parse(read(path.join(base, 'package.json'))).type, 'commonjs');
assert.equal(JSON.parse(read(path.join(root, 'package.json'))).scripts.test, 'node --test');
for (const filename of ['harness.cjs', 'run.cjs']) assert.doesNotMatch(read(path.join(__dirname, filename)), /C:[/\\](?:tricyclefare-frontend|trike-ai-slop-baseline)/i);
function checkDiscovery(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            assert.notEqual(entry.name, 'test');
            checkDiscovery(file);
        } else if (/\.(?:[cm]?js)$/.test(entry.name)) {
            assert.doesNotMatch(entry.name, /(?:^test[-.]|[.-]test\.|^test\.)/);
        }
    }
}
checkDiscovery(base);
console.log('PASS: copied evidence hashes, 16 README sections, all local links, both architecture pages, six public images, responsive/theme CSS and discovery isolation.');
