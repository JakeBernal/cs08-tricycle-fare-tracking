// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// Actual verifiedRuntimePool, offline driver/SQL/TLS fixtures. Never connects.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { blobDatabase } from './blobDatabase.js';
import { verifiedRuntimePool, stagingRuntimePolicy } from '../../src/config/syntheticStaging.js';
import { STAGING, runtimeWritableTables } from '../../src/db/stagingMigrations.js';
import { eligibilityConfig } from '../../src/config/eligibility.js';
const require=createRequire(import.meta.url);
const {Types}=require('mysql2');
// Exercise the installed driver's real binary encoding, not a guessed JS type.
const {default:Execute}=await import(pathToFileURL(join(dirname(require.resolve('mysql2')),'lib/packets/execute.js')));
export function parameterTypes(values){
    // TiDB 8.5 Prepare reports TypeBlob for every parameter, so mysql2's
    // server-reported integer hint adoption does not change these number types.
    // github.com/pingcap/tidb/blob/release-8.5/pkg/server/driver_tidb.go
    const definitions=values.map(()=>({columnType:Types.BLOB,flags:0}));
    const packet=new Execute(1,values,45,'Z',undefined,0,false,definitions).toPacket();
    const offset=14+Math.ceil(values.length/8)+1;
    return values.map((_,index)=>packet.buffer[offset+2*index]);
}
const migrationRoot=new URL('../../src/db/migrations/',import.meta.url);
const files=(await readdir(migrationRoot)).filter(name=>/^000[1-4]_.*\.json$/.test(name));
assert.equal(files.length,4);
const tables=new Map((await Promise.all(files.map(async name=>JSON.parse(await readFile(new URL(name,migrationRoot),'utf8'))))).flatMap(manifest=>manifest.tables.map(table=>[table.name,new Set(Object.keys(table.columns))])));

