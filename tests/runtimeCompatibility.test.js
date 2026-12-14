// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// All writes are in-memory. Real routes/auth/staging wrapper, no .env/network DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import { verifiedRuntimeFixture, parameterTypes } from './helpers/verifiedRuntimeFixture.js';
import { logRuntimeError } from '../src/utils/runtimeError.js';

Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_NAME:'trike_v2_test',DB_USER:'offline_only',DB_PASSWORD:'offline_only',JWT_SECRET:'offline-runtime-compatibility-'.repeat(3),ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true',NOMINATIM_BASE_URL:'https://geo.invalid',NOMINATIM_USER_AGENT:'TRIKE-Offline',OSRM_BASE_URL:'https://route.invalid'});
delete process.env.TRIKE_DEPLOYMENT;
const httpFetch=globalThis.fetch;
globalThis.fetch=async input=>{
    const url=new URL(input);
    if(url.pathname.endsWith('/search')){const start=url.searchParams.get('q').startsWith('Origin');return Response.json([{display_name:start?'Origin A':'Destination B',lat:start?'16':'16.01',lon:start?'120':'120.01'}]);}
    if(url.pathname.includes('/route/v1/driving/'))return Response.json({code:'Ok',routes:[{distance:5354,duration:528,geometry:{type:'LineString',coordinates:[[120,16],[120.01,16.01]]}}]});
    throw new Error('Unexpected external request');
};
const {default:pool}=await import('../src/db/pool.js');
const closePool=pool.end.bind(pool),offline=async()=>{throw new Error('Real database access forbidden');};
pool.query=pool.execute=pool.getConnection=offline;
const {default:events}=await import('../src/utils/eventBus.js');events.removeAllListeners('activity');
const {default:authRoutes}=await import('../src/routes/authRoutes.js');
const {default:userRoutes}=await import('../src/routes/userRoutes.js');
const {default:settingsRoutes}=await import('../src/routes/settingsRoutes.js');
const {default:adminRoutes}=await import('../src/routes/adminRoutes.js');
const {default:fareRoutes}=await import('../src/routes/fareRoutes.js');
const {default:routeRoutes}=await import('../src/routes/routeRoutes.js');
const {createEligibilityRouters}=await import('../src/routes/eligibilityRoutes.js');
const {authenticate}=await import('../src/middleware/auth.js');
const {errorHandler}=await import('../src/middleware/errorHandler.js');
const {checkDatabaseConnection}=await import('../src/db/healthCheck.js');
const future=days=>new Date(Date.now()+days*86400000).toISOString();
const body={origin:'Origin A',destination:'Destination B',discount_type:'pwd',total_fare:0,user_id:102};
const rules={base_fare:16,included_km:1,rate_per_km:5,minimum_fare:10,student_discount:20,senior_discount:20,pwd_discount:20};

