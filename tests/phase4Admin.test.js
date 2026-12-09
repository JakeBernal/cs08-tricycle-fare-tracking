// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { settingsBody, settingChanges, settingFields, normalizeSettings, adminRecords, filterUsers, registeredUsers,
    dashboardData, requireAdministrator } from '../public/js/admin-data.js';
import { ownedRecords } from '../public/js/passenger-data.js';
import { validateFareSettings } from '../src/middleware/validate.js';
import { createDetailNavigation } from '../public/js/detail-navigation.js';
const rules=()=>Object.fromEntries(settingFields.map(field=>[field.key,0]));
const record=id=>({id,user_id:id,origin_name:'Offline A',destination_name:'Offline B',distance_km:'1.25',total_fare:'12.50'});
test('Settings request contains only the seven permitted numeric fields',()=>{
    const result=settingsBody({...rules(),base_fare:'12.50',id:99,role:'admin'});
    assert.equal(result.base_fare,12.5);assert.deepEqual(Object.keys(result),settingFields.map(field=>field.key));
    assert.equal(validateFareSettings(result),null);
});
test('Settings reject missing, blank, negative, and non-finite values',()=>{
    for(const value of [undefined,null,'',-1,Infinity,'bad'])assert.throws(()=>settingsBody({...rules(),base_fare:value}));
});
test('All settings match existing backend maxima and decimal precision',()=>{
    for(const field of settingFields){
        const valid={...rules(),[field.key]:field.max};assert.equal(validateFareSettings(settingsBody(valid)),null);
        for(const value of [field.max+1,1/10**(field.decimals+1)]){
            assert.throws(()=>settingsBody({...rules(),[field.key]:value}));assert.ok(validateFareSettings({...rules(),[field.key]:value}));
        }
    }
});
test('Settings versions and change review retain the original snapshot',()=>{
    const original=normalizeSettings({...rules(),id:2});const next={...rules(),student_discount:15};
    assert.deepEqual(settingChanges(original,next).map(field=>field.key),['student_discount']);assert.equal(original.student_discount,0);
    assert.throws(()=>normalizeSettings({...rules(),id:null}));
});
test('Administrator records span accounts without weakening passenger ownership checks',()=>{
    assert.equal(adminRecords([record(1),record(2)]).length,2);
    assert.throws(()=>ownedRecords([record(1),record(2)],1));
    assert.throws(()=>adminRecords([{...record(1),user_id:null}]));
    assert.throws(()=>adminRecords(Array.from({length:101},(_,index)=>record(index+1))));
});
test('Registered users filter safely by name, email, ID and role',()=>{
    const data={users:[{id:1,name:'North',email:'north@example.invalid',role:'passenger'},{id:2,name:'Office',email:'office@example.invalid',role:'admin'}]};
    const users=registeredUsers(data);
    assert.equal(filterUsers(users,'OFFICE','admin').length,1);assert.equal(filterUsers(users,'2')[0].role,'admin');
    assert.equal(filterUsers(users,'north@','admin').length,0);assert.equal(users.length,2);
    assert.throws(()=>registeredUsers({users:[{...users[0],role:'unknown'}]}));
});
test('Dashboard global counts are accepted independently from limited recent rows',()=>{
    const data=dashboardData({stats:{totalUsers:20,passengers:18,administrators:2,totalCalculations:200,totalEstimatedFare:'1234.50'},fareRecords:[],activityLogs:[]});
    assert.equal(data.stats.totalCalculations,200);assert.equal(data.stats.totalEstimatedFare,1234.5);
    assert.throws(()=>dashboardData({...data,stats:{...data.stats,totalUsers:null}}));
    assert.throws(()=>dashboardData({...data,activityLogs:Array(51).fill({action:'A',description:'B'})}));
});
test('Malformed recent fare values cannot render as estimates',()=>{
    const stats={totalUsers:0,passengers:0,administrators:0,totalCalculations:0,totalEstimatedFare:0};
    assert.throws(()=>dashboardData({stats,activityLogs:[],fareRecords:[{id:1}]}));
});
async function withSession(callback){
    const previous={fetch:globalThis.fetch,window:globalThis.window,sessionStorage:globalThis.sessionStorage};const values=new Map(),calls=[],redirects=[];
    globalThis.sessionStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
    globalThis.window={location:{replace:path=>redirects.push(path)},dispatchEvent(){}};
    const user={id:9,name:'Offline admin',email:'admin@example.invalid',role:'admin'};sessionStorage.setItem('trifare.session',JSON.stringify({token:'offline-only',user}));
    try{await callback({user,values,calls,redirects});}finally{for(const [key,value]of Object.entries(previous)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
}
test('Administrator verification uses the existing own profile endpoint',async()=>{
    await withSession(async({user,calls})=>{globalThis.fetch=async path=>{calls.push(path);return Response.json({user});};assert.equal((await requireAdministrator()).role,'admin');assert.deepEqual(calls,['/api/users/9']);});
});
test('Guests and passengers cannot initialize administrator data',async()=>{
    await withSession(async({user,values,calls,redirects})=>{
        values.clear();globalThis.fetch=async path=>{calls.push(path);return Response.json({user});};assert.equal(await requireAdministrator(),null);assert.equal(calls.length,0);
        sessionStorage.setItem('trifare.session',JSON.stringify({token:'offline-only',user}));globalThis.fetch=async()=>Response.json({user:{...user,role:'passenger'}});
        assert.equal(await requireAdministrator(),null);assert.deepEqual(redirects,['/login.html','/dashboard.html']);
    });
});
test('Protected profile denial stops administrator initialization',async()=>{
    await withSession(async()=>{globalThis.fetch=async()=>Response.json({message:'Forbidden'},{status:403});await assert.rejects(requireAdministrator(),error=>error.status===403);});
});
test('History navigation highlights selection, respects motion, and restores focus/scroll',()=>{
    const previous=globalThis.window;
    for(const reduced of [false,true]){
        const selected=new Set(),attributes=new Map(),scrolls=[],focuses=[];let panelScroll;
        globalThis.window={scrollX:10,scrollY:250,matchMedia:()=>({matches:reduced}),scrollTo:options=>scrolls.push(options)};
        const row={classList:{add:key=>selected.add(key),remove:key=>selected.delete(key)}};
        const trigger={isConnected:true,closest:()=>row,setAttribute:(key,value)=>attributes.set(key,value),focus:options=>focuses.push(options)};
        const panel={id:'details',focus:options=>focuses.push(options),scrollIntoView:options=>{panelScroll=options;}};
        const navigation=createDetailNavigation(panel);navigation.open(trigger);navigation.reveal();
        assert.ok(selected.has('is-selected-record'));assert.equal(panelScroll.behavior,reduced?'instant':'smooth');
        navigation.close();assert.equal(selected.size,0);assert.equal(attributes.get('aria-expanded'),'false');
        assert.deepEqual(scrolls,[{left:10,top:250,behavior:'instant'}]);assert.ok(focuses.every(options=>options.preventScroll));
    }
    if(previous===undefined)delete globalThis.window;else globalThis.window=previous;
});
test('Admin runtime introduces no user mutations, payment actions, or live routing',async()=>{
    for(const file of ['admin.js','admin-data.js','admin-settings.js']){
        const source=await readFile(new URL('../public/js/'+file,import.meta.url),'utf8');
        assert.doesNotMatch(source,/method:\s*'(POST|DELETE)'|\/api\/routes\/calculate|nominatim\.openstreetmap\.org|router\.project-osrm\.org/);
    }
});
