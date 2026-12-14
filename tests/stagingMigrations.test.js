// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Offline policies, TLS socket simulations and metadata; no real connections.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGING, stagingConfig, stagingOptions, assertStagingTls, verifyStagingGrants, verifyStagingTarget,
    inspectStagingTable, runStagingMigrations, foreignKeyFailure, withStagingMaintenance } from '../src/db/stagingMigrations.js';
import { migrationConfig, loadMigrations } from '../src/db/migrationRunner.js';
import { normalizeExpression, verifyTable } from '../src/db/migrationSchema.js';
import { resetSyntheticTables, verifyCompatibility } from '../scripts/verifyEligibilityStaging.js';

const env={NODE_ENV:'test',TRIKE_STAGING_ACK:'synthetic-only-zero-spend',TRIKE_STAGING_HOST:STAGING.host,TRIKE_STAGING_PORT:'4000',
    TRIKE_STAGING_DATABASE:STAGING.database,TRIKE_STAGING_INSTANCE:STAGING.instance,TRIKE_STAGING_PREFIX:'syntheticprefix',
    TRIKE_STAGING_USER:'syntheticprefix.v2_migrator',TRIKE_STAGING_PASSWORD:'synthetic-migrator-only-password',
    TRIKE_STAGING_FIXTURE_USER:'syntheticprefix.v2_fixture',TRIKE_STAGING_FIXTURE_PASSWORD:'synthetic-fixture-only-password',TRIKE_STAGING_MARKER:'a'.repeat(64)};
const policy=stagingConfig(env),migrations=await loadMigrations();
test('committed migration manifests and compiled DDL retain checkpoint checksums',()=>{
    assert.deepEqual(migrations.slice(0,2).map(item=>item.checksum),[
        'cd51496f7d9d0d19e817e6885bfad1f839a6295fec8f5a9b02e44f1a025ec54f',
        'b5fb745ad7b6fe3bfdc4498a0ccb8a14ce1764dff79000d3531605bc224b3d00'
    ]);
});
const grant=(purpose='migration',target='trike\\_v2\\_staging.*')=>({grant:'GRANT SELECT, INSERT, UPDATE, CREATE, ALTER, INDEX, REFERENCES'+
    (purpose==='verification'?', DELETE, DROP':'')+' ON '+target+' TO \'synthetic\'@\'%\''});
function connection(){return{
    connection:{stream:{encrypted:true,authorized:true,getPeerCertificate:()=>({subjectaltname:'DNS:'+STAGING.host})}},
    identity:{db:STAGING.database,version:'8.0.11-TiDB-v8.5.3-serverless',account:'v2_migrator@%',fk:1,sql_mode:'STRICT_TRANS_TABLES',txn_mode:'pessimistic',packet:67108864,autocommit:1},
    checks:1,grants:[grant()],guards:[{id:1,instance_name:STAGING.instance,user_prefix:env.TRIKE_STAGING_PREFIX,marker:env.TRIKE_STAGING_MARKER}],tables:[],queries:[],lock:1,
    async execute(sql){this.queries.push(sql);
        if(sql.startsWith('SELECT DATABASE()'))return[[this.identity]];
        if(sql.includes('@@GLOBAL.tidb_enable_check_constraint'))return[[{checks:this.checks}]];
        if(sql==='SHOW GRANTS')return[this.grants];
        if(sql.startsWith('SELECT id, instance_name'))return[this.guards];
        if(sql.startsWith('SELECT TABLE_NAME AS name'))return[this.tables];
        if(sql.includes('GET_LOCK'))return[[{acquired:this.lock}]];
        if(sql.includes('RELEASE_LOCK'))return[[{released:1}]];
        throw new Error('Unexpected offline query: '+sql);
    }
};}