async function setup(t){
    const f=verifiedRuntimeFixture();pool.query=undefined;pool.execute=f.database.execute;pool.getConnection=f.database.getConnection;
    f.image=await sharp({create:{width:8,height:8,channels:3,background:'#50356d'}}).png().toBuffer();
    f.config.syntheticHashes=[createHash('sha256').update(f.image).digest('hex')];
    const app=express();app.use(express.json());app.use((req,res,next)=>{req.requestId='00000000-0000-4000-8000-000000000001';next();});
    app.use('/api/auth',authRoutes);app.use('/api/users',userRoutes);app.use('/api/settings',settingsRoutes);app.use('/api/admin',adminRoutes);app.use('/api/fares',fareRoutes);app.use('/api/routes',routeRoutes);
    const routers=createEligibilityRouters({database:f.database,authenticate,getConfig:()=>f.config});
    app.use('/api/eligibility',routers.passenger);app.use('/api/admin/eligibility',routers.admin);app.use(errorHandler);
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
    f.request=async(path,{user=103,method='GET',body,revision,headers={},raw}={})=>{
        const token=user?jwt.sign({id:user,role:'admin',activation:{status:'active'}},process.env.JWT_SECRET,{expiresIn:'1h'}):null;
        const res=await httpFetch('http://127.0.0.1:'+server.address().port+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(revision?{'If-Match':'"'+revision+'"'}:{}),...headers},body:raw??(body?JSON.stringify(body):undefined)});
        return{status:res.status,headers:res.headers,data:res.headers.get('content-type')?.includes('application/json')?await res.json():Buffer.from(await res.arrayBuffer())};
    };
    f.draft=async(user=101)=>{
        const result=await f.request('/api/eligibility/applications',{user,method:'POST',body:{category:'student',enrollment_ends_at:future(3)}});assert.equal(result.status,201,JSON.stringify(result.data));return result.data.application;
    };
    f.submit=async(user=101)=>{
        const app=await f.draft(user);
        const upload=await f.request('/api/eligibility/applications/'+app.id+'/documents',{user,method:'POST',revision:app.revision,raw:f.image,headers:{'Content-Type':'image/png','X-Document-Name':'synthetic.png','X-Synthetic-Evidence':'true'}});assert.equal(upload.status,201,JSON.stringify(upload.data));
        const result=await f.request('/api/eligibility/applications/'+app.id+'/submit',{user,method:'POST',revision:upload.data.document.revision});assert.equal(result.status,200,JSON.stringify(result.data));return{...result.data.application,documentId:upload.data.document.id};
    };
    return f;
}

