// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
let sequence=0;
async function mount(t,{category='regular',closed=false,manualRead=false}={}){
    const saved={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch,FileReader:globalThis.FileReader};
    t.after(()=>{for(const [key,value]of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
    const field=(value='')=>({value,checked:false,dataset:{},events:{},addEventListener(name,fn){this.events[name]=fn;},append(){},replaceChildren(){},focus(){}});
    const agreement=field(),button=field(),helper=field(),status=field(),categoryInput=field(category),form=field();
    const f={requests:[],readers:[],response:()=>Response.json({activation:{status:'active'}},{status:201})};
    form.elements={name:field('Ordinary Passenger'),email:field('ordinary@valid.test'),password:field('test-password-123'),'confirm-password':field('test-password-123'),passenger_category:categoryInput,document_type:field('school_id'),declaration_accepted:agreement,synthetic_acknowledgement:field()};
    form.querySelector=()=>button;form.setAttribute=()=>{};form.removeAttribute=()=>{};form.reset=()=>{agreement.checked=false;};
    form.requestSubmit=()=>{f.lastSubmission=form.events.submit({preventDefault(){}});};
    const nodes={'register-form':form,'form-status':status,'category-help':field(),'registration-agreement-help':helper,'registration-evidence':field(),'registration-document':{files:[{type:'image/png',size:128,name:'synthetic.png'}]},'registration-synthetic':{checked:true},'registration-enrollment-field':field(),'registration-enrollment':field('2027-06-30'),'synthetic-registration':field()};
    globalThis.document={getElementById:id=>{assert.ok(id in nodes,id);return nodes[id];},querySelectorAll:()=>[],createElement:()=>field()};
    globalThis.window={location:{replace(){}}};
    globalThis.FileReader=class{readAsDataURL(){f.readers.push(this);if(!manualRead)this.finish();}finish(){this.result='data:image/png;base64,c3ludGhldGlj';this.onload();}};
    globalThis.fetch=async(path,options)=>{
        if(path==='/api/eligibility/config')return Response.json({enabled:true,registration:{enabled:!closed},requirements:{},documentTypes:{},limits:{maxBytes:524288}});
        assert.equal(path,'/api/auth/register');f.requests.push(JSON.parse(options.body));return f.response();
    };
    await import('../public/js/register.js?agreement-regression='+sequence++);await new Promise(resolve=>setImmediate(resolve));
    return Object.assign(f,{form,button,helper,status,category:categoryInput,agree(value=true){agreement.checked=value;agreement.events.change();},submit:()=>form.events.submit({preventDefault(){}})});
}
test('HTML starts disabled; agreement and category changes control the actual disabled property for all categories',async t=>{
    const html=await readFile(new URL('../public/register.html',import.meta.url),'utf8');
    assert.match(html,/<button[^>]*class="button submit-button"[^>]*\sdisabled[ >]/);
    assert.match(html,/Please accept the Declaration and Agreement to continue\./);
    const css=await readFile(new URL('../public/css/admin.css',import.meta.url),'utf8');assert.match(css,/#register-form \.submit-button:disabled\{[^}]*cursor:not-allowed/);
    const f=await mount(t);assert.equal(f.button.disabled,true);assert.equal(f.helper.hidden,false);
    for(const category of ['regular','student','pwd','senior']){
        f.category.value=category;f.category.events.change();assert.equal(f.button.disabled,true);
        f.agree();assert.equal(f.button.disabled,false);assert.equal(f.helper.hidden,true);
        f.agree(false);assert.equal(f.button.disabled,true);assert.equal(f.helper.hidden,false);
    }
    f.button.disabled=false;await f.submit();assert.equal(f.button.disabled,true);
    f.form.submit();f.form.requestSubmit();await f.lastSubmission;
    assert.equal(f.requests.length,0);
});
test('processing blocks duplicates and errors restore the current consent state',async t=>{
    const f=await mount(t);f.agree();let rejectRequest;
    f.response=()=>new Promise((resolve,reject)=>{rejectRequest=reject;});
    const first=f.submit();assert.equal(f.requests.length,1);assert.equal(f.button.disabled,true);
    await f.submit();f.form.submit();assert.equal(f.requests.length,1);
    f.agree(false);rejectRequest(new Error('Offline network failure'));await first;
    assert.equal(f.button.disabled,true);assert.equal(f.helper.hidden,false);
    f.agree();assert.equal(f.button.disabled,false);
    f.response=()=>Response.json({activation:{status:'active'}},{status:201});await f.submit();
    assert.equal(f.requests.length,2);assert.equal(f.requests[1].declaration_accepted,true);assert.equal(f.button.disabled,true);
    f.agree();await f.submit();assert.equal(f.requests.length,2);
});
test('validation and file-read errors restore consent gating; withdrawal during image read blocks the API',async t=>{
    const f=await mount(t,{category:'student',manualRead:true});f.agree();
    f.form.elements.email.value='invalid';await f.submit();assert.equal(f.button.disabled,false);assert.equal(f.requests.length,0);
    f.form.elements.email.value='ordinary@valid.test';
    const reading=f.submit();assert.equal(f.button.disabled,true);await f.submit();assert.equal(f.readers.length,1);
    f.agree(false);f.readers[0].finish();await reading;assert.equal(f.requests.length,0);assert.equal(f.button.disabled,true);
    f.agree();const failedRead=f.submit();f.readers[1].onerror();await failedRead;
    assert.equal(f.button.disabled,false);assert.match(f.status.textContent,/image could not be read/);
});
test('accepting the agreement cannot reopen operator-disabled registration',async t=>{
    const f=await mount(t,{closed:true});f.agree();assert.equal(f.button.disabled,true);
    await f.submit();f.form.submit();assert.equal(f.requests.length,0);
});

test('document type or category changes during image reading cannot submit mismatched evidence',async t=>{
    const f=await mount(t,{category:'student',manualRead:true});f.agree();
    const reading=f.submit();f.form.elements.document_type.value='school_registration';f.readers[0].finish();await reading;
    assert.equal(f.requests.length,0);assert.match(f.status.textContent,/supporting document selection changed/);assert.equal(f.button.disabled,false);
    const second=f.submit();f.category.value='pwd';f.readers[1].finish();await second;
    assert.equal(f.requests.length,0);assert.match(f.status.textContent,/supporting document selection changed/);
    f.agree(false);assert.equal(f.button.disabled,true);
});
test('network and server errors allow retry while consent remains accepted',async t=>{
    const f=await mount(t);f.agree();
    f.response=async()=>{throw new Error('Offline network failure');};await f.submit();
    assert.equal(f.button.disabled,false);assert.equal(f.requests.length,1);
    f.response=()=>Response.json({message:'Email already registered.'},{status:409});f.form.submit();await f.lastSubmission;
    assert.equal(f.button.disabled,false);assert.match(f.status.textContent,/Email already registered/);
    f.agree(false);await f.submit();assert.equal(f.button.disabled,true);assert.equal(f.requests.length,2);
});
