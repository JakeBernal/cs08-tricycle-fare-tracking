// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Internal execution engine: callers MUST verify their target before entry.
import { createTableSQL, inspectTable, ledger, verifyTable } from './migrationSchema.js';

export function validateHistory(migrations, rows) {
    let unfinished = false;
    for (const [index, row] of rows.entries()) {
        const migration = migrations[index];
        if (unfinished || !migration || row.version !== migration.version || row.name !== migration.name || row.checksum !== migration.checksum ||
            !['applying', 'applied'].includes(row.status) || !Number.isInteger(row.completed_steps) || row.completed_steps < 0 || row.completed_steps > migration.tables.length ||
            (row.status === 'applied' && row.completed_steps !== migration.tables.length)) throw new Error('Migration history/checksum mismatch; do not edit the ledger.');
        unfinished = row.status === 'applying';
    }
}
export async function executeMigrationPlan(connection, config, { apply = false, migrations, inspect = inspectTable, ledgerDefinition = ledger } = {}) {
    if (!migrations?.length) throw new Error('Verified migration definitions are required.');
    const ledgerName=ledgerDefinition.name;
    if(!/^[a-z][a-z0-9_]{0,63}$/.test(ledgerName))throw new Error('Invalid migration ledger name.');
    let locked = false;
    const lock = 'trike-schema-' + config.database;
    try {
        if (apply) {
            const [[result]] = await connection.execute('SELECT GET_LOCK(?, 1) AS acquired', [lock]);
            if (Number(result?.acquired) !== 1) throw new Error('Another migration runner holds the lock.');
            locked = true;
        }
        const existingLedger = await inspect(connection, config.database, ledgerName);
        if (existingLedger) verifyTable(ledgerDefinition, existingLedger);
        const [rows] = existingLedger ? await connection.execute('SELECT version, name, checksum, status, completed_steps FROM '+ledgerName+' ORDER BY version') : [[]];
        validateHistory(migrations, rows);
        const plan = [];
        // Preflight every existing table before creating anything, including the ledger.
        for (const migration of migrations) for (const table of migration.tables) {
            const metadata = await inspect(connection, config.database, table.name);
            if (metadata) verifyTable(table, metadata);
            const row = rows.find(item => item.version === migration.version);
            if (row && (row.status === 'applied' || migration.tables.indexOf(table) < row.completed_steps) && !metadata) throw new Error('A recorded migration table is missing.');
            plan.push({ version: migration.version, table: table.name, action: metadata ? 'verify' : 'create' });
        }
        if (!apply) return plan;
        if (!existingLedger) {
            await connection.execute(createTableSQL(ledgerDefinition));
            verifyTable(ledgerDefinition, await inspect(connection, config.database, ledgerName));
        }
        for (const migration of migrations) {
            const row = rows.find(item => item.version === migration.version);
            if (row?.status === 'applied') continue;
            if (!row) await connection.execute('INSERT INTO '+ledgerName+" (version, name, checksum, status, completed_steps) VALUES (?, ?, ?, 'applying', 0)", [migration.version, migration.name, migration.checksum]);
            for (const [index, table] of migration.tables.entries()) {
                const metadata = await inspect(connection, config.database, table.name);
                if (!metadata) await connection.execute(table.sql);
                verifyTable(table, await inspect(connection, config.database, table.name));
                await connection.execute('UPDATE '+ledgerName+' SET completed_steps = ? WHERE version = ? AND checksum = ?', [Math.max(row?.completed_steps || 0, index + 1), migration.version, migration.checksum]);
            }
            await connection.execute('UPDATE '+ledgerName+" SET status = 'applied', applied_at = CURRENT_TIMESTAMP WHERE version = ? AND checksum = ?", [migration.version, migration.checksum]);
        }
        return plan;
    } finally {
        if (locked) await connection.execute('SELECT RELEASE_LOCK(?)', [lock]);
    }
}