test('registered users API supports the actual verified pool interface without exposing password hashes',async t=>{
    const f=await setup(t),result=await f.request('/api/users');assert.equal(result.status,200);assert.equal(result.data.total,4);assert.doesNotMatch(JSON.stringify(result.data),/password_hash/);
    assert.equal((await f.request('/api/users',{user:101})).status,403);assert.equal((await f.request('/api/users',{user:null})).status,401);
});
test('public fare settings API supports verified execute and retains numeric fields/ETag',async t=>{
    const f=await setup(t),result=await f.request('/api/settings/fares',{user:null});assert.equal(result.status,200);assert.equal(result.headers.get('etag'),'"9"');assert.equal(result.data.settings.base_fare,15);
});
test('reviewer queue and passenger application history avoid the TiDB DOUBLE pagination boundary',async t=>{
    assert.deepEqual(parameterTypes([103,10,0]),[5,5,5]);
    const f=await setup(t);await f.draft();
    for(const [user,path]of [[103,'/api/admin/eligibility/applications'],[101,'/api/eligibility/applications']]){
        const result=await f.request(path+'?page=1&page_size=1&category=student&status=draft',{user});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.total,1);assert.equal(result.data.applications.length,1);
        const empty=await f.request(path+'?page=2&page_size=1',{user});assert.equal(empty.status,200);assert.deepEqual(empty.data.applications,[]);
        assert.equal((await f.request(path+'?page=1%20OR%201=1',{user})).status,400);
        for(const query of ['page=0','page=1.5','page=1000001','page_size=21','page_size=1%20UNION%20SELECT','category=admin','status=unknown'])assert.equal((await f.request(path+'?'+query,{user})).status,400,query);
        const maximum=await f.request(path+'?page=1000000&page_size=20',{user});assert.equal(maximum.status,200);assert.deepEqual(maximum.data.applications,[]);
    }
    assert.equal((await f.request('/api/admin/eligibility/applications',{user:104})).status,403);
});
test('native checked-out connections retain settings transactions, history versions, audit and stale-write rejection',async t=>{
    const f=await setup(t);
    assert.equal((await checkDatabaseConnection()).database,'trike_v2_staging');
    const result=await f.request('/api/settings/fares',{method:'PUT',body:rules,headers:{'If-Match':'"9"'}});assert.equal(result.status,200);assert.equal(result.data.settings.id,10);assert.equal(f.state.settings[0].is_active,0);assert.equal(f.state.activity_logs.at(-1).action,'FARE_SETTINGS_UPDATED');
    assert.equal((await f.request('/api/settings/fares',{method:'PUT',body:rules,headers:{'If-Match':'"9"'}})).status,409);
    assert.equal((await f.request('/api/settings/fares',{user:101,method:'PUT',body:rules})).status,403);
    const ids=new Set(f.calls.filter(call=>/fare_settings/.test(call.sql)&&call.transaction).map(call=>call.id));assert.equal(ids.size,2);
    assert.ok(f.calls.some(call=>call.protocol==='query'&&call.transaction));assert.ok(f.counts.commits>=1&&f.counts.rollbacks>=1);assert.equal(f.counts.checkouts,f.counts.releases);
});
test('registration/login, limited activation, document preview/review, discounts and histories work together through the verified wrapper',async t=>{
    const f=await setup(t);
    for(const category of ['regular']){
        const result=await f.request('/api/auth/register',{user:null,method:'POST',body:{name:'Ordinary Passenger',email:category+'@valid.test',password:'offline-test-password',passenger_category:category,role:'admin',declaration_accepted:true}});assert.equal(result.status,201);assert.equal(result.data.user.role,'passenger');
        const id=result.data.user.id;
        const login=await f.request('/api/auth/login',{user:null,method:'POST',body:{email:category+'@valid.test',password:'offline-test-password'}});assert.equal(login.status,200);assert.equal(login.data.user.activation.status,category==='regular'?'active':'pending_verification');
        assert.equal((await f.request('/api/users/'+id,{user:id})).status,200);
        if(category!=='regular')assert.equal((await f.request('/api/fares',{user:id})).status,403);
    }
    const app=await f.submit(),root='/api/admin/eligibility/applications/'+app.id;
    const document='/api/eligibility/documents/'+app.documentId+'/content';
    const preview=await f.request(document);assert.equal(preview.status,200);assert.equal(preview.headers.get('cache-control'),'private, no-store');assert.ok(preview.data.length>0);
    assert.equal((await f.request(document,{user:104})).status,403);assert.equal((await f.request(document,{user:102})).status,403);
    assert.equal((await f.request(root+'/decision',{method:'POST',revision:app.revision,body:{decision:'rejected',reason:'Correct the synthetic fixture.'}})).status,200);
    const retry=await f.submit();assert.equal(f.state.applications.at(-1).previous_application_id,app.id);
    const approved=await f.request('/api/admin/eligibility/applications/'+retry.id+'/decision',{method:'POST',revision:retry.revision,body:{decision:'approved',valid_from:future(-1),valid_until:future(1)}});assert.equal(approved.status,200);
    const detail=await f.request('/api/admin/eligibility/applications/'+retry.id);assert.equal(detail.status,200);assert.doesNotMatch(JSON.stringify(detail.data),/storage_key|sha256|payload|password_hash/);
    const calculation=await f.request('/api/routes/calculate',{user:101,method:'POST',body});assert.equal(calculation.status,200);assert.equal(calculation.data.fare.discount_type,'student');
    const saved=await f.request('/api/fares',{user:101,method:'POST',body});assert.equal(saved.status,201);assert.equal(saved.data.fare.discount_type,'student');
    for(const user of [101,103])for(const path of ['/api/fares','/api/routes'])assert.equal((await f.request(path,{user})).status,200);
    assert.equal((await f.request('/api/fares/'+saved.data.fare_id,{user:102})).status,404);
    const overview=await f.request('/api/admin/dashboard');assert.equal(overview.status,200);assert.equal(overview.data.stats.totalCalculations,1);assert.ok(overview.data.activityLogs.length);
    assert.equal((await f.request('/api/admin/eligibility/applications/'+retry.id+'/revoke',{method:'POST',revision:approved.data.application.revision,body:{reason:'Synthetic revocation.'}})).status,200);
    assert.equal((await f.request('/api/routes/calculate',{user:101,method:'POST',body})).data.fare.discount_type,'none');
    assert.equal((await f.request('/api/fares/'+saved.data.fare_id,{user:101})).data.fare.discount_type,'student');
    const guest=await f.request('/api/routes/calculate',{user:null,method:'POST',body});assert.equal(guest.data.discount_source,'guest_estimate');
    assert.equal((await f.request('/api/fares/'+saved.data.fare_id,{user:101,method:'DELETE'})).status,200);assert.equal(f.state.routes.length,1);
    assert.equal(f.counts.checkouts,f.counts.releases);assert.equal(f.counts.guards,f.counts.checkouts);
});
test('verified connections fail closed and transactional failures roll back without logging private errors',async t=>{
    const f=await setup(t),logs=[],original=console.error;console.error=(...args)=>logs.push(args.join(' '));t.after(()=>{console.error=original;});
    f.fail={match:/INSERT INTO activity_logs/,error:Object.assign(new Error('private-passenger@example.test token=private-marker'),{code:'ER_LOCK_DEADLOCK',errno:1213,sqlState:'40001'})};
    assert.equal((await f.request('/api/settings/fares',{method:'PUT',body:rules,headers:{'If-Match':'"9"'}})).status,500);assert.equal(f.state.settings.length,1);assert.equal(f.state.settings[0].is_active,1);
    f.fail={match:/SELECT COUNT\(\*\) AS total FROM eligibility_applications/,error:Object.assign(new Error('private-marker'),{code:'ER_BAD_FIELD_ERROR',errno:1054,sqlState:'42S22'})};
    assert.equal((await f.request('/api/admin/eligibility/applications')).status,503);
    assert.match(logs.join(' '),/ER_BAD_FIELD_ERROR/);assert.doesNotMatch(logs.join(' '),/private-marker|private-passenger|token=/);
    f.fail=null;f.failGuard=true;assert.equal((await f.request('/api/users')).status,500);assert.equal(f.counts.checkouts,f.counts.releases);
});
test('checked-out transaction is discarded when rollback fails, without bypassing staging validation',async t=>{
    const f=await setup(t),original=console.error;console.error=()=>{};t.after(()=>{console.error=original;});
    f.fail={match:/INSERT INTO activity_logs/,error:Object.assign(new Error('offline audit failure'),{code:'ER_LOCK_DEADLOCK'})};f.failRollback=true;
    const result=await f.request('/api/settings/fares',{method:'PUT',body:rules,headers:{'If-Match':'"9"'}});assert.equal(result.status,500);
    assert.equal(f.counts.destroyed,1);assert.ok(f.counts.rollbacks>=1);assert.equal(f.counts.checkouts,f.counts.releases+f.counts.destroyed);assert.equal(f.counts.guards,f.counts.checkouts);
});
test('sanitized diagnostics retain only allowed codes, states, operations and server request IDs',()=>{
    const logs=[],original=console.error;console.error=value=>logs.push(JSON.parse(value));
    try{
        const privateError=Object.assign(new TypeError('private-message'),{code:'ER_WRONG_ARGUMENTS',errno:1210,sqlState:'HY000',sql:'private SQL',sqlMessage:'private-value',cause:{token:'private-token'}});
        logRuntimeError(privateError,{operation:'eligibility.request',requestId:'00000000-0000-4000-8000-000000000001'});
        logRuntimeError({name:'private-name',code:'private-code',errno:Infinity,sqlState:'PII12'},{operation:'private-operation',requestId:'private-id'});
        assert.equal(logs[0].kind,'TypeError');assert.equal(logs[0].code,'ER_WRONG_ARGUMENTS');assert.equal(logs[0].errno,1210);assert.equal(logs[0].sql_state,'HY000');assert.ok(logs[0].request_id);
        assert.equal(logs[1].code,'UNKNOWN');assert.equal(logs[1].request_id,null);assert.equal(logs[1].sql_state,null);assert.doesNotMatch(JSON.stringify(logs),/private-|token|sqlMessage/);
    }finally{console.error=original;}
});
test('runtime entry points never call the unsupported pool/database query API',async()=>{
    for(const directory of ['controllers','services','routes','middleware','utils']){
        const root=new URL('../src/'+directory+'/',import.meta.url);
        for(const name of (await readdir(root)).filter(name=>name.endsWith('.js')))assert.doesNotMatch(await readFile(new URL(name,root),'utf8'),/\b(?:pool|database)\s*\.\s*query\s*\(/,directory+'/'+name);
    }
});
test.after(async()=>{globalThis.fetch=httpFetch;await closePool();});
