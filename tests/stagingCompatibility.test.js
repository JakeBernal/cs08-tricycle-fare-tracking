// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Offline DDL/ledger recovery simulations only. No TiDB or private credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, validateHistory } from '../src/db/migrationRunner.js';
import { executeMigrationPlan } from '../src/db/migrationExecution.js';
import { ledger, createTableSQL } from '../src/db/migrationSchema.js';
import { STAGING, verifyPreviousStagingHistory } from '../src/db/stagingMigrations.js';
import { stagingCompatibilityV1, stagingLedger, STAGING_REPRESENTATION } from '../src/db/stagingCompatibilityV1.js';
const sources=await loadMigrations(),compatible=stagingCompatibilityV1(sources);
test('0005 preserves prior staging history, exact discrepancies and report ownership after fare deletion',()=>{
    assert.deepEqual(compatible.slice(0,4),stagingCompatibilityV1(sources.slice(0,4)));
    const [reports,evidence,payloads,quota,events]=compatible[4].tables;
    assert.deepEqual(compatible[4].tables.map(t=>t.name),['fare_reports','fare_report_evidence','fare_report_evidence_payloads','fare_report_storage_quota','fare_report_events']);
    for(const field of ['estimated_fare','actual_fare','difference_amount','discount_amount'])assert.equal(reports.columns[field].type,'DECIMAL(10,2)');
    assert.match(reports.sql,/difference_amount = actual_fare - estimated_fare/);
    assert.match(reports.sql,/REFERENCES `fare_calculations` \(`id`\) ON DELETE SET NULL/);
    assert.equal(reports.columns.source_fare_id.nullable,false);
    assert.ok(reports.unique.some(key=>key.join(',')==='user_id,source_fare_id'));
    assert.match(evidence.sql,/FOREIGN KEY \(`report_id`, `user_id`\) REFERENCES `fare_reports` \(`id`, `user_id`\)/);
    assert.match(payloads.sql,/INTERVAL 7 DAY/);assert.match(quota.sql,/payload_count <= 200/);
    assert.ok(events.foreignKeys.every(key=>key.onDelete==='RESTRICT'));
});
function metadata(table){return{database:STAGING.database,engine:'InnoDB',
    columns:Object.entries(table.columns).map(([name,column])=>({COLUMN_NAME:name,COLUMN_TYPE:column.type,IS_NULLABLE:column.nullable===false?'NO':'YES',
        COLUMN_DEFAULT:column.default??null,EXTRA:(column.autoIncrement?'auto_increment':'')+(column.onUpdate?' on update CURRENT_TIMESTAMP':''),GENERATION_EXPRESSION:column.generated||''})),
    indexes:[table.primary,...(table.unique||[]),...(table.indexes||[])].flatMap((columns,index)=>columns.map((name,order)=>({INDEX_NAME:index===0?'PRIMARY':'ix'+index,
        NON_UNIQUE:index>(table.unique?.length||0)?1:0,SEQ_IN_INDEX:order+1,COLUMN_NAME:name,SUB_PART:null}))),
    foreignKeys:(table.foreignKeys||[]).flatMap((key,index)=>key.columns.map((name,order)=>({CONSTRAINT_NAME:'fk'+index,ORDINAL_POSITION:order+1,COLUMN_NAME:name,
        REFERENCED_COLUMN_NAME:key.references[order],REFERENCED_TABLE_NAME:key.table,REFERENCED_TABLE_SCHEMA:STAGING.database,DELETE_RULE:key.onDelete}))),
    checks:(table.checks||[]).map(check=>({CHECK_CLAUSE:check,ENFORCED:'YES'}))};}
