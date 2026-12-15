// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {publicDemoDocuments} from '../src/services/demoDocuments.js';
import {createDatabasePrivateStore} from '../src/services/databaseDocumentStorage.js';
import {publicEligibilityConfig} from '../src/config/eligibility.js';
import {portalHarness,closePortalPool} from './helpers/portalHarness.js';
test.after(closePortalPool);
const bytesFor=sample=>readFile(new URL('../public'+sample.url,import.meta.url));
const sampleFor=type=>publicDemoDocuments.find(sample=>sample.document_type===type);
test('reviewed catalog extends input fingerprints with 18 fixed fictional images; arbitrary, edited and wrong-type images fail',async()=>{
    const strict=createDatabasePrivateStore({allowedInputHashes:['0'.repeat(64)]});
    const demo=createDatabasePrivateStore({allowedInputHashes:['0'.repeat(64)],allowDemoSamples:true});
    assert.equal(publicDemoDocuments.length,18);assert.equal(new Set(publicDemoDocuments.map(sample=>sample.document_type)).size,6);
    assert.doesNotMatch(JSON.stringify(publicDemoDocuments),/sha256|storage_key|token|email/);
    const hashes=new Set();
    for(const sample of publicDemoDocuments){
        const bytes=await bytesFor(sample),input={bytes,filename:sample.id+'.png',mimeType:'image/png',synthetic:true,documentType:sample.document_type};
        hashes.add(createHash('sha256').update(bytes).digest('hex'));
        assert.ok(bytes.length<=524288);const normalized=await demo.prepare(input);assert.equal(normalized.width,960);assert.equal(normalized.height,640);
        await assert.rejects(strict.prepare(input),/sample document library/);
    }
    assert.equal(hashes.size,18);
    const sample=sampleFor('pwd_id'),bytes=await bytesFor(sample),input={bytes,filename:'sample.png',mimeType:'image/png',synthetic:true,documentType:'pwd_id'};
    for(const change of [{synthetic:false},{documentType:'senior_id'},{documentType:null},{mimeType:'image/jpeg'}])await assert.rejects(demo.prepare({...input,...change}));
    const edited=Buffer.from(bytes);edited[edited.length-1]^=1;
    await assert.rejects(demo.prepare({...input,bytes:edited}),/edited samples/);
    const reencoded=await sharp(bytes).jpeg().toBuffer();await assert.rejects(demo.prepare({...input,bytes:reencoded,filename:'sample.jpg',mimeType:'image/jpeg'}),/sample document library/);
    const arbitrary=await sharp({create:{width:20,height:20,channels:3,background:'white'}}).png().toBuffer();await assert.rejects(demo.prepare({...input,bytes:arbitrary}),/Real identification documents/);
    const config={enabled:true,staging:false,provider:'local'};assert.deepEqual(publicEligibilityConfig(config).sampleDocuments,[]);
});
test('all four categories complete signup; each special category rejects, resubmits, previews, approves, activates and saves verified discounts through the actual wrapper',async t=>{
    const f=await portalHarness();t.after(f.close);
    const date=new Date(Date.now()+30*86400000+8*3600000).toISOString().slice(0,10);
    const config=await f.request('/api/eligibility/config',{user:null});assert.equal(config.status,200);assert.equal(config.data.sampleDocuments.length,18);
    for(const category of ['regular','student','pwd','senior']){
        const body=f.registration(category,category+'-library@valid.test');
        let sample,bytes;
        if(category!=='regular'){
            sample=sampleFor({student:'school_id',pwd:'pwd_id',senior:'senior_id'}[category]);bytes=await bytesFor(sample);
            const publicSample=await f.request(sample.url,{user:null});assert.equal(publicSample.status,200);assert.deepEqual(publicSample.data,bytes);
            body.name=sample.persona;body.evidence={...body.evidence,document_type:sample.document_type,data:bytes.toString('base64'),enrollment_ends_at:category==='student'?date:undefined};
        }
        const result=await f.request('/api/auth/register',{user:null,method:'POST',body});assert.equal(result.status,201,JSON.stringify(result.data));const user=result.data.user.id;
        assert.equal(result.data.user.role,'passenger');
        const login=await f.request('/api/auth/login',{user:null,method:'POST',body:{email:body.email,password:body.password}});assert.equal(login.status,200);
        if(category==='regular'){
            assert.equal(result.data.activation.status,'active');assert.equal(f.state.applications.filter(app=>app.user_id===user).length,0);
            const fare=await f.request('/api/fares',{user,method:'POST',body:{origin:'Origin A',destination:'Destination B',discount_type:'pwd'}});assert.equal(fare.status,201);assert.equal(fare.data.fare.discount_type,'none');continue;
        }
        assert.equal(result.data.activation.status,'pending_verification');assert.equal((await f.request('/api/fares',{user})).status,403);
        const queue=await f.request('/api/admin/eligibility/applications?'+new URLSearchParams({q:body.email,status:'submitted'}));assert.equal(queue.status,200);assert.equal(queue.data.total,1);
        let app=queue.data.applications[0];assert.deepEqual(app.document_types,[sample.document_type]);assert.equal(app.passenger.name,body.name);assert.equal(app.passenger.email,body.email);assert.match(app.submitted_at,/Z$/);
        const decide=(id,revision,decision,extra={})=>f.request('/api/admin/eligibility/applications/'+id+'/decision',{method:'POST',headers:{'If-Match':'"'+revision+'"'},body:{decision,...extra}});
        assert.equal((await decide(app.id,app.revision,'rejected',{reason:'Please resubmit the fictional sample for review.'})).status,200);
        const owner=await f.request('/api/eligibility/applications/'+app.id,{user});assert.match(owner.data.application.decision_reason,/resubmit/);
        const draft=await f.request('/api/eligibility/applications',{user,method:'POST',body:{category,enrollment_ends_at:category==='student'?date:null}});assert.equal(draft.status,201,JSON.stringify(draft.data));
        const previousId=app.id;app=draft.data.application;
        if(category==='student'){
            const wrong=sampleFor('pwd_id');const denied=await f.request('/api/eligibility/applications/'+app.id+'/documents',{user,method:'POST',raw:await bytesFor(wrong),headers:{'Content-Type':'image/png','X-Document-Name':'wrong.png','X-Synthetic-Evidence':'true','X-Document-Type':'pwd_id','If-Match':'"'+app.revision+'"'}});
            assert.equal(denied.status,400);assert.equal(f.state.documents.filter(doc=>doc.application_id===app.id).length,0);
        }
        const replacement=sampleFor(category==='student'?'school_registration':category==='senior'?'government_dob_id':'pwd_id'),replacementBytes=await bytesFor(replacement);
        const uploaded=await f.request('/api/eligibility/applications/'+app.id+'/documents',{user,method:'POST',raw:replacementBytes,headers:{'Content-Type':'image/png','X-Document-Name':replacement.id+'.png','X-Synthetic-Evidence':'true','X-Document-Type':replacement.document_type,'If-Match':'"'+app.revision+'"'}});assert.equal(uploaded.status,201,JSON.stringify(uploaded.data));
        const previewPath='/api/eligibility/documents/'+uploaded.data.document.id+'/content';
        for(const actor of [user,103]){const preview=await f.request(previewPath,{user:actor});assert.equal(preview.status,200);assert.equal(preview.headers.get('cache-control'),'private, no-store');}
        for(const actor of [101,104,null])assert.ok([401,403].includes((await f.request(previewPath,{user:actor})).status));
        const submitted=await f.request('/api/eligibility/applications/'+app.id+'/submit',{user,method:'POST',headers:{'If-Match':'"'+uploaded.data.document.revision+'"'}});assert.equal(submitted.status,200);app=submitted.data.application;
        const full=await f.request('/api/admin/eligibility/applications/'+app.id);assert.equal(full.data.application.previous_application_id,previousId);assert.equal(full.data.documents[0].document_type,replacement.document_type);
        assert.doesNotMatch(JSON.stringify(full.data),/storage_key|sha256|payload|password_hash/);
        const approved=await decide(app.id,app.revision,'approved',{valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()});assert.equal(approved.status,200,JSON.stringify(approved.data));
        assert.equal((await f.request('/api/users/'+user,{user})).data.user.activation.status,'active');
        const saved=await f.request('/api/fares',{user,method:'POST',body:{origin:'Origin A',destination:'Destination B',discount_type:'none',total_fare:0}});assert.equal(saved.status,201);assert.equal(saved.data.fare.discount_type,category);assert.equal(saved.data.discount_source,'verified_passenger');
        const history=await f.request('/api/fares',{user});assert.equal(history.status,200);assert.equal(history.data.fares[0].discount_type,category);
        const revoked=await f.request('/api/admin/eligibility/applications/'+app.id+'/revoke',{method:'POST',headers:{'If-Match':'"'+approved.data.application.revision+'"'},body:{reason:'Fictional demonstration approval revoked.'}});assert.equal(revoked.status,200);assert.equal((await f.request('/api/fares',{user})).status,403);
    }
    const wrongRegistration=f.registration('student','wrong-sample@valid.test');wrongRegistration.evidence.data=(await bytesFor(sampleFor('pwd_id'))).toString('base64');
    assert.equal((await f.request('/api/auth/register',{user:null,method:'POST',body:wrongRegistration})).status,400);assert.equal(f.state.users.length,8);
    for(const path of ['/api/admin/dashboard','/api/admin/summary','/api/admin/accounts','/api/admin/activities','/api/settings/fares','/api/fares','/api/routes'])assert.equal((await f.request(path)).status,200,path);
    assert.equal(f.database.query,undefined);assert.equal(f.counts.guards,f.counts.checkouts);assert.equal(f.counts.checkouts,f.counts.releases);
});
test('storage-full responses stay actionable and uploads fail atomically without increasing quotas',async t=>{
    const f=await portalHarness();t.after(f.close);f.state.quota.payload_count=200;
    const draft=await f.request('/api/eligibility/applications',{user:101,method:'POST',body:{category:'pwd'}});assert.equal(draft.status,201);
    const sample=sampleFor('pwd_id'),app=draft.data.application;
    const result=await f.request('/api/eligibility/applications/'+app.id+'/documents',{user:101,method:'POST',raw:await bytesFor(sample),headers:{'Content-Type':'image/png','X-Document-Name':'sample.png','X-Synthetic-Evidence':'true','X-Document-Type':'pwd_id','If-Match':'"'+app.revision+'"'}});
    assert.equal(result.status,413);assert.match(result.data.message,/storage is full.*retention cleanup/);assert.doesNotMatch(result.data.message,/image is too large/);
    assert.equal(f.state.documents.length,0);assert.equal(f.state.payloads.length,0);assert.equal(f.state.quota.payload_count,200);
});
