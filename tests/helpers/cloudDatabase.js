// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026
// In-memory SQL double; never opens a database connection.
import { TARGET, expectedColumns } from "../../src/db/seedCloud.js";

export const env = { CLOUD_SEED_HOST: TARGET.host, CLOUD_SEED_PORT: '4000',
    CLOUD_SEED_DATABASE: TARGET.database, CLOUD_SEED_USER: 'cluster.cs08_app',
    CLOUD_SEED_PASSWORD: 'mock-only-database-password' };
export const settings = { id: 7, base_fare: '15.00', included_km: '1.000', rate_per_km: '5.00',
    minimum_fare: '15.00', student_discount: '20', senior_discount: '20', pwd_discount: '20', is_active: 1 };

export function fakeDatabase() {
    const data = { users: [{ id: 1, name: 'Existing account', email: 'existing@example.org', role: 'admin', password_hash: 'untouched' }],
        fare_settings: [structuredClone(settings)], route_history: [], fare_calculations: [], activity_logs: [] };
    const foreign = [['fare_settings', 'updated_by', 'users'], ['route_history', 'user_id', 'users'],
        ['fare_calculations', 'user_id', 'users'], ['fare_calculations', 'route_id', 'route_history'],
        ['fare_calculations', 'fare_setting_id', 'fare_settings'], ['activity_logs', 'user_id', 'users']];
    return { data, queries: [], commits: 0, rollbacks: 0, ended: 0, snapshot: null,
        identity: { db: TARGET.database, version: '8.0.11-TiDB-v8.5', account: 'cs08_app@%' },
        grants: [{ grant: `GRANT SELECT, INSERT, UPDATE, DELETE ON \`${TARGET.database}\`.* TO 'cs08_app'@'%'` }],
        columns: Object.entries(expectedColumns).flatMap(([table, columns]) => Object.entries(columns).map(([column, type]) => ({ TABLE_NAME: table,
            COLUMN_NAME: column, COLUMN_TYPE: type.replace('int unsigned', 'int(10) unsigned').replace(/^tinyint$/, 'tinyint(1)'),
            COLUMN_KEY: column === 'id' ? 'PRI' : '', EXTRA: column === 'id' ? 'auto_increment' : '', IS_NULLABLE: 'NO' }))),
        async beginTransaction() { this.snapshot = structuredClone(this.data); },
        async commit() { this.commits++; },
        async rollback() { this.rollbacks++; if (this.snapshot) Object.assign(this.data, structuredClone(this.snapshot)); },
        async end() { this.ended++; },
        async execute(sql, params = []) {
            this.queries.push({ sql, params });
            if (this.failOn && sql.includes(this.failOn)) throw new Error('Simulated private driver diagnostic');
            if (sql.startsWith('SELECT DATABASE()')) return [[this.identity]];
            if (sql === 'SHOW GRANTS') return [this.grants];
            if (sql.includes('information_schema.TABLES')) return [Object.keys(expectedColumns).map(TABLE_NAME => ({ TABLE_NAME, ENGINE: 'InnoDB' }))];
            if (sql.includes('information_schema.COLUMNS')) return [this.columns];
            if (sql.includes('information_schema.STATISTICS')) return [[{ INDEX_NAME: 'email', COLUMN_NAME: 'email', SEQ_IN_INDEX: 1 }]];
            if (sql.includes('information_schema.KEY_COLUMN_USAGE')) return [foreign.map(([TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME]) => ({ TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME: 'id' }))];
            if (sql.startsWith('SET SESSION')) return [[]];
            if (sql.startsWith('UPDATE ')) {
                const [, table, assignments] = /^UPDATE (\w+) SET (.+) WHERE id = \? AND user_id = \?$/.exec(sql);
                const row = this.data[table].find(row => row.id === params.at(-2) && row.user_id === params.at(-1));
                if (!row) return [{ affectedRows: 0 }];
                assignments.split(', ').forEach((assignment, index) => {
                    const column = assignment.split(' = ')[0];
                    const decimal = /^decimal\(\d+,(\d+)\)$/.exec(expectedColumns[table][column]);
                    row[column] = decimal ? Number(params[index]).toFixed(Number(decimal[1])) : params[index];
                });
                return [{ affectedRows: 1 }];
            }
            if (sql.startsWith('INSERT INTO')) {
                const [, table, columns] = /^INSERT INTO (\w+) \(([^)]+)\)/.exec(sql);
                const record = Object.fromEntries(columns.split(', ').map((key, i) => [key, params[i]]));
                // Emulate DECIMAL storage rounding and mysql2's default string results.
                for (const [column, value] of Object.entries(record)) {
                    const decimal = /^decimal\(\d+,(\d+)\)$/.exec(expectedColumns[table][column]);
                    if (decimal) record[column] = Number(value).toFixed(Number(decimal[1]));
                }
                const id = this.data[table].length + 10;
                this.data[table].push({ id, ...(table === 'route_history' ? { route_geometry: null } : {}), ...record });
                return [{ insertId: id }];
            }
            if (sql.startsWith('SELECT * FROM fare_settings WHERE is_active')) return [this.data.fare_settings.filter(row => row.is_active)];
            if (sql.startsWith('SELECT id FROM fare_settings ORDER BY id')) return [[{ id: this.data.fare_settings[0]?.id }]];
            if (sql.startsWith('SELECT * FROM fare_settings WHERE id')) return [this.data.fare_settings.filter(row => row.id === params[0])];
            if (sql.includes('FROM users WHERE email = ?')) return [this.data.users.filter(row => row.email === params[0])];
            if (sql.startsWith('SELECT id FROM route_history WHERE origin_name')) return [this.data.route_history.filter(row => row.origin_name === params[0]).map(row => ({ id: row.id }))];
            if (sql.startsWith('SELECT * FROM route_history WHERE origin_name IN')) return [this.data.route_history.filter(row => params.slice(0, 2).includes(row.origin_name) || params.slice(2).includes(row.destination_name))];
            if (sql.startsWith('SELECT * FROM route_history')) return [this.data.route_history.filter(row => row.origin_name === params[0] || row.destination_name === params[1])];
            if (sql.startsWith('SELECT * FROM fare_calculations')) return [this.data.fare_calculations.filter(row => row.route_id === params[0])];
            if (sql.startsWith('SELECT * FROM activity_logs')) return [this.data.activity_logs.filter(row => row.description === params[0])];
            throw new Error(`Unhandled mock query: ${sql}`);
        }
    };
}
