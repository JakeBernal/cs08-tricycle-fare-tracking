// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Explicit operator-run TiDB integration harness; never discovered by npm test.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import { loadMigrations } from '../src/db/migrationRunner.js';
import { stagingLedger } from '../src/db/stagingCompatibilityV1.js';
import { createEligibilityService } from '../src/services/eligibilityService.js';
import { createDatabasePrivateStore } from '../src/services/databaseDocumentStorage.js';
import { normalizeImage } from '../src/services/documentStorage.js';
import { provisionReviewer } from '../src/db/provisionEligibilityReviewer.js';
import { verifiedServiceDatabase, verifyConcurrentDecisions, concurrencyDiagnostic } from './stagingConcurrency.js';
import { verifyInterruptedRecovery, recoveryDiagnostic, safeRecoveryReason, recordMigrationStatements } from './stagingRecovery.js';
import { STAGING, stagingConfig, stagingOptions, openStagingConnection, verifyStagingTarget,
    runStagingMigrations, withStagingMaintenance, withStagingWorker, foreignKeyFailure } from '../src/db/stagingMigrations.js';

const resetOrder = ['passenger_account_activation','eligibility_document_payloads','eligibility_storage_quota','eligibility_events','eligibility_documents','passenger_eligibility','eligibility_applications','eligibility_reviewers',
    'fare_calculations','route_history','fare_settings','activity_logs','users',stagingLedger.name,'schema_migrations'];
