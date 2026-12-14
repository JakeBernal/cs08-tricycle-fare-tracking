// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// Loopback HTTP, SQL doubles and provider doubles only; no .env or real DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import jwt from 'jsonwebtoken';
import { blobDatabase } from './helpers/blobDatabase.js';
import { fareEligibility } from '../src/services/fareEligibility.js';
import { calculateFare } from '../src/services/fareService.js';
import { protectFareSave } from '../src/middleware/saveProtection.js';

Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_USER:'offline_only',DB_PASSWORD:'offline_only',DB_NAME:'trike_v2_test',JWT_SECRET:'offline-batch4-key-'.repeat(4),ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true',NOMINATIM_BASE_URL:'https://provider.invalid',NOMINATIM_USER_AGENT:'TRIKE-offline-tests',OSRM_BASE_URL:'https://routes.invalid'});
const httpFetch=globalThis.fetch;
globalThis.fetch=async input=>{
    const url=new URL(input);
    if(url.pathname.endsWith('/search')){
        const origin=url.searchParams.get('q')==='Origin A';
        return Response.json([{display_name:origin?'Origin A':'Destination B',lat:origin?'16':'16.01',lon:origin?'120':'120.01'}]);
    }
    if(url.pathname.includes('/route/v1/driving/'))return Response.json({code:'Ok',routes:[{distance:5354,duration:528,geometry:{type:'LineString',coordinates:[[120,16],[120.01,16.01]]}}]});
    throw new Error('Unexpected provider request');
};
const {default:pool}=await import('../src/db/pool.js');
const noDatabase=async()=>{throw new Error('No real database allowed');};pool.execute=pool.query=pool.getConnection=noDatabase;
const {default:events}=await import('../src/utils/eventBus.js');events.removeAllListeners('activity');
const {createFare,getFare}=await import('../src/controllers/fareController.js');
const {calculateRoute}=await import('../src/controllers/routeController.js');
const {default:routeRouter}=await import('../src/routes/routeRoutes.js');
const {default:fareRouter}=await import('../src/routes/fareRoutes.js');
const {errorHandler}=await import('../src/middleware/errorHandler.js');
const user={id:1,role:'passenger'};
const input={origin:'Origin A',destination:'Destination B'};
const settings={id:9,base_fare:'15.00',included_km:'1.000',rate_per_km:'5.00',minimum_fare:'10.00',student_discount:'20.00',senior_discount:'25.00',pwd_discount:'30.00'};
const response=()=>({statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}});
function setup(){
    const db=blobDatabase(),base=db.execute;db.state.routes=[];
    Object.assign(db.state.users[0],{name:'Maria Santos',email:'maria@valid.test'});
    db.execute=async(sql,args=[])=>{
        const text=sql.replace(/\s+/g,' ').trim();
        if(text.startsWith('SELECT id, name, email, role'))return[[{...db.state.users.find(row=>row.id===args[0])}]];
        if(text.startsWith('SELECT p.user_id')){
            db.queries.push(text);
            const profile=db.state.profiles.find(row=>row.user_id===args[0]);
            const application=db.state.applications.find(row=>row.id===profile?.active_application_id&&row.user_id===args[0]);
            return[[{...db.state.activations.find(row=>row.user_id===args[0]),...application}]];
        }
        if(text.startsWith('SELECT * FROM fare_settings'))return[[{...settings}]];
        if(text.startsWith('INSERT INTO route_history')){const id=db.state.routes.length+100;db.state.routes.push({id,user_id:args[0],origin_name:args[1],destination_name:args[2],distance_km:args[7]});return[{insertId:id}];}
        if(text.startsWith('INSERT INTO fare_calculations')){
            const fields=['user_id','route_id','fare_setting_id','discount_type','base_fare','additional_charge','subtotal','discount_amount','minimum_fare_applied','total_fare'];
            const id=db.state.fares.length+100;db.state.fares.push({id,...Object.fromEntries(fields.map((field,index)=>[field,args[index]]))});return[{insertId:id}];
        }
        if(text.startsWith('SELECT f.*')){
            const rows=db.state.fares.filter(row=>row.id===args[0]&&(args.length<2||row.user_id===args[1]));
            return[rows.map(row=>({...db.state.routes.find(route=>route.id===row.route_id),...row}))];
        }
        return base(sql,args);
    };
    pool.execute=db.execute;pool.getConnection=db.getConnection;
    return db;
}
function approval(db,category='student',changes={}){
    db.state.profiles=[{user_id:1,active_application_id:10}];
    db.state.applications=[{id:10,user_id:1,category,status:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString(),...changes}];
}
async function invoke(handler,req){const res=response();await handler(req,res,error=>{throw error;});return res;}
test.after(async()=>{globalThis.fetch=httpFetch;await pool.end();});

