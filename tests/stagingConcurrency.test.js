// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedServiceDatabase, verifyConcurrentDecisions, concurrencyDiagnostic } from '../scripts/stagingConcurrency.js';
import { createEligibilityService } from '../src/services/eligibilityService.js';
import { verificationOptions } from '../scripts/verifyEligibilityStaging.js';

test('legacy eligibility reads use verified pooled execute and release each session', async () => {
    let verified=0,released=0,queries=0;
    const policy={},connection={execute:async function(){assert.equal(this,connection);return[++queries===1?[{id:101}]:[]];},release(){released++;}};
    const database=verifiedServiceDatabase({getConnection:async()=>connection},policy,async(c,p)=>{assert.equal(c,connection);assert.equal(p,policy);verified++;});
    const service=createEligibilityService({database,environment:'test',syntheticOnly:true});
    assert.equal((await service.getEligibility(101)).category,'regular');
    assert.equal(verified,2);assert.equal(released,2);assert.equal(queries,2);
});

test('verification and query failures release sessions without bypassing authorization', async () => {
    for(const failVerification of [true,false]){
        let released=0,executed=0;const failure=new Error('Synthetic failure');
        const connection={release(){released++;},execute:async()=>{executed++;throw failure;}};
        const database=verifiedServiceDatabase({getConnection:async()=>connection},{},async()=>{if(failVerification)throw failure;});
        await assert.rejects(database.execute('SELECT synthetic'),error=>error===failure);
        assert.equal(released,1);assert.equal(executed,Number(!failVerification));
    }
});

test('concurrent decisions start together and require exactly one success and one 409', async () => {
    let calls=0,release;
    const first=new Promise(resolve=>{release=resolve;});
    await verifyConcurrentDecisions({transition:()=>{if(++calls===1)return first;release({status:'approved'});return Promise.reject({statusCode:409});}},{});
    assert.equal(calls,2);
});

test('duplicate successes, all failures and driver or authorization errors cannot pass', async () => {
    for(const results of [[null,null],[409,409],[null,403],[null,500],[null,'ER_LOCK_DEADLOCK']]){
        let index=0;
        const service={transition:async()=>{const status=results[index++];if(status!==null)throw Object.assign(new Error('private SQL/password'),typeof status==='number'?{statusCode:status}:{code:status,errno:1213,sqlState:'40001'});return{};}};
        await assert.rejects(verifyConcurrentDecisions(service,{}),error=>{
            const diagnostic=concurrencyDiagnostic(error);
            assert.match(diagnostic,/CONCURRENCY_(SINGLE_SUCCESS|STALE_CONFLICT)/);
            assert.ok(!diagnostic.includes('private'));assert.ok(!diagnostic.includes('password'));
            if(results[1]==='ER_LOCK_DEADLOCK')assert.match(diagnostic,/code=ER_LOCK_DEADLOCK\/reason=.*state=40001 errno=1213/);
            return true;
        });
    }
    assert.equal(concurrencyDiagnostic(new Error('private details')),'');
});

test('concurrency-only retains all explicit target and reset confirmations',()=>{
    const args=['--verify','--confirm=trike_v2_staging','--confirm-instance=trike-v2-staging','--reset-synthetic-tables','--concurrency-only'];
    assert.deepEqual(verificationOptions(args),{apply:true,recoveryOnly:false,remainingOnly:false,concurrencyOnly:true});
    for(const flag of args.slice(0,-1))assert.throws(()=>verificationOptions(args.filter(arg=>arg!==flag)));
    for(const flag of ['--concurrency-only','--recovery-only','--remaining-only'])assert.throws(()=>verificationOptions([...args,flag]));
});