export function verifiedRuntimeFixture(){
    const sqlDatabase=blobDatabase(),base=sqlDatabase.execute,state=sqlDatabase.state;
    state.users=[{id:101,name:'Passenger One',email:'passenger@valid.test',role:'passenger'},{id:102,name:'Passenger Two',email:'other@valid.test',role:'passenger'},{id:103,name:'Reviewer',email:'reviewer@valid.test',role:'admin'},{id:104,name:'Other Admin',email:'admin@valid.test',role:'admin'}];
    state.reviewers=[{user_id:103,revoked_at:null}];state.fares=[];state.routes=[];
    state.settings=[{id:9,base_fare:'15.00',included_km:'1.000',rate_per_km:'5.00',minimum_fare:'10.00',student_discount:'20.00',senior_discount:'20.00',pwd_discount:'20.00',is_active:1}];
    const calls=[],counts={checkouts:0,releases:0,destroyed:0,begins:0,commits:0,rollbacks:0,guards:0};
    const fixture={state,calls,counts,fail:null,failRollback:false,failCommit:false,failGuard:false};
    const env={NODE_ENV:'production',TRIKE_DEPLOYMENT:'synthetic-staging',TRIKE_SYNTHETIC_IMAGE_SHA256:'a'.repeat(64),DB_HOST:STAGING.host,DB_PORT:'4000',DB_NAME:STAGING.database,DB_SSL:'true',DB_USER:'testprefix.v2_app',DB_PASSWORD:'offline-fixture-only-password',TRIKE_STAGING_PREFIX:'testprefix',TRIKE_STAGING_MARKER:'a'.repeat(64),TRIKE_STAGING_ACK:'synthetic-only-zero-spend',TRIKE_STAGING_HOST:STAGING.host,TRIKE_STAGING_PORT:'4000',TRIKE_STAGING_DATABASE:STAGING.database,TRIKE_STAGING_INSTANCE:STAGING.instance,ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true',ELIGIBILITY_STORAGE_PROVIDER:'database'};
    const policy=stagingRuntimePolicy(env);fixture.config=eligibilityConfig(env);
    const grant=sql=>({grant:sql+" TO 'testprefix.v2_app'@'%'"});
    const grants=[grant('GRANT SELECT ON `trike\\_v2\\_staging`.*'),grant('GRANT INSERT ON `trike_v2_staging`.`passenger_account_activation`'),...runtimeWritableTables.map(table=>grant('GRANT INSERT, UPDATE'+(table==='eligibility_storage_quota'?'':', DELETE')+' ON `trike_v2_staging`.`'+table+'`'))];
    sqlDatabase.execute=async(source,params=[])=>{
        const sql=source.replace(/\s+/g,' ').trim();
        const aliases=new Map([...sql.matchAll(/(?:FROM|JOIN) (\w+) (\w+)/g)].map(match=>[match[2],match[1]]));
        for(const match of sql.matchAll(/\b(\w+)\.(\w+)\b/g))if(aliases.has(match[1]))assert.ok(tables.get(aliases.get(match[1]))?.has(match[2]),'Unknown staging column '+match[0]);
        if(fixture.fail?.match.test(sql))throw fixture.fail.error;
        if(sql.startsWith('SELECT version FROM schema_migrations'))return[[{version:4}]];
        if(sql==='SELECT id, name, email, role, created_at FROM users ORDER BY id ASC')return[state.users.map(({id,name,email,role,created_at})=>({id,name,email,role,created_at}))];
        if(sql.includes('FROM users WHERE email = ?'))return[state.users.filter(user=>user.email===params[0]).map(user=>sql.includes('password_hash')?{...user}:{id:user.id})];
        if(sql.startsWith('SELECT id, name, email, role'))return[state.users.filter(user=>user.id===params[0]).map(({id,name,email,role,created_at})=>({id,name,email,role,created_at}))];
        if(sql.startsWith('INSERT INTO users')){const id=Math.max(...state.users.map(user=>user.id))+1;state.users.push({id,name:params[0],email:params[1],password_hash:params[2],role:params[3]});return[{insertId:id}];}
        if(sql.startsWith('INSERT INTO passenger_account_activation')){state.activations.push({user_id:params[0],verification_required:params[1]});return[{}];}
        if(sql.startsWith('INSERT INTO passenger_eligibility (user_id, declared_category)')){state.profiles.push({user_id:params[0],declared_category:params[1],current_application_id:null,active_application_id:null,revision:1});return[{}];}
        if(sql.startsWith('SELECT * FROM fare_settings'))return[state.settings.filter(row=>sql.includes('WHERE id = ?')?row.id===params[0]:Boolean(row.is_active)).toSorted((a,b)=>b.id-a.id).slice(0,1)];
        if(sql.startsWith('SELECT id FROM fare_settings'))return[state.settings.filter(row=>!sql.includes('is_active')||row.is_active).toSorted((a,b)=>a.id-b.id).slice(0,sql.includes('LIMIT 1')?1:undefined).map(row=>({id:row.id}))];
        if(sql.startsWith('UPDATE fare_settings')){state.settings.forEach(row=>{row.is_active=0;});return[{}];}
        if(sql.startsWith('INSERT INTO fare_settings')){const fields=['base_fare','included_km','rate_per_km','minimum_fare','student_discount','senior_discount','pwd_discount','updated_by'],id=Math.max(...state.settings.map(row=>row.id))+1;state.settings.push({id,is_active:1,...Object.fromEntries(fields.map((key,index)=>[key,params[index]]))});return[{insertId:id}];}
        if(sql.startsWith('SELECT role, COUNT(*)'))return[[...new Set(state.users.map(user=>user.role))].map(role=>({role,total:String(state.users.filter(user=>user.role===role).length)}))];
        if(sql.includes('COUNT(*) AS total_calculations'))return[[{total_calculations:state.fares.length,estimated_fares:state.fares.reduce((sum,row)=>sum+row.total_fare,0)}]];
        if(sql.includes('FROM activity_logs a'))return[state.activity_logs.toReversed().slice(0,50).map(row=>({...row,user_name:state.users.find(user=>user.id===row.user_id)?.name??null}))];
        if(sql.startsWith('SELECT p.user_id')){const profile=state.profiles.find(row=>row.user_id===params[0]),app=state.applications.find(row=>row.id===profile?.active_application_id&&row.user_id===params[0]);return[[{...state.activations.find(row=>row.user_id===params[0]),...app}]];}
        if(sql.startsWith('INSERT INTO route_history')){const id=state.routes.length+1,fields=['user_id','origin_name','destination_name','origin_lat','origin_lon','destination_lat','destination_lon','distance_km','duration_seconds','route_geometry'];state.routes.push({id,...Object.fromEntries(fields.map((key,index)=>[key,params[index]]))});return[{insertId:id}];}
        if(sql.startsWith('INSERT INTO fare_calculations')){const id=state.fares.length+1,fields=['user_id','route_id','fare_setting_id','discount_type','base_fare','additional_charge','subtotal','discount_amount','minimum_fare_applied','total_fare'];state.fares.push({id,...Object.fromEntries(fields.map((key,index)=>[key,params[index]]))});return[{insertId:id}];}
        if(sql.startsWith('SELECT * FROM route_history'))return[state.routes.filter(row=>!sql.includes('WHERE user_id')||row.user_id===params[0])];
        if(sql.startsWith('SELECT id, user_id, route_id FROM fare_calculations'))return[state.fares.filter(row=>row.id===params[0]&&(!sql.includes('AND user_id')||row.user_id===params[1]))];
        if(sql.startsWith('DELETE FROM fare_calculations')){state.fares=state.fares.filter(row=>row.id!==params[0]);return[{}];}
        if(sql.includes('FROM fare_calculations f')){
            const rows=state.fares.filter(row=>sql.includes('WHERE f.id')?row.id===params[0]&&(!sql.includes('AND f.user_id')||row.user_id===params[1]):!sql.includes('WHERE f.user_id')||row.user_id===params[0]);
            return[rows.map(row=>({...state.routes.find(route=>route.id===row.route_id),...row,passenger:state.users.find(user=>user.id===row.user_id)?.name}))];
        }
        return base(sql,params);
    };
    const raw={async getConnection(){
        const delegate=await sqlDatabase.getConnection(),id=++counts.checkouts;
        let active=false;
        async function run(source,params=[],protocol='execute'){
            const sql=source.replace(/\s+/g,' ').trim();calls.push({id,sql,protocol,transaction:active});
            assert.equal((sql.match(/\?/g)||[]).length,params.length,'Placeholder count');assert.ok(!params.includes(undefined),'Undefined binding');
            if(sql.startsWith('SELECT DATABASE() AS db'))return[[{db:STAGING.database,version:'8.0.11-TiDB-v8.5.3-serverless',account:policy.connection.user+'@%',fk:1,sql_mode:'STRICT_TRANS_TABLES',txn_mode:'pessimistic',packet:67108864,autocommit:1}]];
            if(sql.startsWith('SELECT @@GLOBAL.tidb_enable_check_constraint'))return[[{checks:1}]];
            if(sql==='SHOW GRANTS')return[grants];
            if(sql.includes('FROM trike_staging_guard')){counts.guards++;return[[{id:1,instance_name:STAGING.instance,user_prefix:policy.prefix,marker:fixture.failGuard?'bad':policy.marker}]];}
            if(sql.includes('AS database_name'))return[[{database_name:STAGING.database,server_version:'8.0.11-TiDB-v8.5.3-serverless'}]];
            if(protocol==='execute'&&/LIMIT \? OFFSET \?/.test(sql)){
                // TiDB 8.5 extractLimitCountOffset requires int64/uint64; see
                // github.com/pingcap/tidb/blob/release-8.5/pkg/planner/core/logical_plan_builder.go
                const types=parameterTypes(params);
                if(types.slice(-2).some(type=>type!==Types.LONGLONG))throw Object.assign(new Error('Incorrect arguments to LIMIT'),{code:'ER_WRONG_ARGUMENTS',errno:1210,sqlState:'HY000'});
            }
            return delegate.execute(source,params);
        }
        return{connection:{stream:{encrypted:true,authorized:true,getPeerCertificate:()=>({subjectaltname:'DNS:'+STAGING.host})}},
            execute:(sql,params)=>run(sql,params),query:(sql,params)=>run(sql,params,'query'),
            async beginTransaction(){counts.begins++;active=true;await delegate.beginTransaction();},
            async commit(){counts.commits++;if(fixture.failCommit)throw new Error('offline commit failure');await delegate.commit();active=false;},
            async rollback(){counts.rollbacks++;if(fixture.failRollback)throw new Error('offline rollback failure');await delegate.rollback();active=false;},
            release(){counts.releases++;delegate.release();},destroy(){counts.destroyed++;delegate.destroy();}};
    },async end(){}};
    fixture.database=verifiedRuntimePool(raw,policy);
    assert.equal(fixture.database.query,undefined);
    return fixture;
}
