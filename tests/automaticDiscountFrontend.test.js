// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// Execute the actual calculator module with DOM/fetch doubles; no browser claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SESSION_KEY } from '../public/js/api.js';
class Element {
    constructor(){this.events={};this.children=[];this.dataset={};this.attributes={};this.value='';this.hidden=false;this.disabled=false;this.textContent='';this.classList={add(){}};}
    addEventListener(name,fn){(this.events[name]||=[]).push(fn);}
    async fire(name){for(const fn of this.events[name]||[])await fn({preventDefault(){}});}
    setAttribute(key,value){this.attributes[key]=value;}removeAttribute(key){delete this.attributes[key];}
    append(...nodes){this.children.push(...nodes);}replaceChildren(){this.children=[];}
    closest(){return this.parentElement;}focus(){}contains(){return false;}
}
const user={id:1,name:'Maria Santos',email:'maria@valid.test',role:'passenger',activation:{status:'active'}};
const result=(type='pwd',source='verified_passenger')=>({fare_id:25,fare_setting_id:9,discount_source:source,
    route:{origin:{name:'Origin A',lat:16,lon:120},destination:{name:'Destination B',lat:16.01,lon:120.01},distance_km:2,duration_minutes:6,route_geometry:{type:'LineString',coordinates:[[120,16],[120.01,16.01]]}},
    fare:{distance_km:2,base_fare:15,additional_charge:5,subtotal:20,discount_amount:type==='none'?0:4,discounted_fare:type==='none'?20:16,minimum_fare:10,minimum_fare_applied:false,total_fare:type==='none'?20:16,discount_type:type,discount_rate:type==='none'?0:20}});
let serial=0;
async function setup(t,sessionUser=user){
    const saved={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch,sessionStorage:globalThis.sessionStorage};
    const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
    const form=get('calculator-form');form.elements={};
    for(const [name,value]of [['origin','Origin A'],['destination','Destination B'],['discount_type','student']]){const node=get(name);node.value=value;node.parentElement=new Element();form.elements[name]=node;}
    form.querySelectorAll=()=>Object.values(form.elements);
    let session=sessionUser?JSON.stringify({token:'offline-token',user:structuredClone(sessionUser)}):null;
    globalThis.sessionStorage={getItem:()=>session,setItem(key,value){assert.equal(key,SESSION_KEY);session=value;},removeItem(){session=null;}};
    globalThis.document={getElementById:get,querySelectorAll:()=>[],createElement:()=>new Element(),addEventListener(){}};
    globalThis.window={location:{replace(){},assign(){}},addEventListener(){}};
    const api={user:structuredClone(sessionUser||user),preview:result(),saved:result('senior'),saveStatus:201,requests:[]};
    globalThis.fetch=async(path,options={})=>{
        api.requests.push({path,...options});
        if(path==='/api/users/1')return Response.json({user:api.user});
        if(path==='/api/routes/calculate')return Response.json(api.preview);
        if(path==='/api/fares')return Response.json(api.saveStatus===201?api.saved:{message:'Your category needs reviewer approval.'},{status:api.saveStatus});
        if(path==='/api/settings/fares')return Response.json({settings:{id:9}});
        // Map and local directory unavailable: details must still work.
        return Response.json({}, {status:503});
    };
    t.after(()=>Object.assign(globalThis,saved));
    await import('../public/js/calculator.js?offline-discount-test='+ ++serial);
    return {get,form,api};
}

test('calculator sends authenticated preview, hides client category and labels the actual server category on preview/save',async t=>{
    const {get,form,api}=await setup(t);
    assert.equal(get('discount-field').hidden,true);assert.equal(form.elements.discount_type.disabled,true);
    await form.fire('submit');
    const preview=api.requests.find(row=>row.path==='/api/routes/calculate');assert.equal(preview.headers.Authorization,'Bearer offline-token');assert.equal(JSON.parse(preview.body).discount_type,'none');
    assert.match(get('fare-context').textContent,/PWD.*Verified passenger discount/);
    await get('report-fare').children[0].fire('click');
    assert.match(get('save-status').textContent,/Save Fare first/);
    await get('save-fare').fire('click');assert.match(get('fare-context').textContent,/Saved fare.*Senior citizen/);assert.match(get('save-status').textContent,/#25 saved/);
    assert.equal(get('save-fare').textContent,'Saved');
    assert.equal(get('report-fare').children[0].href,'/reports.html?fare=25');
    await form.fire('reset');assert.equal(get('report-fare').children.length,0);
});

test('pending passenger gets only regular public preview; a server rejection links to verification and fresh approval unlocks saving without relogin',async t=>{
    const {get,form,api}=await setup(t,{...user,activation:{status:'pending_verification'}});
    api.preview=result('none','guest_estimate');api.saveStatus=403;
    await form.fire('submit');
    const preview=api.requests.find(row=>row.path==='/api/routes/calculate');assert.equal(preview.headers.Authorization,undefined);assert.equal(JSON.parse(preview.body).discount_type,'none');
    await get('save-fare').fire('click');assert.match(get('save-status').textContent,/reviewer approval/);assert.ok(get('save-status').children.some(node=>node.href==='/dashboard.html#discount-verification'));
    api.user.activation={status:'active'};api.preview=result();api.saveStatus=201;
    await form.fire('submit');await get('save-fare').fire('click');assert.match(get('save-status').textContent,/#25 saved/);
    const previews=api.requests.filter(row=>row.path==='/api/routes/calculate');assert.equal(previews.at(-1).headers.Authorization,'Bearer offline-token');
});

test('guest category remains a hypothetical estimate and is never labeled verified',async t=>{
    const {get,form,api}=await setup(t,null);api.preview=result('student','guest_estimate');
    assert.equal(get('discount-field').hidden,false);await form.fire('submit');
    const preview=api.requests.find(row=>row.path==='/api/routes/calculate');assert.equal(preview.headers.Authorization,undefined);assert.equal(JSON.parse(preview.body).discount_type,'student');assert.match(get('fare-context').textContent,/Guest estimate only - eligibility not verified/);
});
