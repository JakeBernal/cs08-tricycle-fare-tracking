// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { blobDatabase } from './helpers/blobDatabase.js';
import { createDatabasePrivateStore } from '../src/services/databaseDocumentStorage.js';
import { createEligibilityService } from '../src/services/eligibilityService.js';
import { sqlDate } from '../src/services/eligibilityPolicy.js';
import { loadMigrations } from '../src/db/migrationRunner.js';
import { stagingCompatibilityV1 } from '../src/db/stagingCompatibilityV1.js';
const bytes=await sharp({create:{width:8,height:8,channels:3,background:'#50356d'}}).png().withMetadata({orientation:1}).toBuffer();
const input={bytes,filename:'synthetic.png',mimeType:'image/png',synthetic:true};
async function setup(){
    let clock=Date.now();const now=()=>clock,database=blobDatabase(),storage=createDatabasePrivateStore({now});
    const service=createEligibilityService({database,storage,environment:'test',syntheticOnly:true,now});
    const app=await service.createApplication({actorId:1,category:'pwd'});
    const upload=(revision=app.revision)=>service.addDocument({actorId:1,applicationId:app.id,expectedRevision:revision,...input});
    return{database,storage,service,app,upload,advance:ms=>{clock+=ms;}};
}
test('migration 0003 adds bounded private payloads/quota without changing prior checksums',async()=>{
    const migrations=await loadMigrations();assert.equal(migrations.length,3);
    assert.equal(migrations[0].checksum,'cd51496f7d9d0d19e817e6885bfad1f839a6295fec8f5a9b02e44f1a025ec54f');
    assert.equal(migrations[1].checksum,'b5fb745ad7b6fe3bfdc4498a0ccb8a14ce1764dff79000d3531605bc224b3d00');
    assert.match(migrations[2].tables[1].sql,/MEDIUMBLOB/);assert.match(migrations[2].tables[1].sql,/OCTET_LENGTH/);
    const prior=stagingCompatibilityV1(migrations.slice(0,2));assert.deepEqual(stagingCompatibilityV1(migrations).slice(0,2),prior);
});
test('payload, metadata, quota and audit commit together with stripped metadata',async()=>{
    const f=await setup(),doc=await f.upload(),state=f.database.state;
    assert.equal(state.payloads.length,1);assert.equal(state.documents.length,1);assert.equal(state.quota.payload_count,1);
    assert.equal(state.quota.payload_bytes,state.payloads[0].payload.length);
    const metadata=await sharp(state.payloads[0].payload).metadata();assert.equal(metadata.exif,undefined);assert.equal(metadata.icc,undefined);
    assert.ok(state.events.some(event=>event.event_type==='document_added'));
    assert.deepEqual(Object.keys(doc).sort(),['id','revision']);
});
test('audit failure rolls back payload, metadata, quota and revision; uncertain commit keeps all',async()=>{
    const f=await setup(),before=structuredClone(f.database.state);f.database.failEvent=true;
    await assert.rejects(f.upload());assert.deepEqual(f.database.state,before);
    f.database.failEvent=false;f.database.failCommit=true;await assert.rejects(f.upload());
    assert.equal(f.database.state.payloads.length,1);assert.equal(f.database.state.quota.payload_count,1);assert.equal(f.database.state.documents.length,1);
});
test('count and aggregate quota boundaries fail atomically',async()=>{
    for(const [field,value]of[['payload_count',200],['payload_bytes',104857600]]){
        const f=await setup();f.database.state.quota[field]=value;const before=structuredClone(f.database.state);
        await assert.rejects(f.upload(),error=>error.statusCode===413);assert.deepEqual(f.database.state,before);
    }
});
test('two-document limit, ownership and reviewer checks remain server controlled',async()=>{
    const f=await setup(),one=await f.upload(),two=await f.upload(one.revision);
    await assert.rejects(f.upload(two.revision),error=>error.statusCode===413);
    for(const actorId of [2,4])await assert.rejects(f.service.readDocument({actorId,documentId:one.id}),error=>error.statusCode===403);
    assert.ok((await f.service.readDocument({actorId:3,documentId:one.id})).bytes.length>0);
    f.database.state.reviewers[0].revoked_at=sqlDate(Date.now());
    await assert.rejects(f.service.readDocument({actorId:3,documentId:one.id}),error=>error.statusCode===403);
});
test('draft removal and removal-audit failure roll back atomically',async()=>{
    const f=await setup(),doc=await f.upload(),execute=f.database.execute;
    f.database.execute=async(sql,params)=>{if(sql.startsWith('INSERT INTO activity_logs'))throw new Error('Synthetic audit failure');return execute(sql,params);};
    const before=structuredClone(f.database.state);
    await assert.rejects(f.service.removeDocument({actorId:1,applicationId:f.app.id,documentId:doc.id,expectedRevision:doc.revision}));assert.deepEqual(f.database.state,before);
    f.database.execute=execute;await f.service.removeDocument({actorId:1,applicationId:f.app.id,documentId:doc.id,expectedRevision:doc.revision});
    assert.equal(f.database.state.payloads.length,0);assert.equal(f.database.state.quota.payload_bytes,0);assert.ok(f.database.state.documents[0].purged_at);
});
test('seven-day retention denies reads before cleanup, purges bytes/quota and preserves approval/history',async()=>{
    const f=await setup(),doc=await f.upload();
    const submitted=await f.service.transition({actorId:1,applicationId:f.app.id,expectedRevision:doc.revision,to:'submitted'});
    await f.service.transition({actorId:3,applicationId:f.app.id,expectedRevision:submitted.revision,to:'approved',validFrom:new Date(Date.now()-60000).toISOString(),validUntil:new Date(Date.now()+20*86400000).toISOString()});
    const historical=structuredClone(f.database.state.fares);f.advance(7*86400000);
    await assert.rejects(f.service.readDocument({actorId:1,documentId:doc.id}),error=>error.statusCode===404);
    assert.equal(await f.service.cleanupStorage(),1);assert.equal(await f.service.cleanupStorage(),0);
    assert.equal(f.database.state.quota.payload_count,0);assert.equal(f.database.state.payloads.length,0);
    assert.equal((await f.service.getEligibility(1)).category,'pwd');assert.deepEqual(f.database.state.fares,historical);
    assert.ok(f.database.state.activity_logs.some(row=>row.action==='ELIGIBILITY_RETENTION_PURGED'));
});
test('signature, dimensions, byte limits, unsafe names and synthetic acknowledgement fail closed',async()=>{
    const store=createDatabasePrivateStore();
    for(const change of[{synthetic:false},{filename:'../synthetic.png'},{bytes:Buffer.from('not an image')},{bytes:Buffer.alloc(524289)},{mimeType:'image/jpeg'}])await assert.rejects(store.prepare({...input,...change}));
    const large=await sharp({create:{width:1025,height:2,channels:3,background:'white'}}).png().toBuffer();
    await assert.rejects(store.prepare({...input,bytes:large}));
    const results=await Promise.allSettled([store.prepare(input),store.prepare(input)]);assert.equal(results.filter(row=>row.status==='fulfilled').length,1);assert.equal(results.find(row=>row.status==='rejected').reason.statusCode,503);
});

