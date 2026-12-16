// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {portalHarness,closePortalPool} from './helpers/portalHarness.js';
import {createFareReportService} from '../src/services/fareReportService.js';
import {philippineTime} from '../public/js/passenger-data.js';
test.after(closePortalPool);
const passenger='/api/reports',admin='/api/admin/reports';
const post=(user,body,revision)=>({user,method:'POST',body,headers:revision?{'If-Match':`"${revision}"`}:{}});
const input={fare_id:1,report_type:'overcharging',actual_fare:'43.09',incident_at:'2026-01-02T00:15',description:'Please check this fictional fare.',declaration_accepted:true};
let serial=200;
async function setup(t){
    const f=await portalHarness();t.after(f.close);
    const user=++serial;
    f.state.users.push({id:user,name:'Synthetic Rider',email:`rider${user}@valid.test`,role:'passenger'});
    f.user=user;
    f.save=async()=>{
        const saved=await f.request('/api/fares',post(user,{origin:'Origin A',destination:'Destination B'}));
        assert.equal(saved.status,201);return saved.data.fare;
    };
    f.create=(change={},key)=>f.request(passenger,{...post(user,{...input,...change}),headers:key?{'Idempotency-Key':key}:{}});
    f.review=(action,revision,feedback)=>f.request(admin+'/1/review',post(104,{action,feedback},revision));
    return f;
}
for(const [index,category] of ['regular','student','pwd','senior'].entries()){
    test(`verified runtime: ${category} saves, compares and reports the historical fare`,async t=>{
        const f=await setup(t),{user,state}=f;
        if(index){
            state.activations.push({user_id:user,verification_required:1});
            state.profiles.push({user_id:user,declared_category:category,active_application_id:1});
            assert.equal((await f.create()).status,403);
            assert.equal((await f.request('/api/fares',post(user,{}))).status,403);
            state.applications.push({id:1,user_id:user,category,status:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()});
        }
        const saved=await f.save();
        const comparison=await f.request(passenger+'/compare',post(user,{fare_id:1,actual_fare:'43.09'}));
        assert.equal(comparison.status,200);
        assert.equal(comparison.data.difference_amount,index?'13.67':'6.32');
        const created=await f.create({report_type:['overcharging','discount_not_honored','incorrect_fare','other'][index]});
        assert.equal(created.status,201);assert.match(created.data.report.reference,/^FR-[A-F0-9]{16}$/);
        assert.equal(created.data.report.difference_amount,comparison.data.difference_amount);
        const {data}=await f.request(passenger+'/1',{user});
        assert.equal(data.report.passenger_category,category);assert.equal(data.report.discount_amount,saved.discount_amount);
        assert.equal(data.report.estimated_fare,saved.total_fare);
        assert.equal(data.report.incident_at,'2026-01-01T16:15:00.000Z');assert.match(philippineTime(data.report.incident_at),/Jan 2, 2026.*PHT/);
        assert.equal(data.events[0].event_type,'submitted');assert.equal(data.events[0].actor,undefined);
        assert.ok(f.calls.every(call=>call.protocol==='execute'));assert.equal(f.counts.guards,f.counts.checkouts);
        assert.equal(f.counts.checkouts,f.counts.releases);
    });
}
test('missing, invalid and tampered fields never write; server keeps signed centavos',async t=>{
    const f=await setup(t);await f.save();
    for(const change of [{declaration_accepted:false},{declaration_accepted:'true'},{report_type:'abuse'},{fare_id:true},
        {description:' '},{incident_at:undefined},{incident_at:'2026-02-30T23:50'},{incident_at:'2099-04-04T12:00'},
        ...['estimated_fare','distance_km','discount_amount','discount_type','passenger_category','user_id','passenger_email','difference_amount','status'].map(key=>({[key]:1})),
        ...[0,-1,1.234,'1.000','1e4',null,{},'100000000',undefined].map(actual_fare=>({actual_fare}))]){
        assert.equal((await f.create(change)).status,400,JSON.stringify(change));
    }
    assert.equal(f.state.reports.length,0);
    assert.equal((await f.create({actual_fare:'36.76'})).data.report.difference_amount,'-0.01');
});
test('owner and role boundaries, schema gate and durable retry keys',async t=>{
    const f=await setup(t);await f.save();
    for(const [user,status] of [[null,401],[103,403],[102,404]])assert.equal((await f.request(passenger,post(user,input))).status,status);
    f.schemaVersion=4;assert.equal((await f.create()).status,503);f.schemaVersion=5;
    const key='synthetic-request-1234';
    assert.equal((await f.create({},key)).status,201);
    assert.equal((await f.create({description:'Changed report description'})).status,409);
    f.state.fares.push({...f.state.fares[0],id:2});
    assert.equal((await f.create({fare_id:2},key)).status,409);
    assert.equal((await f.request(passenger,{user:102})).data.total,0);
    assert.equal((await f.request(passenger+'/1',{user:102})).status,404);
    assert.equal((await f.request(passenger+'/1/withdraw',post(102,{},1))).status,404);
    assert.equal((await f.request(admin,{user:f.user})).status,403);
    assert.equal((await f.request(admin+'/1/review',post(f.user,{action:'under_review'},1))).status,403);
    assert.equal((await f.request(passenger+'/1/withdraw',post(f.user,{},1))).status,200);
    assert.equal((await f.review('under_review',2)).status,409);
    assert.deepEqual(f.state.reportEvents.map(e=>e.event_type),['submitted','withdrawn']);
});
test('independent admin reviews, clarification, feedback, stale revisions and finality',async t=>{
    const f=await setup(t);await f.save();await f.create();
    const reason='Reviewed as a fictional example.';
    assert.equal((await f.request('/api/admin/eligibility/applications',{user:104})).status,403);
    assert.equal((await f.review('under_review')).status,428);
    assert.equal((await f.review('resolved',1,reason)).status,409);
    assert.equal((await f.review('under_review',1)).status,200);
    assert.equal((await f.request(passenger+'/1/withdraw',post(f.user,{},2))).status,409);
    for(const action of ['resolved','dismissed','clarification'])assert.equal((await f.review(action,2,' ')).status,400);
    assert.equal((await f.review('clarification',2,'Please clarify the route.')).status,200);
    assert.equal((await f.review('resolved',2,reason)).status,409);
    assert.equal((await f.review('resolved',3,reason)).status,200);
    assert.equal((await f.review('dismissed',4,reason)).status,409);
    const detail=(await f.request(admin+'/1')).data;
    assert.equal(detail.events.at(-1).actor.name,'Other Admin');
    assert.deepEqual(detail.events.map(e=>e.event_type),['submitted','under_review','clarification','resolved']);
    assert.equal((await f.request(passenger+'/1',{user:f.user})).data.report.admin_feedback,reason);
    assert.equal(f.state.activity_logs.at(-1).action,'FARE_REPORT_RESOLVED');
});
test('dismissal and filtered database summaries, PHT day boundaries and pagination',async t=>{
    const f=await setup(t);await f.save();await f.create();
    assert.equal((await f.review('dismissed',1,'Fictional note lacks information.')).status,200);
    f.state.reports[0].created_at='2026-01-01 16:00:00.000';
    f.state.fares.push({...f.state.fares[0],id:2});
    await f.create({fare_id:2,report_type:'other'});
    f.state.reports[1].created_at='2026-01-02 16:00:00.000';
    const result=await f.request(admin+'?from=2026-01-02&until=2026-01-02&category=regular&q=rider&type=overcharging&status=dismissed');
    assert.equal(result.data.total,1);assert.deepEqual(result.data.counts,{dismissed:1,pending_review:1});
    assert.equal((await f.request(admin+'?page=2&page_size=1')).data.reports[0].id,1);
    assert.equal((await f.request(passenger+'?q=origin&status=pending_review',{user:f.user})).data.total,1);
    for(const query of ['page=-1','page_size=1.5','status=unknown','from=2026-02-31','category=fake','type=invalid'])assert.equal((await f.request(admin+'?'+query)).status,400);
    assert.ok(!f.calls.some(c=>/LIMIT \?/.test(c.sql)));
});
const sample=await readFile(new URL('../public/assets/demo-trip-note.png',import.meta.url));
const evidence={filename:'demo-trip-note.png',mime_type:'image/png',synthetic:true,data:sample.toString('base64')};
test('atomic private synthetic upload, preserved snapshot and evidence after repricing and deletion',async t=>{
    const f=await setup(t);await f.save();
    for(const change of [{synthetic:false},{filename:'../bad.png'},{mime_type:'image/jpeg'},{data:Buffer.concat([sample,Buffer.of(1)]).toString('base64')},{data:'A'.repeat(710000)}]){
        assert.equal((await f.create({evidence:{...evidence,...change}})).status,400);
    }
    assert.equal((await f.create({evidence,plate_number:'DEMO-123'})).status,201);
    const before=(await f.request(admin+'/1')).data;
    assert.doesNotMatch(JSON.stringify(before),/storage_key|sha256|submission_key|payload/);
    f.state.settings[0].base_fare='999.00';
    assert.equal((await f.request('/api/fares/1',{method:'DELETE',user:f.user})).status,200);
    const after=(await f.request(admin+'/1')).data;
    assert.deepEqual(after.report,{...before.report,fare_id:null,saved_fare_linked:false});
    assert.equal(after.report.source_fare_id,1);
    const path='/1/evidence/1';
    for(const [user,status] of [[102,404],[null,401],[104,403],[f.user,200]])assert.equal((await f.request(passenger+path,{user})).status,status);
    assert.equal((await f.request(admin+path,{user:102})).status,403);
    const image=await f.request(admin+path,{user:104});
    assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png');
    assert.equal(image.headers.get('cache-control'),'private, no-store');assert.ok(image.data.length);
    assert.equal(f.state.reportEvents.filter(e=>e.event_type==='evidence_read').length,2);
    assert.equal((await f.request('/api/eligibility/documents/1/content',{user:f.user})).status,404);
    f.state.reportPayloads[0].retain_until='2026-01-01 00:00:00.000';
    assert.equal((await f.request(admin+path)).status,404);
    await createFareReportService(f.database,f.config).cleanup();
    assert.equal(f.state.reportPayloads.length,0);assert.equal(f.state.reportQuota.payload_bytes,0);
    assert.equal(f.state.evidence[0].validation_status,'purged');assert.equal(f.state.reports.length,1);
});
test('quota and audit failures roll back submission, BLOB and decisions; no SQL in response',async t=>{
    const f=await setup(t);await f.save();
    for(const [field,limit] of [['payload_count',200],['payload_bytes',104857600]]){
        f.state.reportQuota[field]=limit;assert.equal((await f.create({evidence})).status,413);f.state.reportQuota[field]=0;
    }
    f.fail={match:/UPDATE fare_report_storage_quota/,error:new Error('private SQL')};
    const result=await f.create({evidence});assert.equal(result.status,503);assert.doesNotMatch(JSON.stringify(result.data),/private SQL/);
    for(const key of ['reports','reportPayloads','reportEvents','evidence'])assert.equal(f.state[key].length,0);
    f.fail=null;await f.create({evidence});
    f.fail={match:/INSERT INTO fare_report_events/,error:new Error('private SQL')};
    assert.equal((await f.review('under_review',1)).status,503);
    assert.equal((await f.request(admin+'/1/evidence/1')).status,503);
    assert.equal(f.state.reports[0].status,'pending_review');assert.equal(f.state.reportEvents.length,2);
    assert.ok(f.counts.rollbacks>=5);
});
