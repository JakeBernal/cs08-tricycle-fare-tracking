// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Operator-only TiDB staging path. No app pool, .env, private files or provisioning.
import { checkServerIdentity } from 'node:tls';
import { loadMigrations, validateHistory } from './migrationRunner.js';
import { executeMigrationPlan } from './migrationExecution.js';
import { inspectTable, ledger, verifyTable } from './migrationSchema.js';
import { stagingCompatibilityV1, stagingLedger } from './stagingCompatibilityV1.js';

export const STAGING = Object.freeze({host:'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',port:4000,
    database:'trike_v2_staging',instance:'trike-v2-staging',guard:'trike_staging_guard'});
const privileges = ['SELECT','INSERT','UPDATE','CREATE','ALTER','INDEX','REFERENCES'];
export const runtimeWritableTables = Object.freeze(['users','fare_settings','route_history','fare_calculations','activity_logs','passenger_eligibility','eligibility_applications','eligibility_documents','eligibility_events','eligibility_document_payloads','eligibility_storage_quota']);
export const reportRuntimeGrants = Object.freeze({
    fare_reports:'INSERT, UPDATE',
    fare_report_events:'INSERT',
    fare_report_evidence:'INSERT, UPDATE',
    fare_report_evidence_payloads:'INSERT, DELETE',
    fare_report_storage_quota:'INSERT, UPDATE'
});
const maintenance = new WeakSet();
export async function withStagingWorker(owner,worker,action){
    if(owner===worker||!maintenance.has(owner)||maintenance.has(worker))throw new Error('Active independent staging maintenance owner required.');
    maintenance.add(worker);
    try{return await action();}finally{maintenance.delete(worker);}
}
export async function withStagingMaintenance(connection, action) {
    if (maintenance.has(connection)) return action();
    const [[result]] = await connection.execute("SELECT GET_LOCK('trike-v2-staging-maintenance', 1) AS acquired");
    if (Number(result?.acquired) !== 1) throw new Error('Another staging maintenance operation is active.');
    maintenance.add(connection);
    try { return await action(); }
    finally { maintenance.delete(connection); await connection.execute("SELECT RELEASE_LOCK('trike-v2-staging-maintenance')"); }
}
export function stagingConfig(env, purpose = 'migration') {
    if (!['migration','verification'].includes(purpose) || env.NODE_ENV !== 'test' || env.NODE_TLS_REJECT_UNAUTHORIZED === '0' ||
        env.TRIKE_STAGING_ACK !== 'synthetic-only-zero-spend' || env.TRIKE_STAGING_HOST !== STAGING.host ||
        env.TRIKE_STAGING_PORT !== '4000' || env.TRIKE_STAGING_DATABASE !== STAGING.database || env.TRIKE_STAGING_INSTANCE !== STAGING.instance ||
        !/^[a-zA-Z0-9]{4,32}$/.test(env.TRIKE_STAGING_PREFIX || '') || !/^[a-f0-9]{64}$/.test(env.TRIKE_STAGING_MARKER || '')) throw new Error('Staging target configuration rejected.');
    const logicalUser = purpose === 'migration' ? 'v2_migrator' : 'v2_fixture';
    const user = env[purpose === 'migration' ? 'TRIKE_STAGING_USER' : 'TRIKE_STAGING_FIXTURE_USER'];
    const password = env[purpose === 'migration' ? 'TRIKE_STAGING_PASSWORD' : 'TRIKE_STAGING_FIXTURE_PASSWORD'];
    if (user !== env.TRIKE_STAGING_PREFIX + '.' + logicalUser || user.length > 32 || typeof password !== 'string' || password.length < 16) throw new Error('Dedicated staging credentials of at most 32 username characters required.');
    return {connection:{host:STAGING.host,port:4000,database:STAGING.database,user,password,
        ssl:{rejectUnauthorized:true,verifyIdentity:true,minVersion:'TLSv1.2',...(env.TRIKE_STAGING_CA ? {ca:env.TRIKE_STAGING_CA.replaceAll('\\n','\n')} : {})},
        multipleStatements:false,dateStrings:true,timezone:'Z',connectTimeout:10000},
    purpose,logicalUser,prefix:env.TRIKE_STAGING_PREFIX,marker:env.TRIKE_STAGING_MARKER};
}
export function stagingOptions(args, verification = false) {
    if (!args.length || args.length === 1 && args[0] === '--plan') return {apply:false};
    const expected = [verification ? '--verify' : '--apply','--confirm='+STAGING.database,'--confirm-instance='+STAGING.instance,
        ...(verification ? ['--reset-synthetic-tables'] : [])];
    if (args.length !== expected.length || expected.some(arg=>!args.includes(arg))) throw new Error('Explicit staging action, database and instance confirmations required.');
    return {apply:true};
}
export function assertStagingTls(connection, policy) {
    const config = policy.connection, stream = connection.connection?.stream;
    if (config.host !== STAGING.host || config.port !== 4000 || config.database !== STAGING.database ||
        config.ssl?.rejectUnauthorized !== true || config.ssl?.verifyIdentity !== true || config.multipleStatements !== false ||
        !stream?.encrypted || stream.authorized !== true || typeof stream.getPeerCertificate !== 'function' ||
        checkServerIdentity(STAGING.host,stream.getPeerCertificate())) throw new Error('Verified staging TLS required.');
}
export async function openStagingConnection(policy) {
    const {default:mysql} = await import('mysql2/promise');
    const connection = await mysql.createConnection(policy.connection);
    try { assertStagingTls(connection,policy); return connection; }
    catch(error) { await connection.end(); throw error; }
}
export function verifyStagingGrants(rows, purpose) {
    if(purpose==='runtime'){
        const found=new Set();
        for(const row of rows){
            const grant=/^GRANT (.+) ON (.+) TO /i.exec(Object.values(row)[0]);
            if(!grant||/WITH GRANT OPTION/i.test(Object.values(row)[0]))throw new Error('Restricted staging runtime grants required.');
            const scope=grant[2].replaceAll('`','');
            if(grant[1]==='USAGE'&&scope==='*.*')continue;
            if(grant[1]==='SELECT'&&scope==='trike\\_v2\\_staging.*'){found.add('SELECT');continue;}
            const table=scope.startsWith('trike_v2_staging.')?scope.slice('trike_v2_staging.'.length):'';
            if(table==='passenger_account_activation'){
                if(grant[1]!=='INSERT')throw new Error('Activation registration INSERT only required.');
                found.add(table+':INSERT');continue;
            }
            const reportRights=Object.hasOwn(reportRuntimeGrants,table)?reportRuntimeGrants[table].split(', '):null;
            if(!reportRights&&!runtimeWritableTables.includes(table))throw new Error('Restricted staging runtime table grants required.');
            for(const privilege of grant[1].split(',').map(value=>value.trim())){
                if(!(reportRights||['INSERT','UPDATE','DELETE']).includes(privilege))throw new Error('Restricted staging runtime writes required.');
                found.add(table+':'+privilege);
            }
        }
        for(const [table,rights] of Object.entries(reportRuntimeGrants)){
            if(rights.split(', ').some(right=>!found.has(table+':'+right)))throw new Error('Required staging report grants missing.');
        }
        if(!found.has('SELECT')||!found.has('passenger_account_activation:INSERT')||runtimeWritableTables.some(table=>['INSERT','UPDATE',...(table==='eligibility_storage_quota'?[]:['DELETE'])].some(privilege=>!found.has(table+':'+privilege))))throw new Error('Required staging runtime grants missing.');
        return;
    }
    const allowed = purpose === 'verification' ? [...privileges,'DELETE','DROP'] : privileges;
    const found = new Set();
    if (!rows.length) throw new Error('Missing staging grants.');
    for (const row of rows) {
        const text = Object.values(row)[0];
        const match = /^GRANT (.+) ON (.+) TO /i.exec(text);
        if (!match || /WITH GRANT OPTION/i.test(text)) throw new Error('Restricted staging grants required.');
        if (match[1] === 'USAGE' && match[2] === '*.*') continue;
        // TiDB follows MySQL database-pattern matching: escape every underscore.
        if (match[2].replaceAll('`','') !== 'trike\\_v2\\_staging.*') throw new Error('Exact staging schema grants required.');
        for (const privilege of match[1].split(',').map(value=>value.trim())) {
            if (!allowed.includes(privilege)) throw new Error('Restricted staging grants required.');
            found.add(privilege);
        }
    }
    if (!allowed.every(value=>found.has(value))) throw new Error('Required staging grants missing.');
}
export async function verifyStagingTarget(connection, policy) {
    assertStagingTls(connection,policy);
    const [[identity]] = await connection.execute('SELECT DATABASE() AS db, VERSION() AS version, CURRENT_USER() AS account, @@foreign_key_checks AS fk, @@sql_mode AS sql_mode, @@tidb_txn_mode AS txn_mode, @@max_allowed_packet AS packet, @@autocommit AS autocommit');
    const version = /TiDB-v(\d+)\.(\d+)\.(\d+)-serverless/i.exec(identity?.version || '');
    const actualUser = identity?.account?.split('@')[0];
    if (identity?.db !== STAGING.database || ![policy.logicalUser,policy.connection.user].includes(actualUser) || !version ||
        !(Number(version[1]) > 8 || Number(version[1]) === 8 && Number(version[2]) >= 5) ||
        !['1','ON'].includes(String(identity.fk).toUpperCase()) || !/STRICT_(TRANS|ALL)_TABLES/.test(identity.sql_mode || '') ||
        identity.txn_mode?.toLowerCase() !== 'pessimistic' || Number(identity.packet) < 1048576 || Number(identity.autocommit)!==1) throw new Error('Staging identity or integrity settings rejected.');
    const [[settings]] = await connection.execute('SELECT @@GLOBAL.tidb_enable_check_constraint AS checks');
    if (!['1','ON'].includes(String(settings?.checks).toUpperCase())) throw new Error('Staging CHECK enforcement required.');
    verifyStagingGrants((await connection.execute('SHOW GRANTS'))[0],policy.purpose);
    const [guards] = await connection.execute('SELECT id, instance_name, user_prefix, marker FROM trike_staging_guard');
    if (guards.length !== 1 || guards[0].id !== 1 || guards[0].instance_name !== STAGING.instance || guards[0].user_prefix !== policy.prefix || guards[0].marker !== policy.marker) throw new Error('Staging ownership marker mismatch.');
    return identity;
}
// TiDB 8.5 TABLE_CONSTRAINTS lacks MySQL's ENFORCED column. Preserve the shared
// verifier by supplying TiDB metadata plus conservative SHOW CREATE enforcement.
export async function inspectStagingTable(connection,database,name) {
    if (database !== STAGING.database || !/^[a-z][a-z0-9_]{0,63}$/.test(name)) throw new Error('Unexpected staging metadata target.');
    const adapter = {execute:async(sql,params)=>{
        if(sql.startsWith('SELECT k.CONSTRAINT_NAME')){
            const [rows]=await connection.execute(sql.replace('r.DELETE_RULE','r.DELETE_RULE, r.UPDATE_RULE'),params);
            if(rows.some(row=>!['RESTRICT','NO ACTION'].includes(row.UPDATE_RULE)))throw new Error('Unexpected staging FK update behavior.');
            return[rows.map(row=>({...row,DELETE_RULE:row.DELETE_RULE==='NO ACTION'?'RESTRICT':row.DELETE_RULE}))];
        }
        if (!sql.startsWith('SELECT c.CHECK_CLAUSE, t.ENFORCED')) return connection.execute(sql,params);
        const [checks] = await connection.execute('SELECT CHECK_CLAUSE FROM information_schema.TIDB_CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND TABLE_NAME = ?',[database,name]);
        const [[definition]] = await connection.execute('SHOW CREATE TABLE `'+database+'`.`'+name+'`');
        const ddl = definition?.['Create Table'];
        if (typeof ddl !== 'string' || /\bNOT\s+ENFORCED\b/i.test(ddl) || (ddl.match(/\bCHECK\s*\(/gi)||[]).length !== checks.length) throw new Error('Staging CHECK enforcement cannot be established.');
        return [checks.map(check=>({...check,ENFORCED:'YES'}))];
    }};
    return inspectTable(adapter,database,name);
}
export async function verifyPreviousStagingHistory(connection,sources,inspect=inspectStagingTable){
    const metadata=await inspect(connection,STAGING.database,ledger.name);
    if(!metadata)return;
    verifyTable(ledger,metadata);
    const [rows]=await connection.execute('SELECT version, name, checksum, status, completed_steps FROM schema_migrations ORDER BY version');
    validateHistory(sources,rows);
    // Read-only validation of the original ledger: never rewrite its checksums.
    for(const row of rows)for(const [index,table]of sources[row.version-1].tables.entries()){
        const found=await inspect(connection,STAGING.database,table.name);
        if(found)verifyTable(table,found);
        else if(row.status==='applied'||index<row.completed_steps)throw new Error('Original staging ledger records a missing table.');
    }
}
export async function runStagingMigrations(connection,policy,options = {}) {
    if (policy.purpose !== 'migration') throw new Error('Migration account required.');
    await verifyStagingTarget(connection,policy);
    const sources = options.migrations || await loadMigrations();
    const migrations = stagingCompatibilityV1(sources);
    const execute = async()=>{
        const [tables] = await connection.execute('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',[STAGING.database]);
        const allowed = new Set([STAGING.guard,'schema_migrations',stagingLedger.name,...migrations.flatMap(item=>item.tables.map(table=>table.name))]);
        if (tables.some(table=>!allowed.has(table.name))) throw new Error('Unexpected staging tables; inspect privately.');
        await verifyPreviousStagingHistory(connection,sources);
        return executeMigrationPlan(connection,{database:STAGING.database},{...options,migrations,inspect:inspectStagingTable,ledgerDefinition:stagingLedger});
    };
    return options.apply ? withStagingMaintenance(connection,execute) : execute();
}
export function foreignKeyFailure(error) {
    return ['ER_NO_REFERENCED_ROW','ER_NO_REFERENCED_ROW_2'].includes(error.code) && error.sqlState === '23000';
}