test('only current owned approved eligibility grants one discount; dates, missing rows and invalid states fail closed',async()=>{
    const db=setup();
    assert.deepEqual(await fareEligibility(db,null,{enabled:true}),{discountType:'none',source:'guest_estimate'});
    for(const status of ['draft','submitted','rejected','withdrawn','revoked','superseded']){
        approval(db,'student',{status});assert.equal((await fareEligibility(db,user,{enabled:true})).discountType,'none');
    }
    for(const changes of [{user_id:2},{valid_until:new Date(Date.now()-1).toISOString()},{valid_from:new Date(Date.now()+60000).toISOString()},{valid_until:'invalid'},{category:'admin'}]){
        approval(db,'pwd',changes);assert.equal((await fareEligibility(db,user,{enabled:true})).discountType,'none');
    }
    db.state.profiles=[];assert.equal((await fareEligibility(db,user,{enabled:true})).discountType,'none');
    for(const category of ['student','pwd','senior']){approval(db,category);assert.equal((await fareEligibility(db,user,{enabled:true})).discountType,category);}
    assert.equal((await fareEligibility(db,{id:3,role:'admin'},{enabled:true})).discountType,'none');
    assert.equal((await fareEligibility(db,user,{enabled:false})).discountType,'none');
    db.state.activations=[{user_id:1,verification_required:1}];approval(db,'student',{status:'rejected'});
    await assert.rejects(fareEligibility(db,user,{enabled:true}),error=>error.statusCode===403&&error.code==='ACCOUNT_VERIFICATION_REQUIRED');
});

test('preview uses approved category regardless of client fields; guest estimates are explicitly unverified',async()=>{
    const db=setup();approval(db,'pwd');
    const body={...input,discount_type:'student',passenger_category:'senior',discount_rate:100,discount_amount:9999,activation:{status:'active'}};
    const result=await invoke(calculateRoute,{body,user});
    assert.equal(result.body.discount_source,'verified_passenger');assert.deepEqual(result.body.fare,calculateFare(5.354,settings,'pwd'));
    const guest=await invoke(calculateRoute,{body});assert.equal(guest.body.discount_source,'guest_estimate');assert.equal(guest.body.fare.discount_type,'student');
    db.state.profiles=[];const regular=await invoke(calculateRoute,{body,user});assert.equal(regular.body.fare.discount_type,'none');assert.equal(regular.body.fare.discount_amount,0);
    await assert.rejects(invoke(calculateRoute,{body:{...input,discount_type:['student','pwd']},user}),error=>error.statusCode===400);
});

test('save stores actual server category and monetary snapshot, preserves formula, and historical values survive changed eligibility/settings',async()=>{
    const db=setup();
    for(const category of ['student','senior','pwd']){
        approval(db,category);
        const result=await invoke(createFare,{user,body:{...input,discount_type:'none',user_id:2,role:'admin',total_fare:0,discount_rate:100,passenger_category:'pwd'}});
        assert.equal(result.statusCode,201);assert.equal(result.body.discount_source,'verified_passenger');
        const expected=calculateFare(5.354,settings,category);const saved=db.state.fares.at(-1);
        for(const field of ['discount_type','base_fare','additional_charge','subtotal','discount_amount','minimum_fare_applied','total_fare'])assert.equal(saved[field],expected[field],field);
        assert.equal(saved.user_id,1);
        const snapshot=structuredClone(saved);db.state.applications[0].status='revoked';
        const oldRate=settings[category+'_discount'];settings[category+'_discount']='99.00';
        try{const historical=await invoke(getFare,{user,params:{id:String(saved.id)}});assert.equal(historical.body.fare.total_fare,snapshot.total_fare);assert.equal(historical.body.fare.discount_amount,snapshot.discount_amount);}
        finally{settings[category+'_discount']=oldRate;}
    }
    const accountLock=db.queries.findIndex(sql=>sql.startsWith('SELECT id, role FROM users WHERE id IN'));
    const eligibilityLock=db.queries.findIndex(sql=>sql.startsWith('SELECT p.user_id'));
    assert.ok(accountLock>=0&&eligibilityLock>accountLock);assert.match(db.queries[eligibilityLock],/FOR UPDATE$/);
    db.state.profiles=[];
    const regular=await invoke(createFare,{user,body:{...input,discount_type:'pwd'}});assert.equal(regular.body.fare.discount_type,'none');assert.equal(regular.body.fare.discount_amount,0);
    await assert.rejects(invoke(getFare,{user:{id:2,role:'passenger'},params:{id:String(regular.body.fare_id)}}),error=>error.statusCode===404);
});

