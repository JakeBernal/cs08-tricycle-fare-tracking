// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { portalHarness,closePortalPool } from './helpers/portalHarness.js';
import { epochIso,utcIso,timestampRecord } from '../src/utils/timestamps.js';
import { philippineTime } from '../public/js/passenger-data.js';
import { portalPage } from '../src/services/adminPortal.js';
import { initializeAdminPortal } from '../public/js/admin-portal.js';
test.after(closePortalPool);
test('TIMESTAMP epoch and UTC DATETIME contracts preserve the recorded instant and render PHT',()=>{
    const iso='2026-12-13T23:30:00.000Z',seconds=Date.parse(iso)/1000;
    assert.equal(epochIso(String(seconds)),iso);assert.equal(utcIso('2026-12-13 23:30:00.000'),iso);
    assert.equal(timestampRecord({created_at:'wrong driver date',created_at_epoch:seconds}).created_at,iso);
    assert.match(philippineTime(iso),/Dec 14, 2026/);assert.match(philippineTime(iso),/7:30/);assert.match(philippineTime(iso),/PHT/);
    assert.equal(epochIso(null),null);assert.equal(utcIso('unavailable'),null);
});
test('transactional category registration submits evidence directly to the designated queue and enforces declaration/format/privacy',async t=>{
    const f=await portalHarness();t.after(f.close);
    for(const [category,index]of [['regular',0],['student',1],['pwd',2],['senior',3]]){
        const before=f.state.applications.length,body=f.registration(category),result=await f.request('/api/auth/register',{user:null,method:'POST',body});assert.equal(result.status,201,JSON.stringify(result.data));assert.equal(result.data.user.role,'passenger');assert.equal(result.data.token,undefined);
        const user=result.data.user.id;
        assert.equal(f.state.applications.length,before+(category==='regular'?0:1));
        if(category!=='regular'){
            const queue=await f.request('/api/admin/eligibility/applications?status=submitted');assert.equal(queue.status,200,JSON.stringify(queue.data));
            const app=queue.data.applications.find(app=>app.passenger.id===user);assert.ok(app);assert.equal(app.passenger.email,body.email);assert.equal(app.passenger.name,body.name);assert.deepEqual(app.document_types,[body.evidence.document_type]);assert.match(app.submitted_at,/Z$/);
            const search=await f.request('/api/admin/eligibility/applications?'+new URLSearchParams({q:body.email,category,status:'submitted'}));assert.equal(search.status,200);assert.equal(search.data.total,1);assert.equal(search.data.applications[0].id,app.id);
            const preview=await f.request('/api/eligibility/documents/'+f.state.documents.at(-1).id+'/content');assert.equal(preview.status,200);assert.equal(preview.headers.get('cache-control'),'private, no-store');
            assert.equal((await f.request('/api/eligibility/documents/'+f.state.documents.at(-1).id+'/content',{user:104})).status,403);
            assert.equal((await f.request('/api/fares',{user})).status,403);
        }else assert.equal((await f.request('/api/fares',{user})).status,200);
        const login=await f.request('/api/auth/login',{user:null,method:'POST',body:{email:body.email,password:body.password}});assert.equal(login.status,200);
    }
    const invalid={...f.registration('pwd','invalid@valid.test'),declaration_accepted:false};assert.equal((await f.request('/api/auth/register',{user:null,method:'POST',body:invalid})).status,400);
    assert.equal((await f.request('/api/admin/summary',{user:null})).status,401);assert.equal((await f.request('/api/admin/accounts',{user:101})).status,403);
    const summary=await f.request('/api/admin/summary');assert.equal(summary.status,200,JSON.stringify(summary.data));assert.equal(summary.data.stats.totalUsers,8);assert.equal(summary.data.stats.passengers,6);assert.equal(summary.data.stats.administrators,2);assert.equal(summary.data.applications.pending,3);assert.equal(summary.data.stats.student,1);
    const accounts=await f.request('/api/admin/accounts?q=student&category=student');assert.equal(accounts.status,200,JSON.stringify(accounts.data));assert.equal(accounts.data.total,1);assert.ok(accounts.data.users[0].last_login_at.endsWith('Z'));assert.equal(accounts.data.users[0].verification_status,'pending');
    const activity=await f.request('/api/admin/activities?action=USER_LOGIN');assert.equal(activity.status,200,JSON.stringify(activity.data));assert.equal(activity.data.total,4);assert.ok(activity.data.events.every(event=>event.occurred_at?.endsWith('Z')));
    const legacy=await f.request('/api/admin/dashboard');assert.equal(legacy.status,200);assert.ok(legacy.data.activityLogs.every(log=>log.created_at?.endsWith('Z')));
    assert.doesNotMatch(JSON.stringify(accounts.data),/password_hash|storage_key|sha256|payload|token/);
    const student=f.state.users.find(user=>user.email==='student@valid.test'),application=f.state.applications.find(app=>app.user_id===student.id);
    const shortReason=await f.request('/api/admin/eligibility/applications/'+application.id+'/decision',{method:'POST',body:{decision:'rejected',reason:'No'},headers:{'If-Match':'"'+application.revision+'"'}});
    assert.equal(shortReason.status,400);assert.equal(application.status,'submitted');
    assert.equal((await f.request('/api/admin/eligibility/applications/'+application.id+'/decision',{method:'POST',body:{decision:'rejected',reason:'Please correct the synthetic evidence.'},headers:{'If-Match':'"'+application.revision+'"'}})).status,200);
    const draft=await f.request('/api/eligibility/applications',{user:student.id,method:'POST',body:{category:'student',enrollment_ends_at:new Date(Date.now()+7*86400000).toISOString()}});assert.equal(draft.status,201);
    const app=draft.data.application,upload=await f.request('/api/eligibility/applications/'+app.id+'/documents',{user:student.id,method:'POST',raw:f.image,headers:{'Content-Type':'image/png','X-Document-Name':'synthetic.png','X-Synthetic-Evidence':'true','X-Document-Type':'school_registration','If-Match':'"'+app.revision+'"'}});assert.equal(upload.status,201);
    const submitted=await f.request('/api/eligibility/applications/'+app.id+'/submit',{user:student.id,method:'POST',headers:{'If-Match':'"'+upload.data.document.revision+'"'}});assert.equal(submitted.status,200);
    const approved=await f.request('/api/admin/eligibility/applications/'+app.id+'/decision',{method:'POST',headers:{'If-Match':'"'+submitted.data.application.revision+'"'},body:{decision:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()}});assert.equal(approved.status,200,JSON.stringify(approved.data));
    assert.equal((await f.request('/api/users/'+student.id,{user:student.id})).data.user.activation.status,'active');
    const fare=await f.request('/api/fares',{user:student.id,method:'POST',body:{origin:'Origin A',destination:'Destination B',discount_type:'pwd',total_fare:0}});assert.equal(fare.status,201);assert.equal(fare.data.fare.discount_type,'student');assert.equal(fare.data.discount_source,'verified_passenger');
    assert.equal((await f.request('/api/admin/eligibility/applications/'+app.id+'/revoke',{method:'POST',headers:{'If-Match':'"'+approved.data.application.revision+'"'},body:{reason:'Synthetic approval revoked after review.'}})).status,200);
    assert.equal((await f.request('/api/fares',{user:student.id})).status,403);
    const updated=await f.request('/api/admin/summary');assert.equal(updated.data.applications.rejected,1);assert.equal(updated.data.applications.revoked,1);assert.equal(updated.data.applications.pending,2);
});
test('invalid evidence and audit failure never leave a partially registered account or application',async t=>{
    const f=await portalHarness();t.after(f.close);
    const {register}=await import('../src/controllers/authController.js');
    async function direct(body){const result={status:200};await register({body},{status(code){result.status=code;return this;},json(data){result.data=data;return this;}},error=>{result.status=error.statusCode||500;result.error=error;});return result;}
    for(const category of ['regular','student','pwd','senior'])assert.equal((await direct({...f.registration(category),declaration_accepted:false})).status,400);
    for(const change of [{evidence:undefined},{evidence:{...f.registration('pwd').evidence,document_type:'school_id'}},{evidence:{...f.registration('pwd').evidence,data:'invalid!'}},{evidence:{...f.registration('pwd').evidence,synthetic:false}},{evidence:{...f.registration('pwd').evidence,data:Buffer.from('unapproved fixture').toString('base64')}}]){
        const result=await direct({...f.registration('pwd','invalid@valid.test'),...change});assert.equal(result.status,400,JSON.stringify(result.data));assert.equal(f.state.users.length,4);assert.equal(f.state.documents.length,0);
    }
    // Direct controller invocation avoids the intentionally retained five-signups
    // per-IP/hour limit when testing an injected transaction failure.
    f.fail={match:/INSERT INTO eligibility_events/,error:new Error('offline audit failure')};
    let error;
    await register({body:f.registration('pwd','rollback@valid.test')},{status(){return this;},json(){assert.fail('No successful response expected');}},value=>{error=value;});
    assert.ok(error);assert.equal(f.state.users.length,4);assert.equal(f.state.applications.length,0);assert.equal(f.state.payloads.length,0);assert.ok(f.counts.rollbacks);
});
test('portal pagination and activity filters reject bypasses and UI preserves all functional sections',async()=>{
    for(const query of [{page:'0'},{page:'1 OR 1=1'},{page_size:'51'},{q:[]}])assert.throws(()=>portalPage(query));
    assert.equal(portalPage({page:'1000000',page_size:'50'}).offset,49999950);
    const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');for(const section of ['overview','users','verification','fares','routes','settings','activity'])assert.match(html,new RegExp('id="admin-'+section+'"'));
    const js=await readFile(new URL('../public/js/admin-portal.js',import.meta.url),'utf8');assert.doesNotMatch(js,/innerHTML|insertAdjacentHTML/);assert.match(js,/\/api\/admin\//);
});

test('protected portal detail, date/search/status filters and pagination use verified execute connections',async t=>{
    const f=await portalHarness();t.after(f.close);
    // Registration itself is exercised through HTTP above. Build this separate
    // query fixture via the controller to retain the shared five-signups limit.
    const {register}=await import('../src/controllers/authController.js');
    for(const category of ['regular','pwd'])await register({body:f.registration(category)},{status(code){assert.equal(code,201);return this;},json(){}},error=>{throw error;});
    const raw='2026-12-13 23:30:00';
    assert.equal(philippineTime(raw),'Time unavailable');
    f.state.activity_logs.push({id:300,user_id:101,action:'USER_LOGIN',description:'User logged in successfully.',created_at:raw});
    const timestamps=await f.request('/api/admin/dashboard');
    const login=timestamps.data.activityLogs.find(row=>row.id===300);
    assert.equal(login.created_at,'2026-12-13T23:30:00.000Z');assert.match(philippineTime(login.created_at),/Dec 14, 2026/);
    const filtered=await f.request('/api/admin/accounts?status=pending_verification&page_size=1');
    assert.equal(filtered.status,200);assert.equal(filtered.data.total,1);assert.equal(filtered.data.users[0].passenger_category,'pwd');
    const id=filtered.data.users[0].id,detail=await f.request('/api/admin/accounts/'+id);
    assert.equal(detail.status,200);assert.equal(detail.data.applications.length,1);assert.equal(detail.data.applications[0].status,'submitted');
    assert.equal((await f.request('/api/admin/accounts/'+id,{user:101})).status,403);
    assert.equal((await f.request('/api/admin/accounts/4294967295')).status,404);
    const page=await f.request('/api/admin/accounts?page_size=1&page=2');assert.equal(page.data.users.length,1);assert.equal(page.data.page,2);assert.equal(page.data.total,6);
    const phtDate=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
    const activity=await f.request('/api/admin/activities?'+new URLSearchParams({q:'pwd@valid.test',action:'SUBMITTED',from:phtDate,until:phtDate}));
    assert.equal(activity.status,200);assert.equal(activity.data.total,1);assert.equal(activity.data.events[0].email,'pwd@valid.test');
    for(const query of ['from=2026-02-30','from=2026-12-15&until=2026-12-14','action=USER_LOGIN%27','page=1%20OR%201=1'])assert.equal((await f.request('/api/admin/activities?'+query)).status,400);
    assert.equal(f.database.query,undefined);assert.ok(f.counts.guards>0);assert.equal(f.counts.checkouts,f.counts.releases);
    assert.doesNotMatch(JSON.stringify(activity.data),/storage_key|sha256|document_id|password_hash|payload/);
});

test('admin UI consumes actual protected API contracts, renders safe text and opens account details',async t=>{
    const f=await portalHarness();t.after(f.close);
    f.state.users[0].name='<img onerror=alert(1)>';
    f.state.activity_logs.push({id:1,user_id:101,action:'USER_LOGIN',description:'User logged in successfully.',created_at:'2026-12-13 23:30:00'});
    class Element{
        constructor(tag='div'){this.tag=tag;this.nodeType=1;this.children=[];this.events={};this.dataset={};this.style={};this.value='';this.textContent='';}
        append(...items){this.children.push(...items);}replaceChildren(...items){this.children=[...items];}
        addEventListener(name,fn){this.events[name]=fn;}setAttribute(){}showModal(){this.open=true;}close(){this.open=false;}
        set innerHTML(value){throw new Error('Unsafe HTML rendering');}
    }
    const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8'),nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(match=>[match[1],new Element()]));
    const stats=[...html.matchAll(/data-admin-stat="([^"]+)"/g)].map(match=>{const node=new Element();node.dataset.adminStat=match[1];return node;});
    const saved={document:globalThis.document,sessionStorage:globalThis.sessionStorage,fetch:globalThis.fetch};
    globalThis.document={createElement:tag=>new Element(tag),getElementById:id=>{assert.ok(nodes.has(id),'Missing HTML contract: '+id);return nodes.get(id);},querySelectorAll:()=>stats};
    globalThis.sessionStorage={getItem:()=>JSON.stringify({token:'offline-session'})};
    globalThis.fetch=async(path,options)=>{assert.equal(options.headers.Authorization,'Bearer offline-session');const result=await f.request(path);return Response.json(result.data,{status:result.status});};
    const text=node=>[String(node.textContent),...node.children.map(child=>child?.nodeType?text(child):String(child))].join(' ');
    const find=(node,label)=>node.textContent===label?node:node.children.map(child=>child?.nodeType&&find(child,label)).find(Boolean);
    try{
        await initializeAdminPortal().load();
        assert.equal(stats.find(node=>node.dataset.adminStat==='totalUsers').textContent,'4');
        assert.match(text(nodes.get('users-list')),/<img onerror=alert\(1\)>/);
        assert.match(text(nodes.get('activity-list')),/Dec 14, 2026/);assert.doesNotMatch(text(nodes.get('activity-list')),/Time unavailable/);
        await find(nodes.get('users-list'),'View details').events.click();
        assert.equal(nodes.get('account-dialog').open,true);assert.match(text(nodes.get('account-dialog-values')),/Verification history/);
        // Closing A and opening B while A is still loading must never display A in B's dialog.
        const rows=findRows(nodes.get('users-list'));
        function findRows(node){return node.tag==='tbody'?node.children:node.children.map(child=>child?.nodeType&&findRows(child)).find(Boolean);}
        const request=globalThis.fetch;
        let release;
        const delayed=new Promise(resolve=>{release=resolve;});
        globalThis.fetch=async(path,options)=>{if(path.endsWith('/101'))await delayed;return request(path,options);};
        nodes.get('account-dialog-close').events.click();
        const first=find(rows[0],'View details').events.click();
        nodes.get('account-dialog-close').events.click();
        await find(rows[1],'View details').events.click();
        release();await first;
        assert.match(text(nodes.get('account-dialog-values')),/Passenger Two/);
        assert.doesNotMatch(text(nodes.get('account-dialog-values')),/<img onerror/);
        assert.equal(nodes.get('users-next').disabled,true);
    }finally{Object.assign(globalThis,saved);}
});
