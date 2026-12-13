// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Operator-run synthetic setup/server ONLY. Never loads .env or app credentials.
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import { readTestConfig } from './verifyEligibilityTest.js';
import { privateTestAcl } from './privateTestFiles.js';
import { databaseAuthenticationOptions } from '../src/config/databaseAuthentication.js';

export function browserEnvironment(config, root, port = 3004) {
    if (config.host !== '127.0.0.1' || config.database !== 'trike_v2_test' || config.fixtureUser !== 'trike_fixture_v2_test' || config.port !== 3306 || port !== 3004) throw new Error('Unexpected browser test target.');
    return { NODE_ENV: 'development', TZ: 'UTC', HOST: '127.0.0.1', PORT: String(port), DB_HOST: config.host, DB_PORT: String(config.port),
        DB_NAME: config.database, DB_USER: config.fixtureUser, DB_PASSWORD: config.fixturePassword, DB_SSL: 'false',
        JWT_SECRET: randomBytes(48).toString('hex'), JWT_EXPIRES_IN: '1h', ELIGIBILITY_ENABLED: 'true',
        ELIGIBILITY_SYNTHETIC_ONLY: 'true', ELIGIBILITY_STORAGE_ROOT: root };
}

async function guardedConnection(config, publicKeyPath) {
    const authOptions = databaseAuthenticationOptions({
        NODE_ENV: 'development',
        DB_HOST: config.host,
        DB_SERVER_PUBLIC_KEY_PATH: publicKeyPath
    });

    const connection = await mysql.createConnection({
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.fixtureUser,
        password: config.fixturePassword,
        multipleStatements: false,
        connectTimeout: 10000,
        ...authOptions
    });
    try {
        const [[identity]] = await connection.execute('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
        if (identity.db !== 'trike_v2_test' || identity.account.split('@')[0] !== config.fixtureUser || !/^8\.0\./.test(identity.version)) throw new Error('Unexpected server.');
        const [[guard]] = await connection.execute('SELECT marker FROM trike_test_guard WHERE id = 1');
        const [[ledger]] = await connection.execute("SELECT COUNT(*) AS total FROM schema_migrations WHERE status = 'applied' AND version IN (1,2)");
        if (guard?.marker !== config.marker || Number(ledger.total) !== 2) throw new Error('Run isolated migration verification first.');
        return connection;
    } catch (error) { await connection.end(); throw error; }
}

async function createAccounts(connection, directory) {
    const filename = path.join(directory, 'browser-accounts.json');
    const accounts = [
        {name: 'Synthetic Passenger A', email: 'browser-passenger-a@synthetic.test', role: 'passenger'},
        {name: 'Synthetic Passenger B', email: 'browser-passenger-b@synthetic.test', role: 'passenger'},
        {name: 'Synthetic Reviewer', email: 'browser-reviewer@synthetic.test', role: 'admin'},
        {name: 'Synthetic Unassigned Administrator', email: 'browser-admin@synthetic.test', role: 'admin'}
    ].map(account => ({...account, password: randomBytes(24).toString('hex')}));
    // Exclusive file creation prevents accidental password/account replacement.
    // Keep this artifact if a commit acknowledgement is lost; inspect locally.
    await writeFile(filename, JSON.stringify({accounts}, null, 2), {mode: 0o600, flag: 'wx'});
    privateTestAcl(filename, 'Protect');
    await connection.beginTransaction();
    try {
        for (const account of accounts) {
            const [row] = await connection.execute('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)',
                [account.name,account.email,await bcrypt.hash(account.password,10),account.role]);
            account.id = row.insertId;
            await connection.execute("INSERT INTO passenger_eligibility (user_id,declared_category) VALUES (?,'regular')",[account.id]);
        }
        const reviewer = accounts[2], grantor = accounts[3];
        await connection.execute('INSERT INTO eligibility_reviewers (user_id,granted_by,granted_at) VALUES (?,?,UTC_TIMESTAMP(3))',[reviewer.id,grantor.id]);
        await connection.execute('INSERT INTO activity_logs (user_id,action,description) VALUES (?,?,?)',
            [grantor.id,'ELIGIBILITY_REVIEWER_GRANTED','Operator-created synthetic browser reviewer designation.']);
        await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    // A generated colored rectangle: no person, identity details or medical data.
    await sharp({create:{width:640,height:400,channels:3,background:'#50356d'}}).png()
        .toFile(path.join(directory,'synthetic-evidence.png'));
    console.log('Created four synthetic accounts. Only browser-reviewer@synthetic.test is designated.');
    console.log('Passwords: open browser-accounts.json privately in the configuration directory. Do not share it.');
    console.log('Synthetic upload: synthetic-evidence.png in that same directory.');
}

export async function main(args = process.argv.slice(2)) {
    let connection;
    try {
        const filename = args.find(arg => arg.startsWith('--config='))?.slice(9);
        const setup = args.includes('--create-synthetic-accounts'), serve = args.includes('--serve');
        if (args.length !== 3 || !filename || setup === serve || !args.includes('--confirm=trike_v2_test')) throw new Error('Explicit test action required.');
        const config = await readTestConfig(filename), directory = path.dirname(filename);
        const publicKeyPath = path.join(
    directory,
    'mysql-server-public-key.pem'
);

connection = await guardedConnection(config, publicKeyPath);
        if (setup) { await createAccounts(connection,directory); return true; }
        await access(path.join(directory,'browser-accounts.json'));
        const root = path.join(directory,'browser-documents');
        await mkdir(root,{recursive:true,mode:0o700});
        privateTestAcl(root,'Protect');
        const env = browserEnvironment(config,root);

env.DB_SERVER_PUBLIC_KEY_PATH = publicKeyPath;
        // Remove inherited app/provider/TLS/private-key settings before importing
        // the application. No dotenv/env-file loader is used by this launcher.
        for (const key of Object.keys(process.env)) {
            if (/^(DB_|JWT_|ELIGIBILITY_|TRIKE_|RUN_)/.test(key) || ['HOST','PORT','TRUST_PROXY','CORS_ALLOWED_ORIGINS','DEMO_ACCOUNTS_REVIEWED','DEPLOYMENT_MODE','WEB_CONCURRENCY','NODE_APP_INSTANCE'].includes(key)) delete process.env[key];
        }
        Object.assign(process.env,env);
        await connection.end(); connection = null;
        console.log('Starting isolated browser environment at http://127.0.0.1:3004; Ctrl+C stops this instance.');
        await import('../src/server.js');
        return true;
    } catch {
        console.error('Isolated browser preparation stopped. Check ACLs, test migrations, occupied account/file names or port 3004 privately. No credentials printed. Do not rerun account creation blindly.');
        return false;
    } finally { if (connection) await connection.end().catch(()=>{}); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !await main()) process.exitCode = 1;
