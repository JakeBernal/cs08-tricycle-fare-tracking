// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { portalHarness,closePortalPool } from './helpers/portalHarness.js';
import { registrationEnrollmentEnd,prepareRegistrationEvidence } from '../src/services/registrationEvidence.js';
import { validityEnd } from '../public/js/eligibility-ui.js';
import { eligibilityConfig } from '../src/config/eligibility.js';
test.after(closePortalPool);

test('calendar dates use inclusive PHT days and preserve existing UTC enrollment/approval boundaries',()=>{
    const now=Date.parse('2026-12-15T15:59:59.999Z');
    assert.equal(registrationEnrollmentEnd('2026-12-15',now),'2026-12-15T16:00:00.000Z');
    assert.throws(()=>registrationEnrollmentEnd('2026-12-15',now+1),/has passed.*Philippine Time/);
    for(const date of ['2026-12-16','2027-06-30','2032-02-29']){
        assert.equal(registrationEnrollmentEnd(date,now),validityEnd(date));
        assert.equal(registrationEnrollmentEnd(validityEnd(date),now),validityEnd(date));
    }
    for(const date of [undefined,null,''])assert.throws(()=>registrationEnrollmentEnd(date,now),/Choose the Student enrollment end date/);
    for(const date of ['2026-02-30','2027-02-29','2026-13-01','15/12/2026','2026-12-16T00:00:00',{},[]])assert.throws(()=>registrationEnrollmentEnd(date,now),/YYYY-MM-DD/);
    for(const date of ['2022-07-11','2022-11-07','2026-12-14',validityEnd('2022-07-11')])assert.throws(()=>registrationEnrollmentEnd(date,now),/has passed/);
});

test('date-picker YYYY-MM-DD student registration reaches the reviewer queue through the verified runtime wrapper',async t=>{
    const f=await portalHarness();t.after(f.close);
    const date=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
    const body=f.registration('student');body.evidence.enrollment_ends_at=date;
    const missing=f.registration('student','missing-date@valid.test');delete missing.evidence.enrollment_ends_at;
    const rejected=await f.request('/api/auth/register',{user:null,method:'POST',body:missing});
    assert.equal(rejected.status,400);assert.match(rejected.data.message,/Choose the Student enrollment end date/);assert.equal(f.state.users.length,4);
    const result=await f.request('/api/auth/register',{user:null,method:'POST',body});
    assert.equal(result.status,201,JSON.stringify(result.data));
    const queue=await f.request('/api/admin/eligibility/applications?category=student');
    assert.equal(queue.status,200);assert.equal(queue.data.total,1);
    const detail=await f.request('/api/admin/eligibility/applications/'+queue.data.applications[0].id);
    const expected=new Date(Date.parse(date+'T00:00:00+08:00')+86400000).toISOString();
    assert.equal(detail.data.application.enrollment_ends_at,expected);
    assert.equal(f.state.applications[0].enrollment_ends_at,expected.replace('T',' ').slice(0,23));
    assert.equal(result.data.activation.status,'pending_verification');
    for(const category of ['pwd','senior','regular']){
        const registered=await f.request('/api/auth/register',{user:null,method:'POST',body:f.registration(category)});
        assert.equal(registered.status,201,JSON.stringify(registered.data));
        assert.equal(registered.data.activation.status,category==='regular'?'active':'pending_verification');
    }
    assert.equal(f.database.query,undefined);assert.ok(f.counts.guards>0);
});

test('an approved synthetic image imposes no enrollment date and unapproved images stay rejected',async t=>{
    const f=await portalHarness();t.after(f.close);const config=eligibilityConfig();
    for(const days of [7,200]){
        const date=new Date(Date.now()+days*86400000+8*3600000).toISOString().slice(0,10);
        const evidence={...f.registration('student').evidence,enrollment_ends_at:date};
        const prepared=await prepareRegistrationEvidence(config,'student',evidence);
        assert.equal(prepared.enrollmentEndsAt,validityEnd(date));
        assert.equal(prepared.storage.transactional,true);
    }
    await assert.rejects(prepareRegistrationEvidence(config,'student',{...f.registration('student').evidence,data:Buffer.from('not an approved image').toString('base64')}),/sample document library/);
});

test('the registration form sends the selected YYYY-MM-DD without browser timezone conversion',async()=>{
    const saved={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch,FileReader:globalThis.FileReader};
    const field=(value='')=>({value,dataset:{},checked:false,addEventListener(){},append(){},replaceChildren(){},focus(){}});
    const handlers={},submit=field(),status=field(),category=field('student'),date='2027-06-30';let payload,redirect;
    const form={elements:{name:field('Ordinary Student'),email:field('student@valid.test'),password:field('test-password-123'),'confirm-password':field('test-password-123'),passenger_category:category,document_type:field('school_id'),declaration_accepted:{checked:true,addEventListener(){}},synthetic_acknowledgement:{checked:false}},querySelector:()=>submit,addEventListener:(name,fn)=>{handlers[name]=fn;},setAttribute(){},removeAttribute(){},reset(){}};
    const nodes={'register-form':form,'form-status':status,'category-help':field(),'registration-evidence':field(),'registration-document':{files:[{type:'image/png',size:128,name:'synthetic.png'}]},'registration-synthetic':{checked:true},'registration-enrollment-field':field(),'registration-enrollment':field(date),'synthetic-registration':field()};
    nodes['registration-agreement-help']=field();
    globalThis.document={getElementById:id=>{assert.ok(id in nodes,'Unexpected element '+id);return nodes[id];},querySelectorAll:()=>[],createElement:()=>field()};
    globalThis.window={location:{replace:path=>{redirect=path;}}};
    globalThis.FileReader=class{readAsDataURL(){this.result='data:image/png;base64,c3ludGhldGlj';this.onload();}};
    globalThis.fetch=async(path,options)=>{
        if(path==='/api/eligibility/config')return Response.json({enabled:true,registration:{enabled:true,syntheticOnly:false},requirements:{student:'One school document'},documentTypes:{student:{school_id:'School ID'}},limits:{maxBytes:524288}});
        assert.equal(path,'/api/auth/register');payload=JSON.parse(options.body);return Response.json({activation:{status:'pending_verification'}},{status:201});
    };
    try{
        await import('../public/js/register.js?enrollment-date-regression');await new Promise(resolve=>setImmediate(resolve));
        await handlers.submit({preventDefault(){}});
        assert.equal(payload.evidence.enrollment_ends_at,date);assert.equal(payload.declaration_accepted,true);assert.equal(payload.evidence.synthetic,true);
        assert.equal(redirect,'/login.html?registered=1&verification=required');
    }finally{for(const [key,value]of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
});
