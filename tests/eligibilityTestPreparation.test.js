// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Synthetic temporary files only; no database connections or private configs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { privateTestAcl } from '../scripts/privateTestFiles.js';
import { readTestConfig } from '../scripts/verifyEligibilityTest.js';
import { browserEnvironment } from '../scripts/eligibilityBrowserTest.js';

test('temporary synthetic config is ACL protected before validation; no real credentials read', async () => {
    const directory = await mkdtemp(path.join(tmpdir(),'trike-v2-test-acl-'));
    try {
        if (process.platform === 'win32') assert.throws(()=>privateTestAcl(directory),/ACL validation failed/);
        privateTestAcl(directory,'Protect');
        const filename = path.join(directory,'test-config.json');
        const config = {host:'127.0.0.1',port:3306,database:'trike_v2_test',user:'trike_migrator_v2_test',fixtureUser:'trike_fixture_v2_test',password:'a'.repeat(64),fixturePassword:'b'.repeat(64),marker:'c'.repeat(64)};
        await writeFile(filename,JSON.stringify(config),{mode:0o600,flag:'wx'});
        privateTestAcl(filename,'Protect');
        assert.deepEqual(await readTestConfig(filename),config);
        await writeFile(filename,JSON.stringify({...config,database:'cs08_fare_tracking'}));
        await assert.rejects(readTestConfig(filename),/Unexpected disposable configuration/);
    } finally {
        assert.equal(path.dirname(path.resolve(directory)),path.resolve(tmpdir()));
        assert.ok(path.basename(directory).startsWith('trike-v2-test-acl-'));
        await rm(directory,{recursive:true,force:true});
    }
});

test('private ACL helper fails closed for missing files and unexpected actions', () => {
    assert.throws(()=>privateTestAcl(path.join(tmpdir(),'trike-v2-test-does-not-exist','test-config.json')));
    assert.throws(()=>privateTestAcl('ignored','Unexpected'),/Unexpected ACL action/);
});

test('browser launcher permits only the dedicated local target and isolated port', () => {
    const config = {host:'127.0.0.1',port:3306,database:'trike_v2_test',fixtureUser:'trike_fixture_v2_test',fixturePassword:'synthetic-only'};
    const env = browserEnvironment(config,'synthetic-root');
    assert.equal(env.HOST,'127.0.0.1'); assert.equal(env.PORT,'3004');
    assert.equal(env.TZ,'UTC');
    assert.equal(env.DB_NAME,'trike_v2_test'); assert.equal(env.DB_USER,'trike_fixture_v2_test');
    assert.equal(env.ELIGIBILITY_SYNTHETIC_ONLY,'true'); assert.equal(env.DB_SSL,'false');
    assert.ok(env.JWT_SECRET.length>=32);
    for (const override of [{host:'remote.example'},{database:'cs08_fare_tracking'},{fixtureUser:'cs08_app'},{port:3307}]) assert.throws(()=>browserEnvironment({...config,...override},'synthetic-root'));
    assert.throws(()=>browserEnvironment(config,'synthetic-root',3003));
});
