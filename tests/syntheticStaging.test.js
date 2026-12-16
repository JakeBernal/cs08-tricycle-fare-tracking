// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { eligibilityConfig, publicEligibilityConfig } from '../src/config/eligibility.js';
import { stagingRuntimePolicy, stagingDocumentLimits } from '../src/config/syntheticStaging.js';
import { STAGING, verifyStagingGrants, runtimeWritableTables } from '../src/db/stagingMigrations.js';
import { requireSyntheticMode } from '../src/services/documentStorage.js';
import { verificationOptions } from '../scripts/verifyEligibilityStaging.js';
const env={NODE_ENV:'production',TRIKE_DEPLOYMENT:'synthetic-staging',TRIKE_SYNTHETIC_IMAGE_SHA256:'a'.repeat(64),DB_HOST:STAGING.host,DB_PORT:'4000',DB_NAME:STAGING.database,DB_SSL:'true',
    DB_USER:'testprefix.v2_app',DB_PASSWORD:'synthetic-offline-password-only',TRIKE_STAGING_PREFIX:'testprefix',TRIKE_STAGING_MARKER:'a'.repeat(64),TRIKE_STAGING_ACK:'synthetic-only-zero-spend',
    TRIKE_STAGING_HOST:STAGING.host,TRIKE_STAGING_PORT:'4000',TRIKE_STAGING_DATABASE:STAGING.database,TRIKE_STAGING_INSTANCE:STAGING.instance,ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true',ELIGIBILITY_STORAGE_PROVIDER:'database'};
test('explicit production staging uses fixed limits and private TLS runtime account',()=>{
    const config=eligibilityConfig({...env,ELIGIBILITY_MAX_BYTES:'9999999'}),policy=stagingRuntimePolicy(env);
    assert.equal(config.enabled,true);assert.equal(config.environment,'synthetic-staging');assert.equal(config.provider,'database');assert.deepEqual(config.limits,stagingDocumentLimits);
    assert.equal(policy.connection.user,env.DB_USER);assert.equal(policy.connection.ssl.rejectUnauthorized,true);assert.equal(policy.connection.ssl.verifyIdentity,true);
    assert.equal(publicEligibilityConfig(config).uploadsAvailable,true);assert.doesNotMatch(JSON.stringify(publicEligibilityConfig(config)),/testprefix|marker|password|storage_key/);
    assert.deepEqual(publicEligibilityConfig(config).registration,{enabled:true,syntheticOnly:false});
    const closed=eligibilityConfig({...env,TRIKE_REGISTRATION_MODE:'closed'});assert.equal(closed.registration.enabled,false);assert.equal(publicEligibilityConfig(closed).uploadsAvailable,true);
});
test('ordinary production and incomplete or wrong cloud staging stay disabled or fail closed',()=>{
    assert.equal(eligibilityConfig({...env,TRIKE_DEPLOYMENT:undefined}).enabled,false);
    for(const [field,value]of[['DB_NAME','cs08_fare_tracking'],['DB_HOST','127.0.0.1'],['DB_USER','testprefix.v2_migrator'],['DB_SSL','false'],['TRIKE_STAGING_MARKER','bad'],['ELIGIBILITY_SYNTHETIC_ONLY','false'],['ELIGIBILITY_STORAGE_PROVIDER','local'],['NODE_TLS_REJECT_UNAUTHORIZED','0']])assert.throws(()=>stagingRuntimePolicy({...env,[field]:value}));
    assert.throws(()=>requireSyntheticMode('synthetic-staging',true));assert.doesNotThrow(()=>requireSyntheticMode('synthetic-staging',true,true));
    for(const value of [undefined,'', 'bad', 'a'.repeat(64)+','])assert.throws(()=>stagingRuntimePolicy({...env,TRIKE_SYNTHETIC_IMAGE_SHA256:value}));
});
test('runtime grants permit exact DML tables but no DDL, guard or reviewer writes',()=>{
    const row=sql=>({grant:sql+' TO synthetic'});
    const grants=[row('GRANT INSERT ON `trike_v2_staging`.`passenger_account_activation`'),row('GRANT SELECT ON `trike\\_v2\\_staging`.*'),...runtimeWritableTables.map(table=>row('GRANT INSERT, UPDATE'+(table==='eligibility_storage_quota'?'':', DELETE')+' ON `trike_v2_staging`.`'+table+'`'))];
    const reportGrants=['INSERT, UPDATE ON fare_reports','INSERT ON fare_report_events','INSERT, UPDATE ON fare_report_evidence','INSERT, DELETE ON fare_report_evidence_payloads','INSERT, UPDATE ON fare_report_storage_quota'];
    for(const item of reportGrants)grants.push(row('GRANT '+item.replace(' ON ',' ON trike_v2_staging.')));
    assert.doesNotThrow(()=>verifyStagingGrants(grants,'runtime'));
    for(const item of grants.slice(-5))assert.throws(()=>verifyStagingGrants(grants.filter(g=>g!==item),'runtime'),/missing/);
    for(const item of ['DELETE ON fare_reports','UPDATE ON fare_report_events','DELETE ON fare_report_events','DELETE ON fare_report_evidence','UPDATE ON fare_report_evidence_payloads','DELETE ON fare_report_storage_quota']){
        assert.throws(()=>verifyStagingGrants([...grants,row('GRANT '+item.replace(' ON ',' ON trike_v2_staging.'))],'runtime'));
    }
    for(const extra of ['GRANT ALL PRIVILEGES ON *.*','GRANT UPDATE ON `trike_v2_staging`.`trike_staging_guard`','GRANT UPDATE ON `trike_v2_staging`.`eligibility_reviewers`','GRANT SELECT ON trike_v2_staging.*'])assert.throws(()=>verifyStagingGrants([...grants,row(extra)],'runtime'));
    assert.throws(()=>verifyStagingGrants(grants.slice(1),'runtime'));
    for(const privilege of ['UPDATE','DELETE','INSERT, UPDATE'])assert.throws(()=>verifyStagingGrants([...grants,row('GRANT '+privilege+' ON `trike_v2_staging`.`passenger_account_activation`')],'runtime'));
});
test('BLOB verification shares explicit reset/target guards and exclusive modes',()=>{
    const args=['--verify','--confirm=trike_v2_staging','--confirm-instance=trike-v2-staging','--reset-synthetic-tables','--blob-only'];
    assert.equal(verificationOptions(args).blobOnly,true);
    for(const flag of args.slice(0,-1))assert.throws(()=>verificationOptions(args.filter(arg=>arg!==flag)));
    for(const flag of ['--recovery-only','--remaining-only','--concurrency-only','--blob-only'])assert.throws(()=>verificationOptions([...args,flag]));
});
