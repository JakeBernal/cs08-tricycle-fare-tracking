// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Recovery assertions shared with offline simulations; never connects on import.
import assert from 'node:assert/strict';
import { validateHistory } from '../src/db/migrationRunner.js';
import { stagingCompatibilityV1, stagingLedger } from '../src/db/stagingCompatibilityV1.js';
const historyTables=['users','fare_settings','route_history','fare_calculations','activity_logs'];
const identifiers=new Set(['RECOVERY_LEDGER_NOT_RESET','RECOVERY_EXPECTED_DDL_FAILURE','RECOVERY_DDL_FAULT_NOT_REACHED',
    'RECOVERY_DDL_NOT_COMMITTED','RECOVERY_PARTIAL_LEDGER_HISTORY','RECOVERY_PARTIAL_CHECKPOINT',
    'RECOVERY_RESUMED_LEDGER_HISTORY','RECOVERY_LEDGER_NOT_APPLIED',
    ...historyTables.flatMap(table=>['RECOVERY_INTERRUPTED_','RECOVERY_RESUMED_'].map(prefix=>prefix+table.toUpperCase()))]);
const observations=new WeakMap();
export async function recordMigrationStatements(connection,action){
    const original=connection.execute,queries=[];
    connection.execute=async function(sql,params){queries.push(sql);return original.call(connection,sql,params);};
    try{await action();return queries;}finally{connection.execute=original;}
}
function safeCode(error){return /^(ER_[A-Z0-9_]{1,80}|ERR_ASSERTION|ECONNRESET|ETIMEDOUT|ECONNREFUSED|SYNTHETIC_DDL_ACK)$/.test(error?.code||'')?error.code:'UNCLASSIFIED';}
export function safeRecoveryReason(error){
    const fixed=new Map([
        ['Migration history/checksum mismatch; do not edit the ledger.','LEDGER_HISTORY_MISMATCH'],
        ['Original staging ledger records a missing table.','SOURCE_LEDGER_MISSING_TABLE'],
        ['Unexpected staging tables; inspect privately.','UNKNOWN_TABLES'],
        ['Staging CHECK enforcement cannot be established.','CHECK_METADATA'],
        ['Unexpected staging FK update behavior.','FK_UPDATE_METADATA'],
        ['Staging ownership marker mismatch.','OWNERSHIP_MISMATCH'],
        ['Staging identity or integrity settings rejected.','TARGET_INTEGRITY'],
        ['Another staging maintenance operation is active.','MAINTENANCE_BUSY']]);
    const message=String(error?.message||'');
    const schema=/^Schema drift in ([a-z0-9_]+); inspect privately before resuming\.$/.exec(message);
    const tables=[...historyTables,'schema_migrations','schema_migrations_tidb_v1','eligibility_applications','eligibility_reviewers','passenger_eligibility','eligibility_documents','eligibility_events','eligibility_document_payloads','eligibility_storage_quota'];
    const reason=schema&&tables.includes(schema[1])?'SCHEMA_DRIFT_'+schema[1].toUpperCase():fixed.get(message)||
        (message==='Can\'t add new command when connection is in closed state'?'CONNECTION_CLOSED':error?.name==='TypeError'?'TYPE_ERROR':'UNCLASSIFIED_MESSAGE');
    return 'reason='+reason+' name='+(['Error','TypeError','RangeError','AssertionError'].includes(error?.name)?error.name:'OTHER')+
        (/^[0-9A-Z]{5}$/.test(error?.sqlState||'')?' state='+error.sqlState:'')+
        (Number.isInteger(error?.errno)&&error.errno>=1000&&error.errno<=9999?' errno='+error.errno:'');
}
function observation(error,rejected,fault,flags){
    const chain=[];let next=error;
    for(let i=0;next&&i<6&&!chain.includes(next);i++){chain.push(next);next=next.cause;}
    const database=chain.find(item=>safeCode(item).startsWith('ER_'));
    const category=!rejected?'RESOLVED_WITHOUT_ERROR':error===fault?'INJECTED':chain.includes(fault)?'WRAPPED_INJECTION':
        database?(database===error?'DATABASE_ERROR':'WRAPPED_DATABASE_ERROR'):'OTHER_ERROR';
    const cause=chain.includes(fault)?fault:database;
    return 'expected=INJECTED/SYNTHETIC_DDL_ACK observed='+category+'/'+(rejected?safeCode(error):'NO_ERROR')+
        (cause&&cause!==error?' cause='+safeCode(cause):'')+' matched='+Number(flags.matched)+' create_succeeded='+Number(flags.created)+' injected='+Number(flags.injected)+
        (rejected?' '+safeRecoveryReason(error):'');
}
export function recoveryDiagnostic(error){
    const first=String(error.message||'').split('\n')[0].replace(/^Got unwanted exception: /,'');
    return identifiers.has(first)?' ['+first+']'+(observations.has(error)?' '+observations.get(error):''):'';
}
export async function verifyInterruptedRecovery({migration,fixture,migrations,migrate,snapshot}){
    const [[existing]]=await fixture.execute('SELECT COUNT(*) AS total FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',[stagingLedger.name]);
    assert.equal(Number(existing.total),0,'RECOVERY_LEDGER_NOT_RESET');
    const before=await snapshot(),compatible=stagingCompatibilityV1(migrations);
    const original=migration.execute,fault=new Error('Synthetic lost DDL acknowledgement');fault.code='SYNTHETIC_DDL_ACK';
    const flags={matched:false,created:false,injected:false};let interrupted=false,observed,rejected=false;
    migration.execute=async function(sql,params){
        const matches=typeof sql==='string'&&sql.startsWith('CREATE TABLE IF NOT EXISTS `eligibility_applications`');
        if(matches)flags.matched=true;
        const result=await original.call(migration,sql,params);
        if(matches)flags.created=true;
        if(!interrupted&&matches){interrupted=true;flags.injected=true;throw fault;}return result;};
    try{await migrate();}catch(error){observed=error;rejected=true;}
    finally{migration.execute=original;}
    // Exact object identity remains required: unrelated/wrapped errors cannot pass.
    try{assert.ok(rejected&&observed===fault,'RECOVERY_EXPECTED_DDL_FAILURE');}
    catch(error){observations.set(error,observation(observed,rejected,fault,flags));throw error;}
    assert.equal(interrupted,true,'RECOVERY_DDL_FAULT_NOT_REACHED');
    const [[table]]=await fixture.execute("SELECT COUNT(*) AS total FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'eligibility_applications'");
    assert.equal(Number(table.total),1,'RECOVERY_DDL_NOT_COMMITTED');
    const readLedger=async()=>(await fixture.execute('SELECT version, name, checksum, status, completed_steps FROM '+stagingLedger.name+' ORDER BY version'))[0];
    const partial=await readLedger();
    assert.doesNotThrow(()=>validateHistory(compatible,partial),'RECOVERY_PARTIAL_LEDGER_HISTORY');
    const failed=partial.find(row=>row.version===2);
    const step=compatible[1].tables.findIndex(item=>item.name==='eligibility_applications');
    assert.ok(partial.length===2&&partial[0].status==='applied'&&failed?.status==='applying'&&failed.completed_steps===step,'RECOVERY_PARTIAL_CHECKPOINT');
    const afterInterruption=await snapshot();
    for(const name of historyTables)assert.deepEqual(afterInterruption[name],before[name],'RECOVERY_INTERRUPTED_'+name.toUpperCase());
    await migrate();const resumed=await readLedger();
    assert.doesNotThrow(()=>validateHistory(compatible,resumed),'RECOVERY_RESUMED_LEDGER_HISTORY');
    assert.ok(resumed.length===compatible.length&&resumed.every(row=>row.status==='applied'),'RECOVERY_LEDGER_NOT_APPLIED');
    const after=await snapshot();
    for(const name of historyTables)assert.deepEqual(after[name],before[name],'RECOVERY_RESUMED_'+name.toUpperCase());
    return before;
}
