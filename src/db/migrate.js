// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Operator-only local migration CLI. Never load .env or run from app startup.
import { pathToFileURL } from 'node:url';
import { migrationConfig, migrationOptions, loadMigrations, runMigrations } from './migrationRunner.js';
export async function main(args = process.argv.slice(2), env = process.env) {
    let connection;
    try {
        const config = migrationConfig(env);
        const options = migrationOptions(args, config.database);
        const migrations = await loadMigrations();
        const { default: mysql } = await import('mysql2/promise');
        connection = await mysql.createConnection(config);
        const plan = await runMigrations(connection, config, { ...options, migrations });
        for (const item of plan) console.log(`${item.version}: ${item.action} ${item.table}`);
        console.log(options.apply ? 'Local migrations verified and recorded.' : 'Read-only plan; no schema or data changed.');
        return true;
    } catch {
        console.error('Migration stopped. Inspect target configuration, grants, schema and migration history privately; see docs/eligibility-foundation.md. No driver details are logged.');
        return false;
    } finally {
        if (connection) await connection.end();
    }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    if (!await main()) process.exitCode = 1;
}
