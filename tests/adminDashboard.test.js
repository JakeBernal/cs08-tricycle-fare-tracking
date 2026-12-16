// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// Actual HTTP/auth/controller/staging wrapper; offline SQL/TLS fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import express from 'express';
import jwt from 'jsonwebtoken';
import { STAGING, runtimeWritableTables, reportRuntimeGrants } from '../src/db/stagingMigrations.js';
import { stagingRuntimePolicy, verifiedRuntimePool } from '../src/config/syntheticStaging.js';

// Never load .env or open a real database. Keep the module's unused native pool
// offline, then inject the actual staging wrapper around an in-memory driver.
Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_NAME:'trike_v2_test',DB_USER:'offline_only',DB_PASSWORD:'offline_only',JWT_SECRET:'offline-admin-dashboard-key-'.repeat(3),ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true'});
delete process.env.TRIKE_DEPLOYMENT;
const {default:pool}=await import('../src/db/pool.js');
const closePool=pool.end.bind(pool);
const noDatabase=async()=>{throw new Error('Real database access prohibited');};
pool.execute=pool.query=pool.getConnection=noDatabase;
const {default:adminRoutes}=await import('../src/routes/adminRoutes.js');
const {errorHandler}=await import('../src/middleware/errorHandler.js');
const schema=JSON.parse(await readFile(new URL('../src/db/migrations/0001_legacy_baseline.json',import.meta.url),'utf8'));
const columns=new Map(schema.tables.map(table=>[table.name,new Set(Object.keys(table.columns))]));
const policy=stagingRuntimePolicy({NODE_ENV:'production',TRIKE_DEPLOYMENT:'synthetic-staging',TRIKE_SYNTHETIC_IMAGE_SHA256:'a'.repeat(64),DB_HOST:STAGING.host,DB_PORT:'4000',DB_NAME:STAGING.database,DB_SSL:'true',DB_USER:'testprefix.v2_app',DB_PASSWORD:'offline-fixture-only',TRIKE_STAGING_PREFIX:'testprefix',TRIKE_STAGING_MARKER:'a'.repeat(64),TRIKE_STAGING_ACK:'synthetic-only-zero-spend',TRIKE_STAGING_HOST:STAGING.host,TRIKE_STAGING_PORT:'4000',TRIKE_STAGING_DATABASE:STAGING.database,TRIKE_STAGING_INSTANCE:STAGING.instance,ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true',ELIGIBILITY_STORAGE_PROVIDER:'database'});
const grant=sql=>({grant:sql+" TO 'testprefix.v2_app'@'%'"});
const grants=[grant('GRANT SELECT ON `trike\\_v2\\_staging`.*'),grant('GRANT INSERT ON `trike_v2_staging`.`passenger_account_activation`'),...runtimeWritableTables.map(table=>grant('GRANT INSERT, UPDATE'+(table==='eligibility_storage_quota'?'':', DELETE')+' ON `trike_v2_staging`.`'+table+'`'))];

for(const [table,rights] of Object.entries(reportRuntimeGrants))grants.push(grant(`GRANT ${rights} ON trike_v2_staging.${table}`));
async function setup(t,{empty=false}={}){
    const users=[{id:103,name:'Synthetic Reviewer',email:'staging103@synthetic.test',role:'admin'},{id:101,name:'Synthetic Passenger',email:'staging101@synthetic.test',role:'passenger'}];
    const fares=empty?[]:[{id:81,user_id:101,route_id:71,discount_type:'student',total_fare:'20.00',created_at:'2026-12-14T00:00:00.000Z'}];
    const routes=[{id:71,origin_name:'Synthetic origin',destination_name:'Synthetic destination',distance_km:'3.000'}];
    const logs=empty?[]:[{id:91,user_id:103,action:'USER_LOGIN',description:'Synthetic login.',created_at:'2026-12-14T00:00:00.000Z'},{id:90,user_id:null,action:'HISTORICAL_EVENT',description:'Preserved historical event.',created_at:'2026-12-13T00:00:00.000Z'}];
    const state={queries:[],errors:[],checkouts:0,releases:0,guards:0,dashboardQueries:0,activationReads:0};
    const raw={async getConnection(){state.checkouts++;return{
        connection:{stream:{encrypted:true,authorized:true,getPeerCertificate:()=>({subjectaltname:'DNS:'+STAGING.host})}},
        release(){state.releases++;},
        async execute(source,params=[]){
            const sql=source.replace(/\s+/g,' ').trim();state.queries.push(sql);
            if(sql.startsWith('SELECT DATABASE()'))return[[{db:STAGING.database,version:'8.0.11-TiDB-v8.5.3-serverless',account:policy.connection.user+'@%',fk:1,sql_mode:'STRICT_TRANS_TABLES',txn_mode:'pessimistic',packet:67108864,autocommit:1}]];
            if(sql.startsWith('SELECT @@GLOBAL.tidb_enable_check_constraint'))return[[{checks:1}]];
            if(sql==='SHOW GRANTS')return[grants];
            if(sql.includes('FROM trike_staging_guard')){state.guards++;return[[{id:1,instance_name:STAGING.instance,user_prefix:policy.prefix,marker:policy.marker}]];}
            if(sql.startsWith('SELECT id, name, email, role FROM users'))return[users.filter(user=>user.id===params[0])];
            if(sql.includes('FROM passenger_account_activation')){state.activationReads++;return[[]];}
            state.dashboardQueries++;
            const aliases=new Map([...sql.matchAll(/(?:FROM|JOIN) (\w+) (\w+)/g)].map(match=>[match[2],match[1]]));
            for(const match of sql.matchAll(/\b(\w+)\.(\w+)\b/g))assert.ok(columns.get(aliases.get(match[1]))?.has(match[2]),'Column must exist in the committed staging baseline: '+match[0]);
            if(sql==='SELECT role, COUNT(*) AS total FROM users GROUP BY role'){
                assert.ok(columns.get('users').has('role'));
                return[[...new Set(users.map(user=>user.role))].map(role=>({role,total:String(users.filter(user=>user.role===role).length)}))];
            }
            if(sql.includes('COUNT(*) AS total_calculations')){
                assert.ok(columns.get('fare_calculations').has('total_fare'));
                return[[{total_calculations:String(fares.length),estimated_fares:fares.reduce((sum,fare)=>sum+Number(fare.total_fare),0).toFixed(2)}]];
            }
            if(sql.includes('FROM fare_calculations f'))return[fares.map(fare=>({id:fare.id,passenger:users.find(user=>user.id===fare.user_id).name,...Object.fromEntries(['origin_name','destination_name','distance_km'].map(key=>[key,routes.find(route=>route.id===fare.route_id)[key]])),discount_type:fare.discount_type,total_fare:fare.total_fare,created_at:fare.created_at}))];
            if(sql.includes('FROM activity_logs a'))return[logs.map(log=>({...log,user_name:users.find(user=>user.id===log.user_id)?.name??null}))];
            throw new Error('Unexpected dashboard SQL fixture query');
        }
    };},async end(){}};
    const runtime=verifiedRuntimePool(raw,policy);
    assert.equal(runtime.query,undefined,'Use the exact staging interface, without a native-pool query method');
    pool.query=undefined;pool.execute=runtime.execute;pool.getConnection=runtime.getConnection;
    const app=express();
    app.use((req,res,next)=>{req.requestId='offline-dashboard-regression';next();});
    app.use('/api/admin',adminRoutes);
    app.use((error,req,res,next)=>{state.errors.push(error);errorHandler(error,req,res,next);});
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    async function request(id=103,claimedRole='admin'){
        const headers=id?{Authorization:'Bearer '+jwt.sign({id,role:claimedRole,activation:{status:'active'}},process.env.JWT_SECRET,{expiresIn:'1h'})}:{};
        const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/admin/dashboard',{headers});
        return{status:res.status,body:await res.json()};
    }
    return{state,request};
}

test('admin 103 dashboard returns 200 through the actual verified staging pool and existing schema/grants',async t=>{
    const {state,request}=await setup(t),result=await request();
    assert.equal(result.status,200,state.errors.map(error=>error.toString()).join('; '));
    assert.deepEqual(result.body.stats,{totalUsers:2,passengers:1,administrators:1,totalCalculations:1,totalEstimatedFare:20});
    assert.equal(result.body.fareRecords[0].passenger,'Synthetic Passenger');assert.equal(result.body.fareRecords[0].distance_km,'3.000');
    assert.equal(result.body.activityLogs[1].user_name,null);
    assert.equal(state.dashboardQueries,4);assert.equal(state.guards,5);assert.equal(state.checkouts,state.releases);assert.equal(state.activationReads,0);
    assert.doesNotMatch(JSON.stringify(result.body),/password_hash|storage_key|payload|marker|token/);
});

test('dashboard handles empty fare/activity tables with the same staging schema',async t=>{
    const {state,request}=await setup(t,{empty:true}),result=await request();
    assert.equal(result.status,200,state.errors.map(error=>error.toString()).join('; '));
    assert.equal(result.body.stats.totalCalculations,0);assert.equal(result.body.stats.totalEstimatedFare,0);
    assert.deepEqual(result.body.fareRecords,[]);assert.deepEqual(result.body.activityLogs,[]);
    assert.equal(state.checkouts,state.releases);
});

test('dashboard retains anonymous denial and ignores forged admin role in passenger JWT',async t=>{
    const {state,request}=await setup(t);
    assert.equal((await request(null)).status,401);
    assert.equal((await request(101,'admin')).status,403);
    assert.equal(state.dashboardQueries,0);assert.equal(state.checkouts,state.releases);assert.equal(state.activationReads,1);
});

test.after(async()=>{await closePool();});
