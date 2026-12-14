// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 9, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { runtimeConfig, blockedDemoIdentity } from '../src/config/security.js';
import { createRateLimit, createConcurrencyLimit } from '../src/middleware/rateLimit.js';
import { protectFareSave } from '../src/middleware/saveProtection.js';
import { retryDelay } from '../src/utils/providerBackoff.js';
import { createProviderQueue } from '../src/utils/providerQueue.js';
import { createNominatimService } from '../src/services/nominatimService.js';
import { createOSRMService } from '../src/services/osrmService.js';

// Isolated worker configuration only. Never load .env or connect to an existing database.
Object.assign(process.env, { NODE_ENV:'test', DB_HOST:'127.0.0.1', DB_PORT:'3306',
    DB_USER:'offline_only', DB_PASSWORD:'offline_only', DB_NAME:'offline_only',
    JWT_SECRET:'offline-security-test-key-'.repeat(3), JWT_EXPIRES_IN:'24h' });
const { default: pool } = await import('../src/db/pool.js');
const noDatabase = async () => { throw new Error('Unexpected database access in offline test.'); };
pool.query = pool.execute = pool.getConnection = noDatabase;
const { default: eventBus } = await import('../src/utils/eventBus.js');
eventBus.removeAllListeners('activity'); // Prevent mock transactions writing local activity files.
const { authenticate } = await import('../src/middleware/auth.js');
const { authorize } = await import('../src/middleware/authorize.js');
const { getFare, deleteFare, createFare } = await import('../src/controllers/fareController.js');
const { listRoutes } = await import('../src/controllers/routeController.js');
const { getUserById } = await import('../src/controllers/userController.js');
const { updateFareSettings } = await import('../src/controllers/settingsController.js');
const { login, register } = await import('../src/controllers/authController.js');
const { default: app } = await import('../src/app.js');
function response(){return {statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};}
const reqSave=(user=1,header)=>({user:{id:user},body:{origin:'Origin A',destination:'Destination B',discount_type:'student'},get:()=>header});
test('Production config fails closed without operator acknowledgements; platform port/host and JWT TTL validate',()=>{
 const env={NODE_ENV:'production',JWT_SECRET:'offline-test-random-material-'.repeat(2),PORT:'4321'};
 assert.throws(()=>runtimeConfig(env),/review/);
 const safe={...env,DEMO_ACCOUNTS_REVIEWED:'true',DEPLOYMENT_MODE:'single-process'};
 assert.equal(runtimeConfig(safe).host,'0.0.0.0');assert.equal(runtimeConfig(safe).port,4321);
 for(const JWT_EXPIRES_IN of ['0s','90000s','24','1y','never']) assert.throws(()=>runtimeConfig({...safe,JWT_EXPIRES_IN}));
 for(const TRUST_PROXY of ['true','1'])assert.throws(()=>runtimeConfig({...safe,TRUST_PROXY}));
 assert.throws(()=>runtimeConfig({...safe,WEB_CONCURRENCY:'2'}));
 assert.throws(()=>runtimeConfig({...safe,JWT_SECRET:'replace_with_a_long_random_secret_string'}));
 assert.equal(blockedDemoIdentity('ADMIN01@example.invalid',true),true);
 assert.equal(blockedDemoIdentity('passenger@valid.test',true),false);
 assert.equal(blockedDemoIdentity('admin01@example.invalid',false),false);
});
test('Rate limits count normalized keys, expire and bound memory without trusting forwarded headers',()=>{
 let time=0,allowed=0;
 const limit=createRateLimit({limit:2,windowMs:1000,maxKeys:1,now:()=>time});
 const req={ip:'test-peer',headers:{'x-forwarded-for':'forged'}};
 limit(req,response(),()=>allowed++);limit(req,response(),()=>allowed++);
 let res=response();limit(req,res,()=>allowed++);assert.equal(res.statusCode,429);assert.equal(res.headers['Retry-After'],'1');
 res=response();limit({ip:'new-peer'},res,()=>allowed++);assert.equal(res.statusCode,429);
 time=1001;limit(req,response(),()=>allowed++);assert.equal(allowed,3);
});
test('Hash concurrency slot remains held until asynchronous controller completes',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const wrap=createConcurrencyLimit(1);
 const run=wrap(async()=>gate);
 const pending=run({},response(),()=>{});
 const denied=response();await run({},denied,()=>{});assert.equal(denied.statusCode,503);
 release();await pending;
 const ok=response();await wrap(async(req,res)=>res.json({ok:true}))({},ok,()=>{});
 assert.deepEqual(ok.body,{ok:true});
});
test('JWT rejects missing expiry, expired tokens, wrong algorithms and future issuance before SQL',async()=>{
 const payload={id:1,role:'admin'};
 const tokens=[
 jwt.sign(payload,process.env.JWT_SECRET),
 jwt.sign(payload,process.env.JWT_SECRET,{expiresIn:-1}),
 jwt.sign(payload,process.env.JWT_SECRET,{algorithm:'HS384',expiresIn:'1h'}),
 jwt.sign({...payload,iat:Math.floor(Date.now()/1000)+500},process.env.JWT_SECRET,{expiresIn:'1h'}),
 jwt.sign(payload,process.env.JWT_SECRET,{expiresIn:'2d'})
 ];
 for(const token of tokens){const res=response();await authenticate({headers:{authorization:'Bearer '+token}},res,()=>assert.fail('Invalid token passed authentication'));assert.equal(res.statusCode,401);}
});
test('Authentication ignores token role, reloads DB role and blocks demo accounts in production',async()=>{
 pool.execute=async(sql,args)=>{assert.deepEqual(args,[1]);return [[{id:1,email:'real@valid.test',role:'passenger'}]];};
 const req={headers:{authorization:'Bearer '+jwt.sign({id:1,role:'admin'},process.env.JWT_SECRET,{expiresIn:'1h'})}};
 let next=false;await authenticate(req,response(),()=>{next=true;});assert.ok(next);
 const denied=response();authorize('admin')(req,denied,()=>assert.fail());assert.equal(denied.statusCode,403);
 process.env.NODE_ENV='production';
 pool.execute=async()=>[[{id:1,email:'admin01@example.invalid',role:'admin'}]];
 const blocked=response();await authenticate(req,blocked,()=>assert.fail());assert.equal(blocked.statusCode,401);
 process.env.NODE_ENV='test';pool.execute=noDatabase;
});
test('Login validates long email, uses bcrypt and rejects seeded identity in production',async()=>{
 const invalid=response();await login({body:{email:'a'.repeat(151),password:'offline-password'}},invalid,()=>assert.fail());assert.equal(invalid.statusCode,400);
 const hash=await bcrypt.hash('offline-password',10);
 pool.execute=async()=>[[{id:1,name:'Offline',email:'admin01@example.invalid',role:'admin',password_hash:hash}]];
 process.env.NODE_ENV='production';
 const blocked=response();await login({body:{email:'admin01@example.invalid',password:'offline-password'}},blocked,()=>assert.fail());assert.equal(blocked.statusCode,401);
 const registration=response();await register({body:{name:'Offline',email:'passenger01@example.invalid',password:'offline-password'}},registration,()=>assert.fail());assert.equal(registration.statusCode,400);
 process.env.NODE_ENV='test';pool.execute=noDatabase;
});
test('Profile ownership denial occurs before SQL; fare and route SQL constrain passenger ownership',async()=>{
 const profile=response();await getUserById({user:{id:1,role:'passenger'},params:{id:'2'}},profile,()=>assert.fail());assert.equal(profile.statusCode,403);
 pool.execute=async(sql,params)=>{assert.match(sql,/f\.user_id = \?/);assert.deepEqual(params,[2,1]);return [[]];};
 let error;await getFare({user:{id:1,role:'passenger'},params:{id:'2'}},response(),e=>{error=e;});assert.equal(error.statusCode,404);
 pool.execute=async(sql,params)=>{assert.match(sql,/user_id = \?/);assert.deepEqual(params,[1]);return [[]];};
 const res=response();await listRoutes({user:{id:1,role:'passenger'}},res,e=>{throw e;});assert.equal(res.body.total,0);
 pool.execute=noDatabase;
});
test('Registration ignores injected role, parameterizes hostile text and stores a bcrypt hash',async()=>{
 let stored;
 pool.execute=async(sql,args)=>{
  if(sql.includes('SELECT')){assert.equal(args[0],"user'@valid.test");return [[]];}
  if(sql.includes('INSERT INTO users')){stored=args;assert.doesNotMatch(sql,/<script>|user'@/);return [{insertId:1}];}
  return [{}];
 };
 const res=response();
 await register({body:{name:'<script>offline</script>',email:"user'@valid.test",password:'offline-password',role:'admin',declaration_accepted:true}},res,e=>{throw e;});
 assert.equal(res.statusCode,201);assert.equal(res.body.user.role,'passenger');assert.equal(stored[3],'passenger');
 assert.notEqual(stored[2],'offline-password');assert.ok(await bcrypt.compare('offline-password',stored[2]));pool.execute=noDatabase;
});
test('Passenger deletion locks only an owned record and rolls back on not-found',async()=>{
 let rolled=false,released=false;
 pool.getConnection=async()=>({beginTransaction:async()=>{},execute:async(sql,args)=>{assert.match(sql,/AND user_id = \?/);assert.match(sql,/FOR UPDATE/);assert.deepEqual(args,[2,1]);return [[]];},rollback:async()=>{rolled=true;},release:()=>{released=true;}});
 let error;await deleteFare({user:{id:1,role:'passenger'},params:{id:'2'}},response(),e=>{error=e;});
 assert.equal(error.statusCode,404);assert.ok(rolled&&released);pool.getConnection=noDatabase;
});
test('Duplicate fare protection covers in-flight, completed, cross-key retries and separates owners',async()=>{
 let release,calls=0,time=0;const gate=new Promise(resolve=>{release=resolve;});
 const save=protectFareSave(async(req,res)=>{calls++;await gate;res.status(201).json({fare_id:calls});},{now:()=>time,ttlMs:1000});
 const first=save(reqSave(1,'offline-key-000001'),response(),e=>{throw e;});
 const concurrent=response();await save(reqSave(1,'offline-key-000002'),concurrent,()=>assert.fail());assert.equal(concurrent.statusCode,409);
 release();await first;
 const retry=response();await save(reqSave(),retry,()=>assert.fail());assert.equal(retry.statusCode,409);
 await save(reqSave(2),response(),()=>assert.fail());assert.equal(calls,2);
 time=1001;await save(reqSave(),response(),()=>assert.fail());assert.equal(calls,3);
});
test('Duplicate guard releases rejected input, blocks uncertain writes and bounds capacity',async()=>{
 let errorCode=400,calls=0;
 const save=protectFareSave(async(req,res,next)=>{calls++;const e=new Error('offline');e.statusCode=errorCode;next(e);},{maxEntries:1});
 await save(reqSave(),response(),()=>{});await save(reqSave(),response(),()=>{});assert.equal(calls,2);
 errorCode=500;await save(reqSave(),response(),()=>{});
 const uncertain=response();await save(reqSave(),uncertain,()=>{});assert.equal(uncertain.statusCode,409);
 const busy=response();await save(reqSave(2),busy,()=>{});assert.equal(busy.statusCode,503);
});
const rule={base_fare:10,included_km:1,rate_per_km:2,minimum_fare:10,student_discount:20,senior_discount:20,pwd_discount:20};
test('Two simultaneous If-Match edits serialize and only one creates a settings version',async()=>{
 let active=1,tail=Promise.resolve(),updates=0,rollbacks=0,releases=0;
 pool.getConnection=async()=>{
  let unlock,locked=false,inserted;
  return {beginTransaction:async()=>{},query:async sql=>{
   if(sql.includes('ORDER BY id ASC')){const previous=tail;tail=new Promise(resolve=>{unlock=resolve;});await previous;locked=true;return [[{id:1}]];}
   if(sql.includes('SELECT id'))return [[{id:active}]];
   assert.match(sql,/UPDATE fare_settings/);updates++;return [{}];
  },execute:async(sql,params)=>{
   if(sql.includes('INSERT INTO fare_settings')){inserted=active+1;return [{insertId:inserted}];}
   if(sql.includes('INSERT INTO activity_logs'))return [{}];
   return [[{id:inserted,...rule}]];
  },commit:async()=>{active=inserted;if(locked){locked=false;unlock();}},
  rollback:async()=>{rollbacks++;if(locked){locked=false;unlock();}},
  release:()=>{releases++;}};
 };
 const req=()=>({body:rule,user:{id:1},get:()=>'"1"'});
 const results=[response(),response()],errors=[];
 await Promise.all(results.map(res=>updateFareSettings(req(),res,e=>errors.push(e))));
 assert.equal(updates,1);assert.equal(active,2);assert.equal(rollbacks,1);assert.equal(releases,2);assert.equal(errors[0].statusCode,409);
 pool.getConnection=noDatabase;
});
test('Settings transaction failure rolls back; rollback failure discards its connection',async()=>{
 let destroyed=false,released=false,rolled=false;
 pool.getConnection=async()=>({beginTransaction:async()=>{},query:async sql=>sql.includes('SELECT')?[[{id:1}]]:[{}],execute:async()=>{throw new Error('offline insert failure');},rollback:async()=>{rolled=true;throw new Error('offline rollback failure');},destroy:()=>{destroyed=true;},release:()=>{released=true;}});
 let error;await updateFareSettings({body:rule,user:{id:1},get:()=>'"1"'},response(),e=>{error=e;});
 assert.match(error.message,/insert failure/);assert.ok(rolled&&destroyed);assert.equal(released,false);pool.getConnection=noDatabase;
});
test('Nominatim and OSRM honor upstream throttling without retries or live requests',async()=>{
 let geocodes=0,routes=0;
 const geo=createNominatimService({baseUrl:'https://example.invalid',userAgent:'Offline/1.0',requestIntervalMs:0,fetchFn:async()=>{geocodes++;return {ok:false,status:429,headers:new Headers({'Retry-After':'120'})};}});
 await assert.rejects(geo.searchLocations('Alpha'),e=>e.statusCode===502);
 await assert.rejects(geo.searchLocations('Beta'),e=>e.statusCode===503);assert.equal(geocodes,1);
 const osrm=createOSRMService({baseUrl:'https://example.invalid',fetchFn:async()=>{routes++;return {ok:false,status:429};}});
 const a={lat:16,lon:120},b={lat:16.01,lon:120.01};
 await assert.rejects(osrm.getRoute(a,b),e=>e.statusCode===502);
 await assert.rejects(osrm.getRoute(a,b),e=>e.statusCode===503);assert.equal(routes,1);
 assert.equal(retryDelay({headers:new Headers({'Retry-After':'120'})}),120000);
});
test('Provider queue caps pending work and rejects queued work during cooldown',async()=>{
 let time=0,calls=0;const queue=createProviderQueue({now:()=>time,wait:async ms=>{time+=ms;}});
 const requests=['a','b'].map(key=>queue(key,async()=>{calls++;const error=new Error('offline');error.cooldownMs=60000;throw error;}));
 const results=await Promise.allSettled(requests);assert.equal(calls,1);assert.equal(results[1].reason.statusCode,503);
});
test('HTTP security headers, private-file denial, malformed JSON and admin authorization are safe offline',async()=>{
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const home=await fetch(base+'/index.html');assert.equal(home.status,200);
  assert.equal(home.headers.get('x-content-type-options'),'nosniff');assert.match(home.headers.get('content-security-policy'),/object-src 'none'/);
  for(const path of ['/.env','/.git/config','/src/config/env.js','/package.json','/logs/activity.log']){
   const res=await fetch(base+path);assert.equal(res.status,404);assert.doesNotMatch(await res.text(),/offline_only|JWT_SECRET|DB_PASSWORD/);
  }
  const malformed=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"password":"private-offline-marker",'});
  assert.equal(malformed.status,400);assert.doesNotMatch(await malformed.text(),/private-offline-marker/);
  const guest=await fetch(base+'/api/admin/dashboard');assert.equal(guest.status,401);assert.equal(guest.headers.get('cache-control'),'no-store');
  pool.execute=async()=>[[{id:1,role:'passenger',email:'real@valid.test'}]];
  const passenger=await fetch(base+'/api/admin/dashboard',{headers:{Authorization:'Bearer '+jwt.sign({id:1,role:'admin'},process.env.JWT_SECRET,{expiresIn:'1h'})}});
  assert.equal(passenger.status,403);
 }finally{pool.execute=noDatabase;await new Promise(resolve=>server.close(resolve));}
});
test('Production startup is environment-only compatible; MySQL queue and TLS stay bounded and verified',async()=>{
 const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
 assert.match(pkg.scripts.start,/--env-file-if-exists/);
 const config=await readFile(new URL('../src/config/env.js',import.meta.url),'utf8');assert.match(config,/rejectUnauthorized: true/);
 const poolSource=await readFile(new URL('../src/db/pool.js',import.meta.url),'utf8');assert.match(poolSource,/queueLimit: 50/);
 const logger=await readFile(new URL('../src/utils/fileLogger.js',import.meta.url),'utf8');assert.match(logger,/NODE_ENV === 'production'.*process.stdout.write/);
});
test.after(async()=>{await pool.end();});
