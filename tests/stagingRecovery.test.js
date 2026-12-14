// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations } from '../src/db/migrationRunner.js';
import { stagingCompatibilityV1, stagingLedger } from '../src/db/stagingCompatibilityV1.js';
import { verifyInterruptedRecovery,recoveryDiagnostic,safeRecoveryReason,recordMigrationStatements } from '../scripts/stagingRecovery.js';
import { withStagingMaintenance,withStagingWorker } from '../src/db/stagingMigrations.js';
import { verificationOptions } from '../scripts/verifyEligibilityStaging.js';
const migrations=await loadMigrations(),compatible=stagingCompatibilityV1(migrations);
function simulation(){
    const state={ledger:false,table:false,rows:[],calls:0,history:{users:[{id:101}],fare_settings:[],route_history:[],fare_calculations:[],activity_logs:[]}};
    const migration={execute:async()=>{state.table=true;return[{}];}};
    const fixture={execute:async(sql,params)=>{
        if(sql.startsWith('SELECT COUNT'))return[[{total:params?.[0]===stagingLedger.name?Number(state.ledger):Number(state.table)}]];
        assert.ok(sql.includes('FROM '+stagingLedger.name+' ORDER BY version'));return[structuredClone(state.rows)];
    }};
    const migrate=async()=>{state.calls++;state.ledger=true;
        state.rows=compatible.slice(0,2).map((item,index)=>({version:item.version,name:item.name,checksum:item.checksum,status:index===0?'applied':'applying',completed_steps:index===0?item.tables.length:1}));
        if(!state.table)await migration.execute(compatible[1].tables.find(table=>table.name==='eligibility_applications').sql);
        state.rows[1].status='applied';state.rows[1].completed_steps=compatible[1].tables.length;
        for(const item of compatible.slice(2))state.rows.push({version:item.version,name:item.name,checksum:item.checksum,status:'applied',completed_steps:item.tables.length});
    };
    return{state,migration,fixture,migrations,migrate,snapshot:async()=>structuredClone(state.history)};
}
test('recovery fault and resume validate the representation ledger, checkpoint and original records',async()=>{
    const options=simulation(),original=options.migration.execute;
    await verifyInterruptedRecovery(options);assert.equal(options.state.calls,2);assert.equal(options.migration.execute,original);
});
test('a leftover v1 ledger is identified before migration can skip the CREATE fault',async()=>{
    const options=simulation();options.state.ledger=true;
    await assert.rejects(verifyInterruptedRecovery(options),error=>recoveryDiagnostic(error)===' [RECOVERY_LEDGER_NOT_RESET]');assert.equal(options.state.calls,0);
});
test('an unrelated pre-CREATE failure cannot stand in for the injected interruption',async()=>{
    const options=simulation();options.migrate=async()=>{throw new Error('private driver detail');};
    await assert.rejects(verifyInterruptedRecovery(options),error=>recoveryDiagnostic(error).startsWith(' [RECOVERY_EXPECTED_DDL_FAILURE] expected=INJECTED/SYNTHETIC_DDL_ACK observed=OTHER_ERROR/UNCLASSIFIED'));
});
test('legacy mutations during interruption are detected against the pre-interruption snapshot',async()=>{
    const options=simulation(),original=options.migration.execute;
    options.migration.execute=async(...args)=>{options.state.history.users[0].id=999;return original(...args);};
    await assert.rejects(verifyInterruptedRecovery(options),error=>recoveryDiagnostic(error)===' [RECOVERY_INTERRUPTED_USERS]');
});
test('sanitized diagnostic identifiers exclude arbitrary messages and assertion values',()=>{
    assert.equal(recoveryDiagnostic(new Error('private password detail')),'');
    assert.equal(recoveryDiagnostic(new Error('RECOVERY_PRIVATE_TOKEN')),'');
    assert.equal(recoveryDiagnostic(new Error('RECOVERY_PARTIAL_CHECKPOINT\nprivate assertion diff')),' [RECOVERY_PARTIAL_CHECKPOINT]');
});
test('partial v1 ledger checksum corruption produces its own sanitized assertion identifier',async()=>{
    const options=simulation(),execute=options.fixture.execute;
    options.fixture.execute=async(...args)=>{const result=await execute(...args);
        if(args[0].startsWith('SELECT version'))result[0][1].checksum='invalid synthetic checksum';return result;};
    await assert.rejects(verifyInterruptedRecovery(options),error=>recoveryDiagnostic(error)===' [RECOVERY_PARTIAL_LEDGER_HISTORY]');
});
test('observations distinguish database errors before CREATE and during its execution',async()=>{
    for(const duringCreate of[false,true]){
        const options=simulation(),failure=Object.assign(new Error('private SQL and credentials omitted'),{code:'ER_LOCK_DEADLOCK'});
        if(duringCreate)options.migration.execute=async()=>{throw failure;};else options.migrate=async()=>{throw failure;};
        await assert.rejects(verifyInterruptedRecovery(options),error=>{
            const diagnostic=recoveryDiagnostic(error);
            assert.ok(diagnostic.includes('observed=DATABASE_ERROR/ER_LOCK_DEADLOCK'));
            assert.ok(diagnostic.includes('matched='+Number(duringCreate)+' create_succeeded=0 injected=0'));
            assert.ok(!diagnostic.includes('private'));return true;
        });
    }
});
test('wrapped injection is identified and still rejected rather than weakening identity checks',async()=>{
    const options=simulation(),migrate=options.migrate;
    options.migrate=async()=>{try{await migrate();}catch(cause){throw new Error('private wrapper details',{cause});}};
    await assert.rejects(verifyInterruptedRecovery(options),error=>{
        const diagnostic=recoveryDiagnostic(error);
        return diagnostic.includes('observed=WRAPPED_INJECTION/UNCLASSIFIED cause=SYNTHETIC_DDL_ACK')&&diagnostic.includes('matched=1 create_succeeded=1 injected=1');
    });
});
test('resolved migration without matching CREATE is diagnosed as injection never executed',async()=>{
    const options=simulation();options.migrate=async()=>{};
    await assert.rejects(verifyInterruptedRecovery(options),error=>recoveryDiagnostic(error).includes('observed=RESOLVED_WITHOUT_ERROR/NO_ERROR matched=0 create_succeeded=0 injected=0'));
});
test('cleanup error masking a successfully injected fault retains the driver code and injection flags',async()=>{
    const options=simulation(),migrate=options.migrate;
    options.migrate=async()=>{try{await migrate();}finally{throw Object.assign(new Error('private cleanup detail'),{code:'ER_UNKNOWN_ERROR'});}};
    await assert.rejects(verifyInterruptedRecovery(options),error=>recoveryDiagnostic(error).includes('observed=DATABASE_ERROR/ER_UNKNOWN_ERROR matched=1 create_succeeded=1 injected=1'));
});
test('recovery-only mode requires the same instance, database and destructive-reset confirmations',()=>{
    const args=['--verify','--confirm=trike_v2_staging','--confirm-instance=trike-v2-staging','--reset-synthetic-tables','--recovery-only'];
    assert.deepEqual(verificationOptions(args),{apply:true,recoveryOnly:true,remainingOnly:false,concurrencyOnly:false,blobOnly:false});
    for(const flag of args.filter(arg=>arg!=='--recovery-only'))assert.throws(()=>verificationOptions(args.filter(arg=>arg!==flag)));
    assert.throws(()=>verificationOptions([...args,'--recovery-only']));
    assert.deepEqual(verificationOptions([]),{apply:false,recoveryOnly:false,remainingOnly:false,concurrencyOnly:false,blobOnly:false});
});
test('remaining-only mode is independently explicit and cannot combine verification modes',()=>{
    const args=['--verify','--confirm=trike_v2_staging','--confirm-instance=trike-v2-staging','--reset-synthetic-tables','--remaining-only'];
    assert.deepEqual(verificationOptions(args),{apply:true,recoveryOnly:false,remainingOnly:true,concurrencyOnly:false,blobOnly:false});
    assert.throws(()=>verificationOptions([...args,'--recovery-only']));
    assert.throws(()=>verificationOptions(args.filter(arg=>arg!=='--reset-synthetic-tables')));
});
test('plan recording restores the exact unbound method and receiver even on failure',async()=>{
    const connection={execute:async function(){assert.equal(this,connection);return[{}];}},original=()=>connection.execute;
    const saved=original();assert.deepEqual(await recordMigrationStatements(connection,()=>connection.execute('SELECT synthetic')),['SELECT synthetic']);
    assert.equal(connection.execute,saved);
    await assert.rejects(recordMigrationStatements(connection,async()=>{throw new Error('Synthetic failure');}));assert.equal(connection.execute,saved);
});
test('fresh staging workers inherit only an active coordinator maintenance scope',async()=>{
    const queries=[],owner={execute:async(sql)=>{queries.push(sql);return[[{acquired:1}]];}},worker={execute:async()=>{throw new Error('Worker must not reacquire coordinator lock');}};
    await assert.rejects(withStagingWorker(owner,worker,async()=>{}),/owner required/);
    await withStagingMaintenance(owner,()=>withStagingWorker(owner,worker,()=>withStagingMaintenance(worker,async()=>{})));
    assert.equal(queries.filter(sql=>sql.includes('GET_LOCK')).length,1);assert.equal(queries.filter(sql=>sql.includes('RELEASE_LOCK')).length,1);
    await assert.rejects(withStagingWorker(owner,worker,async()=>{}),/owner required/);
});
test('unclassified errors report only fixed source/schema reasons and safe numeric metadata',()=>{
    assert.ok(safeRecoveryReason(new Error('Schema drift in schema_migrations_tidb_v1; inspect privately before resuming.')).includes('SCHEMA_DRIFT_SCHEMA_MIGRATIONS_TIDB_V1'));
    const reason=safeRecoveryReason(Object.assign(new TypeError('private SQL password content'),{errno:1210,sqlState:'HY000'}));
    assert.equal(reason,'reason=TYPE_ERROR name=TypeError state=HY000 errno=1210');assert.ok(!reason.includes('password'));
    assert.ok(safeRecoveryReason(new Error('Schema drift in private_account_name; inspect privately before resuming.')).includes('UNCLASSIFIED_MESSAGE'));
});