test('staging config fixes TLS, Singapore endpoint, exact database and prefixed accounts',()=>{
    assert.equal(policy.connection.ssl.rejectUnauthorized,true);assert.equal(policy.connection.ssl.verifyIdentity,true);
    assert.equal(policy.connection.multipleStatements,false);assert.equal(policy.connection.timezone,'Z');
    assert.equal(stagingConfig(env,'verification').logicalUser,'v2_fixture');
    for(const change of[{NODE_ENV:'production'},{NODE_ENV:'development'},{NODE_TLS_REJECT_UNAUTHORIZED:'0'},{TRIKE_STAGING_ACK:''},
        {TRIKE_STAGING_HOST:'127.0.0.1'},{TRIKE_STAGING_HOST:'unapproved.tidbcloud.com'},{TRIKE_STAGING_PORT:'3306'},
        {TRIKE_STAGING_DATABASE:'cs08_fare_tracking_cloud'},{TRIKE_STAGING_INSTANCE:'production'},{TRIKE_STAGING_MARKER:'bad'},
        {TRIKE_STAGING_USER:'syntheticprefix.root'},{TRIKE_STAGING_PREFIX:'otherprefix'},{TRIKE_STAGING_PASSWORD:''}])assert.throws(()=>stagingConfig({...env,...change}));
    assert.throws(()=>stagingConfig(env,'other'));
});
test('cloud credentials cannot relax the existing local migration safeguards',()=>{
    assert.throws(()=>migrationConfig({...env,TRIKE_MIGRATION_PURPOSE:'disposable',TRIKE_MIGRATION_HOST:STAGING.host,
        TRIKE_MIGRATION_PORT:'4000',TRIKE_MIGRATION_DATABASE:STAGING.database,TRIKE_MIGRATION_USER:'trike_migrator_test',TRIKE_MIGRATION_PASSWORD:'synthetic'}));
});
test('full prefixed staging usernames enforce the 32-character TiDB limit',()=>{
    for(const purpose of ['migration','verification']){
        const logicalUser=purpose==='migration'?'v2_migrator':'v2_fixture';
        const key=purpose==='migration'?'TRIKE_STAGING_USER':'TRIKE_STAGING_FIXTURE_USER';
        const prefix='a'.repeat(32-logicalUser.length-1);
        assert.equal(stagingConfig({...env,TRIKE_STAGING_PREFIX:prefix,[key]:prefix+'.'+logicalUser},purpose).connection.user.length,32);
        const longer=prefix+'a';
        assert.throws(()=>stagingConfig({...env,TRIKE_STAGING_PREFIX:longer,[key]:longer+'.'+logicalUser},purpose),/32/);
        assert.throws(()=>stagingConfig({...env,[key]:logicalUser},purpose),/Dedicated/);
    }
});
test('plan defaults read-only; every write action needs exact independent confirmations',()=>{
    assert.deepEqual(stagingOptions([]),{apply:false});assert.deepEqual(stagingOptions(['--plan']),{apply:false});
    const apply=['--apply','--confirm='+STAGING.database,'--confirm-instance='+STAGING.instance];
    assert.deepEqual(stagingOptions(apply),{apply:true});
    for(const args of[apply.slice(0,2),['--apply'],[...apply,'--force'],['--apply','--confirm=production',apply[2]],['--plan','--apply']])assert.throws(()=>stagingOptions(args));
    const verify=['--verify',apply[1],apply[2],'--reset-synthetic-tables'];
    assert.deepEqual(stagingOptions(verify,true),{apply:true});assert.throws(()=>stagingOptions(verify.slice(0,3),true));
});
test('TLS socket verification rejects plaintext, unauthorized peers and hostname mismatch',()=>{
    assertStagingTls(connection(),policy);
    for(const patch of[{encrypted:false},{authorized:false},{getPeerCertificate:()=>({subjectaltname:'DNS:wrong.example'})}]){
        const db=connection();Object.assign(db.connection.stream,patch);assert.throws(()=>assertStagingTls(db,policy),/TLS/);
    }
    assert.throws(()=>assertStagingTls(connection(),{...policy,connection:{...policy.connection,ssl:{rejectUnauthorized:false}}}),/TLS/);
});
test('restricted grants reject wildcard underscores, global grants, roles and excess rights',()=>{
    verifyStagingGrants([grant()], 'migration');verifyStagingGrants([grant('verification')],'verification');
    for(const rows of[[],[grant('verification')],[grant('migration','trike_v2_staging.*')],[grant('migration','*.*')],
        [{grant:"GRANT ALL PRIVILEGES ON trike\\_v2\\_staging.* TO 'x'@'%'"}],
        [{grant:grant().grant+' WITH GRANT OPTION'}],[{grant:"GRANT 'administrator' TO 'x'@'%'"}]])assert.throws(()=>verifyStagingGrants(rows,'migration'));
    assert.throws(()=>verifyStagingGrants([grant()],'verification'),/missing/);
});
test('staging identity, live checks and ownership marker are required before mutations',async()=>{
    await verifyStagingTarget(connection(),policy);
    for(const change of[{db:'production'},{account:'root@%'},{version:'8.0.42'},{version:'8.0.11-TiDB-v8.4.9-serverless'},
        {fk:0},{sql_mode:''},{txn_mode:'optimistic'},{packet:100},{autocommit:0}]){
        const db=connection();Object.assign(db.identity,change);await assert.rejects(verifyStagingTarget(db,policy));
        assert.ok(db.queries.every(sql=>/^(SELECT|SHOW)/.test(sql)));
    }
    for(const change of[{checks:0},{guards:[]},{guards:[{...connection().guards[0],marker:'b'.repeat(64)}]},
        {guards:[{...connection().guards[0],user_prefix:'productionprefix'}]}]){
        const db=Object.assign(connection(),change);await assert.rejects(verifyStagingTarget(db,policy));
    }
    const db=connection();db.identity.account=policy.connection.user+'@%';await verifyStagingTarget(db,policy);
});
test('unknown tables prevent staging apply before ledger or DDL writes',async()=>{
    const db=connection();db.tables=[{name:'unrecognized_data'}];
    await assert.rejects(runStagingMigrations(db,policy,{apply:true,migrations}),/Unexpected staging tables/);
    assert.ok(db.queries.every(sql=>/^(SELECT|SHOW)/.test(sql)));
});
test('maintenance locks exclude competitors and release after failed execution',async()=>{
    const db=connection();db.lock=0;let called=false;
    await assert.rejects(withStagingMaintenance(db,async()=>{called=true;}),/active/);assert.equal(called,false);
    db.lock=1;await assert.rejects(withStagingMaintenance(db,async()=>{throw new Error('Synthetic failure');}));
    assert.equal(db.queries.filter(sql=>sql.includes('RELEASE_LOCK')).length,1);
    const first=db.queries.length;await withStagingMaintenance(db,()=>withStagingMaintenance(db,async()=>{}));
    assert.equal(db.queries.slice(first).filter(sql=>sql.includes('GET_LOCK')).length,1);
});
test('fixture reset rejects wrong marker and unknown tables without any DROP',async()=>{
    const fixture=stagingConfig(env,'verification'),db=connection();db.identity.account='v2_fixture@%';db.grants=[grant('verification')];
    db.guards=[];await assert.rejects(resetSyntheticTables(db,fixture));
    db.guards=connection().guards;db.tables=[{name:'unrecognized_data'}];await assert.rejects(resetSyntheticTables(db,fixture),/Unknown/);
    assert.ok(!db.queries.some(sql=>sql.startsWith('DROP')));
    await assert.rejects(verifyCompatibility(policy,fixture,{apply:false}),/authorization/);
});
test('previous MySQL FK error variants require an integrity SQLSTATE',()=>{
    for(const code of['ER_NO_REFERENCED_ROW','ER_NO_REFERENCED_ROW_2']){
        assert.equal(foreignKeyFailure({code,sqlState:'23000'}),true);
        assert.equal(foreignKeyFailure({code,sqlState:'HY000'}),false);
    }
    assert.equal(foreignKeyFailure({code:'ER_ACCESS_DENIED_ERROR',sqlState:'23000'}),false);
});
test('previous generated-expression fixes normalize MySQL escaping and TiDB case syntax',()=>{
    const expected="CASE WHEN status = 'approved' THEN user_id ELSE NULL END";
    assert.equal(normalizeExpression("case when (`status` = _utf8mb4'approved') then `user_id` else NULL end"),normalizeExpression(expected));
    assert.equal(normalizeExpression("CASE WHEN status = _utf8mb4\\'approved\\' THEN user_id ELSE NULL END"),normalizeExpression(expected));
    assert.equal(normalizeExpression('reviewed_by != user_id'),normalizeExpression('reviewed_by <> user_id'));
});
test('TiDB metadata inspection avoids unsupported ENFORCED column and rejects NOT ENFORCED',async()=>{
    const table=migrations[1].tables.find(item=>item.name==='passenger_eligibility');
    const queries=[];let notEnforced=false,updateRule='NO ACTION',deleteRule='NO ACTION';
    const db={execute:async(sql)=>{queries.push(sql);
        if(sql.startsWith('SELECT ENGINE'))return[[{ENGINE:'InnoDB'}]];
        if(sql.startsWith('SELECT COLUMN_NAME'))return[Object.entries(table.columns).map(([name,column])=>({COLUMN_NAME:name,COLUMN_TYPE:column.type,
            IS_NULLABLE:column.nullable===false?'NO':'YES',COLUMN_DEFAULT:column.default??null,EXTRA:'',GENERATION_EXPRESSION:''}))];
        if(sql.startsWith('SELECT INDEX_NAME'))return[[{INDEX_NAME:'PRIMARY',NON_UNIQUE:0,SEQ_IN_INDEX:1,COLUMN_NAME:'user_id',SUB_PART:null}]];
        if(sql.startsWith('SELECT k.CONSTRAINT_NAME'))return[table.foreignKeys.flatMap((key,index)=>key.columns.map((column,order)=>({CONSTRAINT_NAME:'fk'+index,
            ORDINAL_POSITION:order+1,COLUMN_NAME:column,REFERENCED_COLUMN_NAME:key.references[order],REFERENCED_TABLE_NAME:key.table,REFERENCED_TABLE_SCHEMA:STAGING.database,DELETE_RULE:deleteRule,UPDATE_RULE:updateRule})))];
        if(sql.includes('TIDB_CHECK_CONSTRAINTS'))return[[{CHECK_CLAUSE:'(`revision` > 0)'}]];
        if(sql.startsWith('SHOW CREATE TABLE'))return[[{'Create Table':'CREATE TABLE passenger_eligibility (CHECK (revision > 0)'+(notEnforced?' NOT ENFORCED':'')+')'}]];
        throw new Error('Unsupported query');
    }};
    const result=await inspectStagingTable(db,STAGING.database,table.name);verifyTable(table,result);
    assert.ok(!queries.some(sql=>sql.includes('t.ENFORCED')));
    updateRule='CASCADE';await assert.rejects(inspectStagingTable(db,STAGING.database,table.name),/update behavior/);updateRule='NO ACTION';
    deleteRule='CASCADE';const cascade=await inspectStagingTable(db,STAGING.database,table.name);assert.throws(()=>verifyTable(table,cascade),/drift/);deleteRule='NO ACTION';
    notEnforced=true;await assert.rejects(inspectStagingTable(db,STAGING.database,table.name),/enforcement/);
    await assert.rejects(inspectStagingTable(db,'production',table.name));
});
