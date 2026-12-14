// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Declarative, additive CREATE-only DDL and fail-closed schema verification.
export const ledger = {
    name: 'schema_migrations',
    columns: {
        version: { type: 'INT UNSIGNED', nullable: false },
        name: { type: 'VARCHAR(100)', nullable: false },
        checksum: { type: 'CHAR(64)', nullable: false },
        status: { type: "ENUM('applying','applied')", nullable: false },
        completed_steps: { type: 'INT UNSIGNED', nullable: false, default: 0 },
        started_at: { type: 'TIMESTAMP', nullable: false, default: 'CURRENT_TIMESTAMP' },
        applied_at: { type: 'TIMESTAMP' }
    },
    primary: ['version']
};
const identifier = value => {
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(value)) throw new Error('Invalid migration identifier.');
    return '`' + value + '`';
};
const names = values => values.map(identifier).join(', ');
const literal = value => typeof value === 'number' ? String(value) : "'" + value.replaceAll("'", "''") + "'";
export function createTableSQL(table) {
    const parts = Object.entries(table.columns).map(([name, column]) => {
        if (!/^(INT UNSIGNED|BOOLEAN|VARCHAR\(\d+\)|CHAR\(\d+\)|TEXT|MEDIUMBLOB|JSON|TIMESTAMP|DATETIME\(3\)|DECIMAL\(\d+,\d+\)|ENUM\('[a-z_/]+'(?:,'[a-z_/]+')*\))$/.test(column.type)) throw new Error('Unsupported migration column type.');
        if (column.generated) return `${identifier(name)} ${column.type} GENERATED ALWAYS AS (${column.generated}) STORED`;
        return `${identifier(name)} ${column.type} ${column.nullable === false ? 'NOT NULL' : 'NULL'}` +
            (column.default === undefined ? '' : ' DEFAULT ' + (column.default === 'CURRENT_TIMESTAMP' ? 'CURRENT_TIMESTAMP' : literal(column.default))) +
            (column.autoIncrement ? ' AUTO_INCREMENT' : '') + (column.onUpdate ? ' ON UPDATE CURRENT_TIMESTAMP' : '');
    });
    parts.push(`PRIMARY KEY (${names(table.primary)})`);
    for (const [i, columns] of (table.unique || []).entries()) parts.push(`UNIQUE KEY ${identifier('uq_' + i)} (${names(columns)})`);
    for (const [i, columns] of (table.indexes || []).entries()) parts.push(`KEY ${identifier('ix_' + i)} (${names(columns)})`);
    for (const [i, key] of (table.foreignKeys || []).entries()) {
        if (!['RESTRICT', 'CASCADE', 'SET NULL'].includes(key.onDelete)) throw new Error('Invalid foreign key action.');
        parts.push(`CONSTRAINT ${identifier(table.name + '_fk_' + i)} FOREIGN KEY (${names(key.columns)}) REFERENCES ${identifier(key.table)} (${names(key.references)}) ON DELETE ${key.onDelete}`);
    }
    for (const check of table.checks || []) parts.push(`CHECK (${check})`);
    return `CREATE TABLE IF NOT EXISTS ${identifier(table.name)} (\n${parts.join(',\n')}\n) ENGINE=InnoDB`;
}
export const normalizeType = value => value.toLowerCase().replace(/\b(int|tinyint)\(\d+\)/g, '$1').replace('boolean', 'tinyint').replace(/\s+/g, '');
// Normalize the escaped approval literal returned by MySQL metadata.
export const normalizeExpression = value => (value || '')
    .toLowerCase()
    .replace(/_utf8mb4\\'approved\\'/g, "'approved'")
    .replace(/_[a-z0-9]+(?=')/g, '')
    .replace(/[`()\s]/g, '')
    .replaceAll('!=', '<>');
const normalizeDefault = value => value == null ? null : /^-?\d+(\.\d+)?$/.test(String(value)) ? String(Number(value)) : String(value).toLowerCase().replace(/\(\)/g, '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function verifyTable(table, metadata) {
    const drift = () => { throw new Error(`Schema drift in ${table.name}; inspect privately before resuming.`); };
    if (!metadata || metadata.engine?.toLowerCase() !== 'innodb') drift();
    for (const [name, expected] of Object.entries(table.columns)) {
        const found = metadata.columns.find(column => column.COLUMN_NAME === name);
        if (!found || normalizeType(found.COLUMN_TYPE) !== normalizeType(expected.type) ||
            (found.IS_NULLABLE === 'YES') !== (expected.nullable !== false) ||
            Boolean(found.EXTRA?.includes('auto_increment')) !== Boolean(expected.autoIncrement) ||
            normalizeExpression(found.GENERATION_EXPRESSION) !== normalizeExpression(expected.generated) ||
            Boolean(found.EXTRA?.toLowerCase().includes('on update current_timestamp')) !== Boolean(expected.onUpdate) ||
            normalizeDefault(found.COLUMN_DEFAULT) !== normalizeDefault(expected.default)) drift();
    }
    const groups = Object.values(Object.groupBy(metadata.indexes, row => row.INDEX_NAME)).map(rows => ({
        primary: rows[0].INDEX_NAME === 'PRIMARY', unique: Number(rows[0].NON_UNIQUE) === 0,
        columns: rows.toSorted((a, b) => a.SEQ_IN_INDEX - b.SEQ_IN_INDEX).map(row => row.COLUMN_NAME),
        full: rows.every(row => row.SUB_PART == null)
    }));
    if (!groups.some(group => group.primary && group.full && same(group.columns, table.primary))) drift();
    for (const columns of table.unique || []) if (!groups.some(group => group.unique && group.full && same(group.columns, columns))) drift();
    for (const columns of table.indexes || []) if (!groups.some(group => group.full && same(group.columns, columns))) drift();
    const foreign = Object.values(Object.groupBy(metadata.foreignKeys, row => row.CONSTRAINT_NAME));
    for (const expected of table.foreignKeys || []) {
        if (!foreign.some(rows => {
            const sorted = rows.toSorted((a, b) => a.ORDINAL_POSITION - b.ORDINAL_POSITION);
            return same(sorted.map(row => row.COLUMN_NAME), expected.columns) &&
                same(sorted.map(row => row.REFERENCED_COLUMN_NAME), expected.references) &&
                sorted.every(row => row.REFERENCED_TABLE_NAME === expected.table &&
                    row.REFERENCED_TABLE_SCHEMA === metadata.database && row.DELETE_RULE === expected.onDelete);
        })) drift();
    }
    for (const expected of table.checks || []) if (!metadata.checks.some(row =>
        row.ENFORCED === 'YES' && normalizeExpression(row.CHECK_CLAUSE) === normalizeExpression(expected))) drift();
}
export async function inspectTable(connection, database, name) {
    const [[table]] = await connection.execute('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [database, name]);
    if (!table) return null;
    const [columns] = await connection.execute('SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA, GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [database, name]);
    const [indexes] = await connection.execute('SELECT INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME, SUB_PART FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [database, name]);
    const [foreignKeys] = await connection.execute(`SELECT k.CONSTRAINT_NAME, k.ORDINAL_POSITION, k.COLUMN_NAME, k.REFERENCED_TABLE_SCHEMA, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.DELETE_RULE
        FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
        ON k.CONSTRAINT_SCHEMA = r.CONSTRAINT_SCHEMA AND k.TABLE_NAME = r.TABLE_NAME AND k.CONSTRAINT_NAME = r.CONSTRAINT_NAME
        WHERE k.TABLE_SCHEMA = ? AND k.TABLE_NAME = ?`, [database, name]);
    const [checks] = await connection.execute(`SELECT c.CHECK_CLAUSE, t.ENFORCED FROM information_schema.CHECK_CONSTRAINTS c
        JOIN information_schema.TABLE_CONSTRAINTS t ON c.CONSTRAINT_SCHEMA = t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME = t.CONSTRAINT_NAME
        WHERE t.TABLE_SCHEMA = ? AND t.TABLE_NAME = ? AND t.CONSTRAINT_TYPE = 'CHECK'`, [database, name]);
    return { database, engine: table.ENGINE, columns, indexes, foreignKeys, checks };
}