function partial(){
    const definitions=[stagingLedger,...compatible.flatMap(migration=>migration.tables)];
    const oldRows=sources.slice(0,2).map((migration,index)=>({version:migration.version,name:migration.name,checksum:migration.checksum,
        status:index===0?'applied':'applying',completed_steps:index===0?migration.tables.length:1}));
    const tables=new Map([ledger,...sources[0].tables,sources[1].tables[0]].map(table=>[table.name,metadata(table)]));
    return{tables,oldRows,rows:[],queries:[],failAfterCreate:false,
        async execute(sql,params=[]){this.queries.push(sql);
            if(sql.includes('GET_LOCK'))return[[{acquired:1}]];
            if(sql.includes('RELEASE_LOCK'))return[[{released:1}]];
            if(sql==='SELECT version, name, checksum, status, completed_steps FROM schema_migrations ORDER BY version')return[structuredClone(this.oldRows)];
            if(sql==='SELECT version, name, checksum, status, completed_steps FROM '+stagingLedger.name+' ORDER BY version')return[structuredClone(this.rows)];
            if(sql.startsWith('CREATE TABLE')){const table=definitions.find(item=>createTableSQL(item)===sql||item.sql===sql);assert.ok(table);this.tables.set(table.name,metadata(table));
                if(this.failAfterCreate&&table.name==='eligibility_applications'){this.failAfterCreate=false;throw new Error('Synthetic lost acknowledgement');}return[{}];}
            if(sql.startsWith('INSERT INTO '+stagingLedger.name+' ')){this.rows.push({version:params[0],name:params[1],checksum:params[2],status:'applying',completed_steps:0});return[{}];}
            if(sql.startsWith('UPDATE '+stagingLedger.name+' SET completed_steps')){this.rows.find(row=>row.version===params[1]).completed_steps=params[0];return[{}];}
            if(sql.startsWith('UPDATE '+stagingLedger.name+" SET status = 'applied'")){this.rows.find(row=>row.version===params[0]).status='applied';return[{}];}
            throw new Error('Unexpected simulated SQL');
        }};
}
const inspect=async(db,schema,name)=>structuredClone(db.tables.get(name)||null);
const execute=(db,apply)=>executeMigrationPlan(db,{database:STAGING.database},{apply,migrations:compatible,inspect,ledgerDefinition:stagingLedger});
test('versioned staging DDL omits only the three explicit restrictive actions',()=>{
    const before=JSON.stringify(sources);
    for(const [index,migration]of compatible.entries()){
        assert.equal(migration.sourceChecksum,sources[index].checksum);assert.equal(migration.representation,STAGING_REPRESENTATION);
        assert.notEqual(migration.checksum,migration.sourceChecksum);assert.ok(migration.name.endsWith('_tidb_v1'));
        for(const [i,table]of migration.tables.entries()){
            const source=sources[index].tables[i];
            if(table.name==='eligibility_applications'){
                assert.equal((source.sql.match(/ ON DELETE RESTRICT/g)||[]).length,3);
                assert.equal(table.sql,source.sql.replaceAll(' ON DELETE RESTRICT',''));
            }else assert.equal(table.sql,source.sql);
            assert.deepEqual(table.checks,source.checks);assert.deepEqual(table.foreignKeys,source.foreignKeys);
            assert.deepEqual(table.columns,source.columns);assert.deepEqual(table.unique,source.unique);
        }
    }
    assert.equal(JSON.stringify(sources),before);assert.deepEqual(stagingCompatibilityV1(sources),compatible);
});
test('representation refuses changed sources or cascading substitutions',()=>{
    const changed=structuredClone(sources);changed[1].checksum='0'.repeat(64);assert.throws(()=>stagingCompatibilityV1(changed),/sources/);
    const cascade=structuredClone(sources);cascade[1].tables.find(table=>table.name==='eligibility_applications').foreignKeys[0].onDelete='CASCADE';
    assert.throws(()=>stagingCompatibilityV1(cascade),/restrictive/);
});
test('old partial ledger remains read-only while a separate v1 ledger adopts verified DDL',async()=>{
    const db=partial(),before=structuredClone(db.oldRows);
    await verifyPreviousStagingHistory(db,sources,inspect);await execute(db,false);
    assert.equal(db.rows.length,0);assert.ok(db.queries.every(sql=>sql.startsWith('SELECT')));
    await execute(db,true);assert.ok(db.rows.every(row=>row.status==='applied'));
    assert.deepEqual(db.oldRows,before);validateHistory(compatible,db.rows);assert.throws(()=>validateHistory(sources,db.rows),/mismatch/);
    assert.ok(!db.queries.some(sql=>/^(INSERT INTO|UPDATE|DELETE FROM) schema_migrations\b/.test(sql)));
    const creates=db.queries.filter(sql=>sql.startsWith('CREATE TABLE')).length;
    await execute(db,true);assert.equal(db.queries.filter(sql=>sql.startsWith('CREATE TABLE')).length,creates);
});
test('interrupted compatibility CREATE resumes with both ledger checksum histories intact',async()=>{
    const db=partial(),before=structuredClone(db.oldRows);db.failAfterCreate=true;
    await assert.rejects(execute(db,true),/acknowledgement/);
    assert.ok(db.rows.some(row=>row.status==='applying'));await verifyPreviousStagingHistory(db,sources,inspect);
    await execute(db,true);validateHistory(compatible,db.rows);assert.ok(db.rows.every(row=>row.status==='applied'));assert.deepEqual(db.oldRows,before);
    assert.equal(db.queries.filter(sql=>sql.startsWith('CREATE TABLE IF NOT EXISTS `eligibility_applications`')).length,1);
});
test('old or new ledger corruption and missing recorded DDL fail closed',async()=>{
    const corrupted=partial();corrupted.oldRows[1].checksum='tampered';await assert.rejects(verifyPreviousStagingHistory(corrupted,sources,inspect),/mismatch/);
    const missing=partial();missing.tables.delete('users');await assert.rejects(verifyPreviousStagingHistory(missing,sources,inspect),/missing/);
    const current=partial();await execute(current,true);current.rows[1].checksum='tampered';const count=current.queries.length;
    await assert.rejects(execute(current,true),/mismatch/);assert.ok(!current.queries.slice(count).some(sql=>sql.startsWith('CREATE')));
});
