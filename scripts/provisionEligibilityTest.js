// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Run ONLY in the operator's private console; never from an app or public API.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { privateTestAcl } from './privateTestFiles.js';

const args = process.argv.slice(2);
const admin = args.find(arg => arg.startsWith('--admin='))?.slice(8);
if (!args.includes('--create') || args.length !== 2 || !/^[a-zA-Z0-9_]{1,32}$/.test(admin || '')) {
    console.error('Private console only: node scripts/provisionEligibilityTest.js --create --admin=<local administrative user>');
    process.exitCode = 1;
} else {
    const directory = mkdtempSync(path.join(tmpdir(), 'trike-v2-test-'));
    // Protect the parent BEFORE generating credentials or writing any secret.
    privateTestAcl(directory, 'Protect');
    const executable = 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe';
    const mysqlArgs = ['--no-defaults', '--protocol=TCP', '--host=127.0.0.1', '--port=3306', '--user=' + admin, '--password'];
    const mysqlEnv = {...process.env, MYSQL_TEST_LOGIN_FILE: path.join(directory,'unused-login.cnf')};
    console.log('Private prompt 1 of 2: read-only collision and exact-grant checks.');
    const probe = spawnSync(executable, [...mysqlArgs, '--batch', '--skip-column-names',
        "--execute=SELECT @@GLOBAL.partial_revokes, (SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = 'trike_v2_test'), (SELECT COUNT(*) FROM mysql.user WHERE User IN ('trike_migrator_v2_test','trike_fixture_v2_test'))"],
    {stdio:['inherit','pipe','inherit'], windowsHide:false, env:mysqlEnv});
    const preflight = /^(0|1)\t0\t0$/.exec(probe.stdout?.toString().trim() || '');
    if (probe.status !== 0 || !preflight) {
        console.error('Read-only provisioning preflight failed or target names already exist. No creation attempted. Stop and inspect privately.');
        process.exitCode = 1;
    } else {
    // Underscores are privilege wildcards unless partial_revokes is enabled.
    const grantTarget = preflight[1] === '1' ? '`trike_v2_test`' : '`trike\\_v2\\_test`';
    const migrationPassword = randomBytes(32).toString('hex'), fixturePassword = randomBytes(32).toString('hex'), marker = randomBytes(32).toString('hex');
    const configFile = path.join(directory, 'test-config.json');
    // No IF NOT EXISTS: an occupied database/account is a hard stop. The fixture
    // account may reset ONLY this newly created disposable schema during tests.
    const sql = `CREATE DATABASE trike_v2_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'trike_migrator_v2_test'@'127.0.0.1' IDENTIFIED BY '${migrationPassword}';
CREATE USER 'trike_fixture_v2_test'@'127.0.0.1' IDENTIFIED BY '${fixturePassword}';
GRANT SELECT, INSERT, UPDATE, CREATE, ALTER, INDEX, REFERENCES ON ${grantTarget}.* TO 'trike_migrator_v2_test'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON ${grantTarget}.* TO 'trike_fixture_v2_test'@'127.0.0.1';
CREATE TABLE trike_v2_test.trike_test_guard (id INT PRIMARY KEY, marker CHAR(64) NOT NULL);
INSERT INTO trike_v2_test.trike_test_guard VALUES (1, '${marker}');
`;
    console.log('Creates ONLY trike_v2_test and two generated localhost-only test accounts. Existing names cause an error.');
    console.log('The future integration runner may reset synthetic tables ONLY after checking this new schema\'s ownership marker.');
    console.log('Private prompt 2 of 2: enter the local administrator password at mysql.exe\'s console prompt for creation.');
    const result = spawnSync(executable, mysqlArgs,
        { input: sql, stdio: ['pipe','inherit','inherit'], windowsHide: false,
            env: mysqlEnv });
    // Batch stdin aborts on the first SQL error (no --force); passwords never
    // appear in process arguments, SQL files, application logs or shell history.
    if (result.status === 0) {
        writeFileSync(configFile, JSON.stringify({ host: '127.0.0.1', port: 3306, database: 'trike_v2_test',
            user: 'trike_migrator_v2_test', password: migrationPassword, fixtureUser: 'trike_fixture_v2_test', fixturePassword, marker }), { mode: 0o600, flag: 'wx' });
        privateTestAcl(configFile, 'Protect');
        console.log('Provisioned. Keep this configuration private; share only sanitized verification results:');
        console.log(configFile);
    } else {
        console.error('Provisioning did not finish. Inspect the private console; partial DDL may exist. Do not rerun blindly or remove existing databases.');
        process.exitCode = 1;
    }
    }
}