const legacyTables = ['users','fare_settings','route_history','fare_calculations','activity_logs'];
export async function resetSyntheticTables(fixture,policy) {
    if (policy.purpose !== 'verification') throw new Error('Fixture account required.');
    await verifyStagingTarget(fixture,policy);
    const [tables]=await fixture.execute('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',[STAGING.database]);
    if(tables.some(table=>![...resetOrder,STAGING.guard].includes(table.name)))throw new Error('Unknown tables; reset refused.');
    // Fixed names only; never disable foreign keys, drop a DB/account or the guard.
    for(const name of resetOrder)await fixture.execute('DROP TABLE IF EXISTS `'+name+'`');
}
async function snapshot(connection) {
    const result={};
    for(const table of legacyTables)result[table]=(await connection.execute('SELECT * FROM `'+table+'` ORDER BY id'))[0];
    return result;
}
async function legacyFixtures(connection) {
    const source=await readFile(new URL('../src/db/schema.sql',import.meta.url),'utf8');
    for(const sql of source.replace(/^--.*$/gm,'').split(';').map(value=>value.trim()).filter(Boolean)) {
        if(!/^CREATE TABLE IF NOT EXISTS [a-z_]+\s*\(/.test(sql))throw new Error('Unexpected legacy schema statement.');
        await connection.execute(sql);
    }
    const hash=await bcrypt.hash(randomBytes(24).toString('hex'),10);
    for(const [id,role]of[[101,'passenger'],[102,'passenger'],[103,'admin'],[104,'admin']])await connection.execute(
        'INSERT INTO users (id,name,email,password_hash,role) VALUES (?,?,?,?,?)',[id,'Synthetic staging '+id,'staging'+id+'@synthetic.test',hash,role]);
    await connection.execute(`INSERT INTO fare_settings (id,base_fare,included_km,rate_per_km,minimum_fare,student_discount,senior_discount,pwd_discount,is_active,updated_by)
        VALUES (701,15,1,5,15,20,20,20,FALSE,103),(702,15,1,6,15,20,20,20,TRUE,103)`);
    await connection.execute("INSERT INTO route_history (id,user_id,origin_name,destination_name,origin_lat,origin_lon,destination_lat,destination_lon,distance_km) VALUES (501,101,'Synthetic origin','Synthetic destination',15.8,120.2,15.9,120.3,3)");
    await connection.execute("INSERT INTO fare_calculations (id,user_id,route_id,fare_setting_id,discount_type,base_fare,additional_charge,subtotal,discount_amount,total_fare) VALUES (801,101,501,701,'student',15,10,25,5,20)");
    await connection.execute("INSERT INTO activity_logs (user_id,action,description) VALUES (101,'STAGING_SYNTHETIC_FIXTURE','Isolated preservation fixture; DEMO rates.')");
}
export function serviceVerificationPolicy(migrationPolicy,fixturePolicy,{blobOnly=false}={}) {
    if(migrationPolicy?.purpose!=='migration'||fixturePolicy?.purpose!=='verification')throw new Error('Dedicated verification policies required.');
    // BLOB removal/retention belongs to the approved disposable fixture account.
    // Never broaden migration grants to accommodate verification-only writes.
    return blobOnly?fixturePolicy:migrationPolicy;
}
export async function verifyCompatibility(migrationPolicy,fixturePolicy,options) {
    // Library callers also require the same explicit reset authorization as CLI.
    if(options?.apply!==true || options.resetSynthetic!==true || [options.recoveryOnly,options.remainingOnly,options.concurrencyOnly,options.blobOnly].filter(Boolean).length>1)throw new Error('Explicit synthetic reset authorization and one verification mode required.');
    let migration,fixture,second,pool,owner,stage='TLS and target verification';
    const passed=[],mark=name=>{passed.push(name);console.log('PASS: '+name);};
    try {
        migration=await openStagingConnection(migrationPolicy);fixture=await openStagingConnection(fixturePolicy);
        const identity=await verifyStagingTarget(migration,migrationPolicy);await verifyStagingTarget(fixture,fixturePolicy);
        mark('verified TLS, TiDB identity, restricted accounts and staging ownership marker');
        const migrations=await loadMigrations();
        owner=migration;
        return await withStagingMaintenance(owner,async()=>{
            const recover=async()=>{
                // Keep the coordinator lock while replacing prepared-statement
                // sessions used by preceding DROP/CREATE scenarios.
                stage='recovery session isolation';await fixture.end();fixture=null;
                fixture=await openStagingConnection(fixturePolicy);await verifyStagingTarget(fixture,fixturePolicy);
                migration=await openStagingConnection(migrationPolicy);await verifyStagingTarget(migration,migrationPolicy);
                const preserved=await withStagingWorker(owner,migration,async()=>{
                    stage='interrupted migration recovery';await resetSyntheticTables(fixture,fixturePolicy);await legacyFixtures(fixture);
                    return verifyInterruptedRecovery({migration,fixture,migrations,
                        migrate:()=>runStagingMigrations(migration,migrationPolicy,{apply:true,migrations}),snapshot:()=>snapshot(fixture)});
                });
                mark('lost DDL acknowledgement resumes from ledger with legacy records unchanged');return preserved;
            };
            if(options.recoveryOnly){await recover();return{passed,version:identity.version};}
            let preserved;
            if(options.remainingOnly||options.concurrencyOnly||options.blobOnly){
                stage='remaining checks fixture setup';await resetSyntheticTables(fixture,fixturePolicy);await legacyFixtures(fixture);
                preserved=await snapshot(fixture);await runStagingMigrations(migration,migrationPolicy,{apply:true,migrations});
                assert.deepEqual(await snapshot(fixture),preserved);
            }else{
            stage='advisory lock exclusion';second=await openStagingConnection(migrationPolicy);await verifyStagingTarget(second,migrationPolicy);
            const [[held]]=await second.execute("SELECT GET_LOCK('trike-v2-staging-maintenance', 0) AS acquired");
            assert.equal(Number(held.acquired),0,'Advisory locks must exclude another real connection');
            const lock='trike-v2-staging-lock-probe';
            try {
                assert.equal(Number((await migration.execute('SELECT GET_LOCK(?,0) AS acquired',[lock]))[0][0].acquired),1);
                assert.equal(Number((await second.execute('SELECT GET_LOCK(?,0) AS acquired',[lock]))[0][0].acquired),0);
                await migration.execute('SELECT RELEASE_LOCK(?)',[lock]);
                assert.equal(Number((await second.execute('SELECT GET_LOCK(?,0) AS acquired',[lock]))[0][0].acquired),1);
            } finally {await second.execute('SELECT RELEASE_LOCK(?)',[lock]);await migration.execute('SELECT RELEASE_LOCK(?)',[lock]);}
            await second.end();second=null;mark('cross-connection advisory exclusion and release/transfer');
            stage='fresh installation';await resetSyntheticTables(fixture,fixturePolicy);
            const queries=await recordMigrationStatements(migration,()=>runStagingMigrations(migration,migrationPolicy,{migrations}));
            assert.ok(queries.every(sql=>/^(SELECT|SHOW)\b/.test(sql)));mark('default migration plan performs read-only SQL');
            await runStagingMigrations(migration,migrationPolicy,{apply:true,migrations});
            assert.equal(Number((await fixture.execute('SELECT COUNT(*) AS total FROM '+stagingLedger.name+" WHERE status = 'applied'"))[0][0].total),migrations.length);
            mark('fresh installation creates and verifies all numbered migrations');
            stage='repeated execution';await runStagingMigrations(migration,migrationPolicy,{apply:true,migrations});mark('repeat execution verifies ledger and schema without duplicate DDL');
            stage='legacy preservation';await resetSyntheticTables(fixture,fixturePolicy);await legacyFixtures(fixture);const before=await snapshot(fixture);
            await runStagingMigrations(migration,migrationPolicy,{apply:true,migrations});assert.deepEqual(await snapshot(fixture),before);
            assert.equal(Number((await fixture.execute('SELECT COUNT(*) AS total FROM passenger_eligibility'))[0][0].total),0);
            mark('populated legacy upgrade preserves accounts, hashes, IDs, fares and settings versions');
            preserved=await recover();
            }
            if(!options.concurrencyOnly){
            stage='CHECK constraints';
            for(const [revision,attempt,reviewer,status,from,until]of[[0,50,103,'draft',null,null],[1,0,103,'draft',null,null],
                [1,51,103,'draft','2030-01-02','2030-01-01'],[1,52,101,'approved','2030-01-01','2030-01-02']]){
                await assert.rejects(fixture.execute('INSERT INTO eligibility_applications (user_id,category,status,revision,attempt_number,reviewed_by,valid_from,valid_until,created_at) VALUES (101,\'pwd\',?,?,?,?,?,?,UTC_TIMESTAMP(3))',
                    [status,revision,attempt,reviewer,from,until]),error=>error.code==='ER_CHECK_CONSTRAINT_VIOLATED'||error.errno===3819);
            }mark('actual CHECK constraints reject invalid revision, attempts, dates and self-approval');
            }
            stage='reviewer setup';await provisionReviewer(fixture,{reviewerId:103,grantorId:104});
            const servicePolicy=serviceVerificationPolicy(migrationPolicy,fixturePolicy,options);
            const {default:mysql}=await import('mysql2/promise');pool=mysql.createPool({...servicePolicy.connection,connectionLimit:2,queueLimit:4,waitForConnections:true});
            const database=verifiedServiceDatabase(pool,servicePolicy,verifyStagingTarget);
            // Evidence stays in process memory: no BLOB adapter or cloud storage.
            const objects=new Map(),storage=options.blobOnly?createDatabasePrivateStore():{put:async input=>{assert.equal(input.synthetic,true);const image=await normalizeImage(input);
                const key=randomBytes(32).toString('hex');objects.set(key,image.bytes);const{bytes,...metadata}=image;return{key,...metadata};},
                read:async key=>{if(!objects.has(key))throw new Error('Missing synthetic image');return objects.get(key);},remove:async key=>{objects.delete(key);}};
            const service=createEligibilityService({database,storage,environment:'test',syntheticOnly:true});
            const image=await sharp({create:{width:8,height:8,channels:3,background:'#50356d'}}).png().toBuffer();
            async function submitted(actorId=101){const app=await service.createApplication({actorId,category:'student',enrollmentEndsAt:new Date(Date.now()+20*86400000).toISOString()});
                const doc=await service.addDocument({actorId,applicationId:app.id,expectedRevision:app.revision,bytes:image,filename:'synthetic.png',mimeType:'image/png',synthetic:true});
                return{...await service.transition({actorId,applicationId:app.id,expectedRevision:doc.revision,to:'submitted'}),documentId:doc.id};}
            stage='concurrency legacy eligibility precondition';assert.equal((await service.getEligibility(101)).category,'regular','CONCURRENCY_LEGACY_ELIGIBILITY');
            stage='concurrency submitted fixture';
            const app=await submitted(),approval={actorId:103,applicationId:app.id,expectedRevision:app.revision,to:'approved',validFrom:new Date(Date.now()-60000).toISOString(),validUntil:new Date(Date.now()+86400000).toISOString()};
            stage='concurrent eligibility decisions';await verifyConcurrentDecisions(service,approval);
            stage='concurrency committed state';
            assert.equal((await fixture.execute('SELECT status FROM eligibility_applications WHERE id = ?',[app.id]))[0][0].status,'approved','CONCURRENCY_COMMITTED_STATUS');
            assert.equal((await service.getEligibility(101)).applicationId,app.id,'CONCURRENCY_ACTIVE_APPROVAL');
            assert.equal(Number((await fixture.execute("SELECT COUNT(*) AS total FROM eligibility_events WHERE application_id = ? AND event_type = 'approved'",[app.id]))[0][0].total),1,'CONCURRENCY_SINGLE_AUDIT');
            mark('two real concurrent decisions produce one committed approval, one stale conflict and one approval audit');
            if(options.concurrencyOnly){objects.clear();return{passed,version:identity.version};}
            stage='foreign keys';const other=await service.createApplication({actorId:102,category:'pwd'});
            await assert.rejects(fixture.execute('UPDATE passenger_eligibility SET active_application_id = ? WHERE user_id = 101',[other.id]),foreignKeyFailure);
            await assert.rejects(fixture.execute("INSERT INTO eligibility_applications (user_id,category,attempt_number,created_at) VALUES (999999,'pwd',1,UTC_TIMESTAMP(3))"),foreignKeyFailure);
            await assert.rejects(fixture.execute('UPDATE eligibility_applications SET previous_application_id = ? WHERE id = ?',[other.id,app.id]),foreignKeyFailure);
            const restrictive=error=>['ER_ROW_IS_REFERENCED','ER_ROW_IS_REFERENCED_2'].includes(error.code)&&error.sqlState==='23000';
            await assert.rejects(fixture.execute('DELETE FROM users WHERE id = 101'),restrictive);
            await assert.rejects(fixture.execute('UPDATE users SET id = 999998 WHERE id = 101'),restrictive);
            mark('ownership/history foreign keys and restrictive parent DELETE/UPDATE behavior enforced');
            stage='generated unique approval';
            assert.equal(Number((await fixture.execute('SELECT approved_user_id FROM eligibility_applications WHERE id = ?',[app.id]))[0][0].approved_user_id),101);
            await assert.rejects(fixture.execute("INSERT INTO eligibility_applications (user_id,category,status,attempt_number,reviewed_by,valid_from,valid_until,created_at) VALUES (101,'pwd','approved',99,103,UTC_TIMESTAMP(3),DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 1 DAY),UTC_TIMESTAMP(3))"),error=>error.code==='ER_DUP_ENTRY');
            mark('generated approved-user key enforces one approval while allowing other draft rows');
            stage='document authorization and audit';await service.readDocument({actorId:103,documentId:app.documentId});
            await assert.rejects(service.readDocument({actorId:102,documentId:app.documentId}),error=>error.statusCode===403);
            assert.ok(Number((await fixture.execute("SELECT COUNT(*) AS total FROM eligibility_events WHERE event_type = 'document_read' AND actor_id = 103 AND application_id = ?",[app.id]))[0][0].total)>=1);
            mark('synthetic in-memory evidence remains authorized and document reads are audited');
            stage='renewal preservation';const renewal=await submitted();await service.transition({actorId:103,applicationId:renewal.id,expectedRevision:renewal.revision,to:'rejected',reason:'Synthetic correction.'});
            assert.equal((await service.getEligibility(101)).applicationId,app.id);mark('rejected renewal preserves existing valid approval');
            stage='transaction rollback';const replacement=await submitted();
            const failingDatabase={getConnection:async()=>{const connection=await database.getConnection();return{
                beginTransaction:()=>connection.beginTransaction(),commit:()=>connection.commit(),rollback:()=>connection.rollback(),release:()=>connection.release(),destroy:()=>connection.destroy(),
                execute:(sql,params)=>sql.startsWith('INSERT INTO eligibility_events')?Promise.reject(new Error('Synthetic audit failure')):connection.execute(sql,params)};}};
            const failingService=createEligibilityService({database:failingDatabase,storage,environment:'test',syntheticOnly:true});
            await assert.rejects(failingService.transition({...approval,applicationId:replacement.id,expectedRevision:replacement.revision}));
            assert.equal((await service.getEligibility(101)).applicationId,app.id);
            assert.equal((await fixture.execute('SELECT status FROM eligibility_applications WHERE id = ?',[app.id]))[0][0].status,'approved');
            assert.equal((await fixture.execute('SELECT status FROM eligibility_applications WHERE id = ?',[replacement.id]))[0][0].status,'submitted');
            mark('real SQL rollback restores prior approval when audit insertion fails');
            if(options.blobOnly){
                stage='BLOB atomic upload rollback';
                const storageState=async()=>({
                    quota:(await fixture.execute('SELECT payload_count, payload_bytes FROM eligibility_storage_quota WHERE id = 1'))[0],
                    documents:(await fixture.execute('SELECT id FROM eligibility_documents ORDER BY id'))[0],
                    payloads:(await fixture.execute('SELECT document_id, byte_size FROM eligibility_document_payloads ORDER BY document_id'))[0],
                    events:(await fixture.execute('SELECT id FROM eligibility_events ORDER BY id'))[0]});
                const before=await storageState();
                await assert.rejects(failingService.addDocument({actorId:102,applicationId:other.id,expectedRevision:other.revision,bytes:image,filename:'synthetic.png',mimeType:'image/png',synthetic:true}));
                assert.deepEqual(await storageState(),before,'BLOB_UPLOAD_ROLLBACK');
                const upload=()=>service.addDocument({actorId:102,applicationId:other.id,expectedRevision:other.revision,bytes:image,filename:'synthetic.png',mimeType:'image/png',synthetic:true});
                stage='BLOB quota boundaries';
                for(const [field,value]of[['payload_count',200],['payload_bytes',104857600]]){
                    const original=Number(before.quota[0][field]);
                    try{
                        // Controlled capacity fixture only; restored even on failure.
                        await fixture.execute('UPDATE eligibility_storage_quota SET '+field+' = ? WHERE id = 1',[value]);
                        await assert.rejects(upload(),error=>error.statusCode===413);
                    }finally{await fixture.execute('UPDATE eligibility_storage_quota SET '+field+' = ? WHERE id = 1',[original]);}
                    assert.deepEqual(await storageState(),before,'BLOB_QUOTA_ROLLBACK');
                }
                stage='BLOB transactional draft removal';const doc=await upload();
                await service.removeDocument({actorId:102,applicationId:other.id,documentId:doc.id,expectedRevision:doc.revision});
                assert.deepEqual((await storageState()).quota,before.quota,'BLOB_REMOVE_QUOTA');
                stage='BLOB retention';
                await fixture.execute('UPDATE eligibility_document_payloads SET created_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 7 DAY), retain_until = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 SECOND)');
                await assert.rejects(service.readDocument({actorId:103,documentId:app.documentId}),error=>error.statusCode===404);
                assert.ok(await service.cleanupStorage()>0);
                const state=await storageState();assert.equal(state.payloads.length,0,'BLOB_RETENTION_PAYLOADS');
                assert.equal(Number(state.quota[0].payload_count),0,'BLOB_RETENTION_COUNT');assert.equal(Number(state.quota[0].payload_bytes),0,'BLOB_RETENTION_BYTES');
                assert.equal((await service.getEligibility(101)).applicationId,app.id,'BLOB_RETENTION_PRESERVES_APPROVAL');
                mark('BLOB upload/audit rollback, quota boundaries, removal and seven-day retention are atomic');
            }
            stage='historical preservation';const after=await snapshot(fixture);
            for(const table of legacyTables.filter(table=>table!=='activity_logs'))assert.deepEqual(after[table],preserved[table]);
            for(const row of preserved.activity_logs)assert.deepEqual(after.activity_logs.find(item=>item.id===row.id),row);
            objects.clear();mark('original fixture users, hashes, fares, routes, settings and existing audit rows unchanged');
            return{passed,version:identity.version};
        });
    } catch(error){throw new Error('Staging verification failed at '+stage+' ('+(/^[A-Z][A-Z0-9_]+$/.test(error.code||'')?error.code:'CHECK_FAILED')+')'+recoveryDiagnostic(error)+concurrencyDiagnostic(error)+' '+safeRecoveryReason(error)+'. Private details omitted.');}
    finally{if(pool)await pool.end().catch(()=>{});for(const connection of new Set([second,fixture,migration,owner]))if(connection)await connection.end().catch(()=>{});}
}
export function verificationOptions(args){
    const recoveryOnly=args.includes('--recovery-only');
    const remainingOnly=args.includes('--remaining-only');
    const concurrencyOnly=args.includes('--concurrency-only');
    const blobOnly=args.includes('--blob-only');
    const modeFlags=['--recovery-only','--remaining-only','--concurrency-only','--blob-only'];
    const modes=args.filter(arg=>modeFlags.includes(arg));
    if(modes.length>1)throw new Error('One verification mode required.');
    const options=stagingOptions(args.filter(arg=>!modeFlags.includes(arg)),true);
    if(modes.length&&!options.apply)throw new Error('Isolated modes require explicit verify/reset confirmations.');
    return{...options,recoveryOnly,remainingOnly,concurrencyOnly,blobOnly};
}
export async function main(args=process.argv.slice(2),env=process.env){
    let connection;
    try{
        const options=verificationOptions(args),migration=stagingConfig(env);
        if(!options.apply){connection=await openStagingConnection(migration);await runStagingMigrations(connection,migration);
            console.log('Read-only compatibility plan: explicit --verify and synthetic reset confirmations are required for actual checks.');return true;}
        const fixture=stagingConfig(env,'verification');
        const result=await verifyCompatibility(migration,fixture,{apply:true,resetSynthetic:true,recoveryOnly:options.recoveryOnly,remainingOnly:options.remainingOnly,concurrencyOnly:options.concurrencyOnly,blobOnly:options.blobOnly});
        console.log('Verified '+result.passed.length+' checks on '+result.version+'. Synthetic tables retained; temporary images discarded. '+(options.blobOnly?'BLOB retention verified.':'In-memory evidence mode.')+' No account/database deletion.');return true;
    }catch(error){console.error(error.message.startsWith('Staging verification failed at ')?error.message:'Staging verification stopped before execution; inspect configuration privately.');return false;}
    finally{if(connection)await connection.end().catch(()=>{});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&!await main())process.exitCode=1;
