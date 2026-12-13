// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lstatSync } from 'node:fs';
export function privateTestAcl(filename, mode = 'Verify') {
    if (!['Protect', 'Verify'].includes(mode)) throw new Error('Unexpected ACL action.');
    if (process.platform !== 'win32') {
        const stat = lstatSync(filename);
        if (stat.isSymbolicLink() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid()) throw new Error('Private test permissions required.');
        return;
    }
    // Prevent Windows PowerShell from inheriting PowerShell 7 module paths.
const env = { ...process.env };

for (const key of Object.keys(env)) {
    if (key.toLowerCase() === 'psmodulepath') {
        delete env[key];
    }
}
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
        '-File', fileURLToPath(new URL('./privateTestAcl.ps1', import.meta.url)), '-Mode', mode, '-LiteralPath', filename],
    { stdio: 'pipe', windowsHide: true, env });
    if (result.status !== 0) throw new Error('Private test ACL validation failed.');
}
