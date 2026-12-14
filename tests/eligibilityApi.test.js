// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Real loopback HTTP, in-memory SQL, and generated pixels. No existing database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import express from 'express';
import sharp from 'sharp';
import { eligibilityDatabase } from './helpers/eligibilityDatabase.js';
import { blobDatabase } from './helpers/blobDatabase.js';
import { stagingDocumentLimits } from '../src/config/syntheticStaging.js';
import { passengerActivation, activationAccess } from '../src/services/passengerActivation.js';
import { createEligibilityRouters } from '../src/routes/eligibilityRoutes.js';
import { eligibilityConfig, publicEligibilityConfig } from '../src/config/eligibility.js';
import { normalizeImage, documentLimits } from '../src/services/documentStorage.js';
import { registerPassenger } from '../src/services/passengerRegistration.js';
process.env.NODE_ENV = 'test';
async function setup(t, changes = {}) {
    const image = await sharp({create:{width:8,height:8,channels:3,background:'#50356d'}}).png().toBuffer();
    if(changes.staging)changes={...changes,syntheticHashes:[createHash('sha256').update(image).digest('hex')]};
    const database = changes.provider === 'database' ? blobDatabase() : eligibilityDatabase(), objects = new Map(); let keySequence = 0;
    const config = { ...eligibilityConfig({NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_NAME:'trike_v2_test',ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true'}),root:'synthetic-test-root',limits:documentLimits({maxBytes:2048,maxWidth:64,maxHeight:64,maxPixels:4096,maxFiles:1}), ...changes };
    const storage = { limits:config.limits,
        async put(input) { const normalized = await normalizeImage(input,config.limits); const key = String(++keySequence).padStart(64,'0');objects.set(key,normalized.bytes);return {key,...normalized}; },
        async read(key) { return objects.get(key); }, async remove(key) { objects.delete(key); }, async cleanup() { return 0; } };
    const authenticate = async (req,res,next) => { const id = Number(req.get('X-Test-User')); const user = database.state.users.find(user => user.id===id); if (!user) return res.status(401).json({message:'Test authentication required.'}); req.user={id:user.id,role:req.get('X-Test-Role') || user.role,activation:await passengerActivation(database,user)};activationAccess(req,res,next); };
    const routers = createEligibilityRouters({database,authenticate,getConfig:()=>config,storageFactory:async()=>storage});
    const app = express(); app.use(express.json({limit:'100kb'}));app.use('/api/eligibility',routers.passenger);app.use('/api/admin/eligibility',routers.admin);
    app.get('/api/fares',authenticate,(req,res)=>res.json({fares:[]}));
    const server = app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
    const base = 'http://127.0.0.1:' + server.address().port;
    async function request(path,{user=1,method='GET',body,revision,headers={},raw}={}) {
        const response = await fetch(base+path,{method,headers:{...(user?{'X-Test-User':String(user)}:{}),...(body?{'Content-Type':'application/json'}:{}),...(revision?{'If-Match':'"'+revision+'"'}:{}),...headers},body:raw || (body?JSON.stringify(body):undefined)});
        const contentType=response.headers.get('content-type') || '';
        return {response,status:response.status,data:contentType.includes('application/json')?await response.json():Buffer.from(await response.arrayBuffer())};
    }
    const root = '/api/eligibility', admin = '/api/admin/eligibility';
    async function draft() { const result = await request(root+'/applications',{method:'POST',body:{category:'student',enrollment_ends_at:new Date(Date.now()+20*86400000).toISOString()}});assert.equal(result.status,201);return result.data.application; }
    async function upload(app, user=1, extra={}) { return request(root+'/applications/'+app.id+'/documents',{user,method:'POST',revision:app.revision,raw:image,headers:{'Content-Type':'image/png','X-Document-Name':'synthetic.png','X-Synthetic-Evidence':'true',...extra}}); }
    async function submitted() { const app=await draft(), doc=await upload(app);assert.equal(doc.status,201);const result=await request(root+'/applications/'+app.id+'/submit',{method:'POST',revision:doc.data.document.revision});assert.equal(result.status,200);return {...result.data.application,documentId:doc.data.document.id}; }
    return {database,objects,config,request,root,admin,draft,upload,submitted,image};
}

test('cloud BLOB provider supports existing passenger preview and reviewer UI contracts without payload JSON',async t=>{
    const f=await setup(t,{provider:'database',staging:true,environment:'synthetic-staging',limits:stagingDocumentLimits}),app=await f.submitted();
    const detail=await f.request(f.root+'/applications/'+app.id);assert.equal(detail.status,200);
    assert.doesNotMatch(JSON.stringify(detail.data),/payload|privateBytes|storage_key|sha256/);
    const preview=await f.request(f.root+'/documents/'+app.documentId+'/content',{user:3});assert.equal(preview.status,200);
    assert.equal(preview.response.headers.get('cache-control'),'private, no-store');assert.equal(f.database.state.payloads.length,1);
    for(const user of [2,4])assert.equal((await f.request(f.root+'/documents/'+app.documentId+'/content',{user})).status,403);
    const decision=await f.request(f.admin+'/applications/'+app.id+'/decision',{user:3,method:'POST',revision:app.revision,body:{decision:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()}});
    assert.equal(decision.status,200);
});

test('cloud verification accepts ordinary account emails while keeping fixture-only uploads',async t=>{
    const f=await setup(t,{provider:'database',staging:true,environment:'synthetic-staging',limits:stagingDocumentLimits}),execute=f.database.execute;
    f.database.execute=async(sql,params)=>sql.startsWith('SELECT email FROM users')?[[{email:'human@example.invalid'}]]:execute(sql,params);
    assert.equal((await f.request(f.root+'/me')).status,200);
    const app=await f.draft();assert.equal((await f.upload(app)).status,201);
    const different=await sharp({create:{width:8,height:8,channels:3,background:'#ffffff'}}).png().toBuffer();
    const loaded=await f.request(f.root+'/applications/'+app.id);
    assert.equal((await f.request(f.root+'/applications/'+app.id+'/documents',{method:'POST',revision:loaded.data.application.revision,raw:different,headers:{'Content-Type':'image/png','X-Document-Name':'synthetic.png','X-Synthetic-Evidence':'true'}})).status,400);
    assert.equal(f.database.state.payloads.length,1);
});

test('pending BLOB applicant can reject/resubmit/approve through HTTP while protected fare access stays gated',async t=>{
    const f=await setup(t,{provider:'database',staging:true,environment:'synthetic-staging',limits:stagingDocumentLimits});
    f.database.state.activations.push({user_id:1,verification_required:1});
    assert.equal((await f.request('/api/fares')).status,403);
    assert.equal((await f.request(f.root+'/me')).data.activation.status,'pending_verification');
    const first=await f.submitted();
    assert.equal((await f.request(f.admin+'/applications/'+first.id+'/decision',{user:3,method:'POST',revision:first.revision,body:{decision:'rejected',reason:'Correct synthetic evidence.'}})).status,200);
    assert.equal((await f.request('/api/fares')).status,403);
    const next=await f.submitted();
    assert.equal(f.database.state.applications[1].previous_application_id,first.id);
    const decision=await f.request(f.admin+'/applications/'+next.id+'/decision',{user:3,method:'POST',revision:next.revision,body:{decision:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()}});
    assert.equal(decision.status,200);
    assert.equal((await f.request(f.root+'/me')).data.activation.status,'active');
    assert.equal((await f.request('/api/fares')).status,200);
    assert.equal((await f.request(f.admin+'/applications/'+next.id,{user:3})).data.activation.status,'active');
});
test('Public configuration exposes limits/instructions but never paths or credentials',()=>{
    const config=eligibilityConfig({NODE_ENV:'production',DB_HOST:'127.0.0.1',DB_NAME:'trike_v2_test',ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true',ELIGIBILITY_STORAGE_ROOT:'private-root'});
    const response=publicEligibilityConfig(config);assert.equal(response.enabled,false);assert.equal(response.uploadsAvailable,false);assert.doesNotMatch(JSON.stringify(response),/private-root|password|DB_NAME/);
    for(const DB_NAME of ['cs08_fare_tracking','cs08_fare_tracking_cloud'])assert.equal(eligibilityConfig({NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_NAME,ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true'}).enabled,false);
});
test('Anonymous, undesignated admin and passenger reviewer requests are denied',async t=>{
    const f=await setup(t);
    assert.equal((await f.request(f.root+'/me',{user:0})).status,401);
    for(const user of [1,2,4])assert.equal((await f.request(f.admin+'/applications',{user,headers:{'X-Test-Role':'admin'}})).status,403);
    assert.equal((await f.request(f.admin+'/applications',{user:3})).status,200);
    f.database.state.reviewers[0].revoked_at='revoked';assert.equal((await f.request(f.admin+'/applications',{user:3})).status,403);
});
test('Legacy passenger summary is unverified without inferred or persisted category',async t=>{
    const f=await setup(t),result=await f.request(f.root+'/me');assert.equal(result.status,200);assert.equal(result.data.declared_category,'regular');assert.equal(result.data.effective.category,'regular');assert.equal(f.database.state.profiles.length,0);
});
test('Draft upload, private preview, draft removal and resubmission API flow',async t=>{
    const f=await setup(t),app=await f.draft(),doc=await f.upload(app);assert.equal(doc.status,201);
    const detail=await f.request(f.root+'/applications/'+app.id);assert.equal(detail.status,200);
    assert.doesNotMatch(JSON.stringify(detail.data),/storage_key|sha256|actor_id|reviewed_by|password_hash/);
    const id=doc.data.document.id;
    for(const user of [2,4])assert.equal((await f.request(f.root+'/documents/'+id+'/content',{user})).status,403);
    const preview=await f.request(f.root+'/documents/'+id+'/content');assert.equal(preview.status,200);assert.ok(preview.data.equals(f.objects.values().next().value));
    for(const [key,value] of [['cache-control','private, no-store'],['x-content-type-options','nosniff'],['cross-origin-resource-policy','same-origin'],['referrer-policy','no-referrer']])assert.equal(preview.response.headers.get(key),value);
    assert.match(preview.response.headers.get('content-security-policy'),/sandbox/);assert.doesNotMatch(preview.response.headers.get('content-disposition'),/synthetic\.png/);
    assert.equal((await f.request(f.root+'/applications/'+app.id+'/documents/'+id,{method:'DELETE',revision:doc.data.document.revision})).status,200);
    assert.equal(f.objects.size,0);assert.equal((await f.request(f.root+'/documents/'+id+'/content')).status,404);
    assert.equal(f.database.state.activity_logs.at(-1).action,'ELIGIBILITY_DOCUMENT_REMOVED');
});
test('Missing evidence, cross-account access, invalid files/names/types and upload limits fail',async t=>{
    const f=await setup(t),app=await f.draft();
    assert.equal((await f.request(f.root+'/applications/'+app.id,{user:2})).status,404);
    assert.equal((await f.request(f.root+'/applications/'+app.id+'/submit',{method:'POST',revision:1})).status,409);
    assert.equal((await f.upload(app,2)).status,404);
    assert.equal((await f.upload(app,1,{'X-Document-Name':'..%2Fsecret.png'})).status,400);
    assert.equal((await f.upload(app,1,{'X-Synthetic-Evidence':'false'})).status,400);
    assert.equal((await f.upload(app,1,{'Content-Type':'image/svg+xml'})).status,415);
    assert.equal((await f.request(f.root+'/applications/'+app.id+'/documents',{method:'POST',revision:1,raw:Buffer.from('invalid'),headers:{'Content-Type':'image/png','X-Document-Name':'synthetic.png','X-Synthetic-Evidence':'true'}})).status,400);
    assert.equal((await f.request(f.root+'/applications/'+app.id+'/documents',{method:'POST',revision:1,raw:Buffer.alloc(2049),headers:{'Content-Type':'image/png','X-Document-Name':'synthetic.png','X-Synthetic-Evidence':'true'}})).status,413);
    const doc=await f.upload(app);assert.equal(doc.status,201);
    assert.equal((await f.upload({...app,revision:doc.data.document.revision})).status,413);
});
test('Decisions require reasons/revisions; rejection allows a linked new application',async t=>{
    const f=await setup(t),app=await f.submitted();
    const path=f.admin+'/applications/'+app.id+'/decision';
    assert.equal((await f.request(path,{user:3,method:'POST',revision:app.revision,body:{decision:'rejected'}})).status,400);
    assert.equal((await f.request(path,{user:3,method:'POST',body:{decision:'rejected',reason:'Use corrected synthetic evidence.'}})).status,428);
    assert.equal((await f.request(path,{user:3,method:'POST',revision:app.revision,body:{decision:'rejected',reason:'Use corrected synthetic evidence.'}})).status,200);
    assert.equal((await f.request(path,{user:3,method:'POST',revision:app.revision,body:{decision:'rejected',reason:'Duplicate decision'}})).status,409);
    const next=await f.draft();const detail=await f.request(f.root+'/applications/'+next.id);assert.equal(detail.data.application.previous_application_id,app.id);
    assert.equal(f.database.state.applications[0].status,'rejected');
});
test('Approval, renewal rejection, expiry metadata and revocation preserve prior history',async t=>{
    const f=await setup(t),app=await f.submitted();
    const approved=await f.request(f.admin+'/applications/'+app.id+'/decision',{user:3,method:'POST',revision:app.revision,body:{decision:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()}});
    assert.equal(approved.status,200);assert.equal((await f.request(f.root+'/me')).data.effective.category,'student');
    const renewal=await f.submitted();assert.equal((await f.request(f.admin+'/applications/'+renewal.id+'/decision',{user:3,method:'POST',revision:renewal.revision,body:{decision:'rejected',reason:'Correct the synthetic date.'}})).status,200);
    assert.equal((await f.request(f.root+'/me')).data.effective.applicationId,app.id);
    assert.equal((await f.request(f.admin+'/applications/'+app.id+'/revoke',{user:3,method:'POST',revision:approved.data.application.revision,body:{reason:'Synthetic revocation exercise'}})).status,200);
    assert.equal((await f.request(f.root+'/me')).data.effective.category,'regular');
    assert.equal(f.database.state.events.some(event=>event.event_type==='revoked'),true);
});
test('Queue pagination and filters are bounded; private reviewer identities stay out of detail',async t=>{
    const f=await setup(t);await f.submitted();
    const queue=await f.request(f.admin+'/applications?status=submitted&category=student&page_size=1',{user:3});assert.equal(queue.status,200);assert.equal(queue.data.applications.length,1);assert.equal(queue.data.counts.submitted,1);
    for(const query of ['page=0','page_size=21','status=expired','category=admin'])assert.equal((await f.request(f.admin+'/applications?'+query,{user:3})).status,400);
    const result=await f.request(f.admin+'/applications/1',{user:3});assert.doesNotMatch(JSON.stringify(result.data),/storage_key|sha256|actor_id|reviewed_by|password_hash|email/);
});
test('Missing migration gate and disabled environments reject writes without creating records',async t=>{
    const f=await setup(t);f.database.schemaReady=false;assert.equal((await f.request(f.root+'/applications',{method:'POST',body:{category:'pwd'}})).status,503);assert.equal(f.database.state.applications.length,0);
    const disabled=await setup(t,{enabled:false});assert.equal((await disabled.request(disabled.root+'/me')).status,503);
});
test('Registration category row and account insertion are atomic and never approved',async()=>{
    for(const category of ['regular','student','senior','pwd']) {
        const saved=[],connection={async beginTransaction(){},async execute(sql,args){saved.push({sql,args});return [{insertId:7}];},async commit(){saved.push('commit');},async rollback(){saved.push('rollback');},release(){}};
        assert.equal(await registerPassenger({getConnection:async()=>connection},{name:'Synthetic',email:'one@synthetic.test',passwordHash:'test-hash',category}),7);
        assert.equal(saved[0].args[3],'passenger');assert.deepEqual(saved[1].args,[7,category]);assert.ok(!saved.some(item=>item.sql?.includes('eligibility_applications')));assert.equal(saved.at(-1),'commit');
        connection.execute=async sql=>{if(sql.includes('passenger_eligibility'))throw new Error('Synthetic schema failure');return [{insertId:8}];};
        await assert.rejects(registerPassenger({getConnection:async()=>connection},{name:'Synthetic',email:'one@synthetic.test',passwordHash:'test-hash',category}));assert.equal(saved.at(-1),'rollback');
    }
});