test('failed read audit or payload integrity check never releases private bytes',async()=>{
    const f=await setup(),doc=await f.upload(),events=f.database.state.events.length;
    f.database.failEvent=true;await assert.rejects(f.service.readDocument({actorId:1,documentId:doc.id}));
    assert.equal(f.database.state.events.length,events);f.database.failEvent=false;
    f.database.state.payloads[0].payload[0]^=1;
    await assert.rejects(f.service.readDocument({actorId:1,documentId:doc.id}),error=>error.statusCode===503);
    assert.equal(f.database.state.events.length,events);
    await assert.rejects(f.service.transition({actorId:1,applicationId:f.app.id,expectedRevision:doc.revision,to:'submitted'}),error=>error.statusCode===503);
    assert.equal(f.database.state.applications[0].status,'draft');
});

test('cloud fixture allowlist rejects arbitrary images even with synthetic acknowledgement',async()=>{
    const store=createDatabasePrivateStore({allowedInputHashes:[createHash('sha256').update(bytes).digest('hex')]});
    assert.ok((await store.prepare(input)).byteSize>0);
    const other=await sharp({create:{width:8,height:8,channels:3,background:'white'}}).png().toBuffer();
    await assert.rejects(store.prepare({...input,bytes:other}),/operator-provided synthetic fixture/);
    assert.throws(()=>createDatabasePrivateStore({allowedInputHashes:[]}),/fixture hashes/);
});