test('automatic save preserves the minimum-fare adjustment after the configured discount and existing rounding',async()=>{
    const db=setup();approval(db,'pwd');const minimum=settings.minimum_fare;settings.minimum_fare='50.00';
    try{
        const result=await invoke(createFare,{user,body:{...input,discount_type:'senior'}}),expected=calculateFare(5.354,settings,'pwd');
        assert.equal(result.body.fare.total_fare,50);assert.equal(result.body.fare.minimum_fare_applied,true);assert.equal(result.body.fare.discount_amount,expected.discount_amount);
        assert.ok(expected.discounted_fare<50);assert.equal(db.state.fares.at(-1).total_fare,50);
    }finally{settings.minimum_fare=minimum;}
});

test('save rechecks revocation after provider work, rolls back failures and evaluates validity after locks are acquired',async()=>{
    const db=setup();approval(db,'student');db.state.activations=[{user_id:1,verification_required:1}];
    const connection=db.getConnection;
    pool.getConnection=async()=>{db.state.applications[0].status='revoked';return connection();};
    const count=db.state.fares.length;
    await assert.rejects(invoke(createFare,{user:{...user,activation:{status:'active'}},body:input}),error=>error.statusCode===403);
    assert.equal(db.state.fares.length,count);assert.equal(db.state.routes.length,0);assert.equal(db.commits,0);
    let time=1000;
    const locked={async execute(sql){if(sql.startsWith('SELECT id, role')){time=3000;return[[user]];}return[[{category:'pwd',status:'approved',valid_from:'1970-01-01T00:00:00Z',valid_until:'1970-01-01T00:00:02Z'}]];}};
    assert.equal((await fareEligibility(locked,user,{enabled:true,lock:true,now:()=>time})).discountType,'none');
    pool.getConnection=connection;approval(db,'pwd');
    const execute=db.execute;db.execute=async(sql,args)=>{if(sql.includes('INSERT INTO activity_logs'))throw new Error('offline audit failure');return execute(sql,args);};
    await assert.rejects(invoke(createFare,{user,body:input}),/offline audit failure/);assert.equal(db.state.fares.length,count);assert.equal(db.state.routes.length,0);
});

test('HTTP authentication rejects forged eligibility and invalid tokens, enforces pending access and keeps public guest preview',async t=>{
    const db=setup(),app=express();app.use(express.json());app.use('/api/routes',routeRouter);app.use('/api/fares',fareRouter);app.use(errorHandler);
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
    const base='http://127.0.0.1:'+server.address().port;
    const token=jwt.sign({id:1,role:'admin',passenger_category:'pwd',eligibility:{status:'approved'},activation:{status:'active'}},process.env.JWT_SECRET,{expiresIn:'1h'});
    async function request(path,{authorization,body={...input,discount_type:'pwd'},method='POST'}={}){
        const res=await httpFetch(base+path,{method,headers:{'Content-Type':'application/json',...(authorization!==undefined?{Authorization:authorization}:{})},body:method==='POST'?JSON.stringify(body):undefined});return{status:res.status,body:await res.json()};
    }
    assert.equal((await request('/api/routes/calculate')).body.discount_source,'guest_estimate');
    for(const authorization of ['invalid','Bearer invalid',''])assert.equal((await request('/api/routes/calculate',{authorization})).status,401);
    const regular=await request('/api/routes/calculate',{authorization:'Bearer '+token});assert.equal(regular.status,200);assert.equal(regular.body.fare.discount_type,'none');
    assert.equal((await request('/api/fares')).status,401);
    db.state.activations=[{user_id:1,verification_required:1}];
    for(const [path,method]of [['/api/fares','POST'],['/api/fares','GET'],['/api/routes','GET'],['/api/routes/calculate','POST']])assert.equal((await request(path,{method,authorization:'Bearer '+token})).status,403);
    approval(db,'senior');
    const approved=await request('/api/routes/calculate',{authorization:'Bearer '+token});assert.equal(approved.body.fare.discount_type,'senior');
    const saved=await request('/api/fares',{authorization:'Bearer '+token});assert.equal(saved.status,201);assert.equal(saved.body.fare.discount_type,'senior');
    const duplicate=await request('/api/fares',{authorization:'Bearer '+token,body:{...input,discount_type:'student'}});assert.equal(duplicate.status,409);
    db.state.applications[0].status='revoked';assert.equal((await request('/api/fares',{authorization:'Bearer '+token,method:'GET'})).body.code,'ACCOUNT_VERIFICATION_REQUIRED');
});

test('duplicate save protection ignores tampered discount selection',async()=>{
    let calls=0;const save=protectFareSave(async(req,res)=>{calls++;res.status(201).json({fare_id:1});});
    for(const discount_type of ['student','pwd','none']){
        const res=response();await save({user,body:{...input,discount_type},get:()=>undefined},res,error=>{throw error;});assert.equal(res.statusCode,calls===1&&discount_type==='student'?201:409);
    }
    assert.equal(calls,1);
});
