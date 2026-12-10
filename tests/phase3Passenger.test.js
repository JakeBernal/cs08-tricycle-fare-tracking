// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ownedRecords, summarize, selectRecords, historicalRoute, historicalAmounts,
    storedGeometry, philippineTime, timestamp, loadedScope, recordError, requirePassenger } from '../public/js/passenger-data.js';
import { apiRequest } from '../public/js/api.js';

// Mocked historical records only. No database access or provider requests.
const record = (id, extra = {}) => ({ id, user_id: 7, origin_name: 'North', destination_name: 'South',
    distance_km: '1.234', total_fare: '12.30', discount_type: 'student',
    created_at: '2026-12-08T23:30:00.000Z', ...extra });
test('Passenger ownership is checked before any list can be displayed', () => {
    assert.equal(ownedRecords([record(1)],7)[0].total_fare,12.3);
    assert.throws(()=>ownedRecords([record(1),record(2,{user_id:8})],7),/verified/);
    assert.throws(()=>ownedRecords(undefined,7));
});
test('Malformed money or distances do not silently become zero', () => {
    for(const value of [null,'',Infinity,'invalid']){
        assert.throws(()=>ownedRecords([record(1,{total_fare:value})],7));
        assert.throws(()=>ownedRecords([record(1,{distance_km:value})],7));
    }
});
test('Loaded estimate summaries aggregate records without inferring payments or trips', () => {
    const records=ownedRecords([record(1),record(2)],7);
    assert.deepEqual(summarize(records),{count:2,amount:24.6,distance:2.468});
    assert.deepEqual(summarize([]),{count:0,amount:0,distance:0});
    assert.match(loadedScope(100),/at most 100/); assert.match(loadedScope(2),/not lifetime/);
});
test('Lists outside the actual response limit are rejected', () => {
    assert.throws(()=>ownedRecords(Array.from({length:101},(_,id)=>record(id+1)),7));
});
test('Origin/destination search and discount filtering operate on a copy', () => {
    const records=[record(1),record(2,{origin_name:'Harbor',discount_type:'pwd'})];
    assert.deepEqual(selectRecords(records,{search:' SOUTH ',discount:'pwd'}).map(x=>x.id),[2]);
    assert.deepEqual(selectRecords(records,{search:'harbor'}).map(x=>x.id),[2]);
    assert.deepEqual(records.map(x=>x.id),[1,2]);
});
test('Newest/oldest sorting uses stored timestamps, with IDs as tie breakers', () => {
    const records=[record(1),record(2,{created_at:'2026-12-09T00:30:00Z'})];
    assert.deepEqual(selectRecords(records).map(x=>x.id),[2,1]);
    assert.deepEqual(selectRecords(records,{sort:'oldest'}).map(x=>x.id),[1,2]);
});
test('Timestamps are formatted in Philippine time, independent of host timezone', () => {
    assert.match(philippineTime('2026-12-08T23:30:00Z'),/Dec 9, 2026.*7:30.*AM.*PHT/);
    assert.equal(timestamp('2026-12-09 07:30:00'),null);
    assert.equal(philippineTime('invalid'),'Time unavailable');
});
test('Stored GeoJSON accepts JSON/object forms and never fabricates missing geometry', () => {
    const geometry={type:'LineString',coordinates:[[120,16],[120.01,16.01]]};
    assert.deepEqual(storedGeometry(JSON.stringify(geometry)),geometry);
    const route=historicalRoute({...record(1),route_geometry:geometry});
    assert.equal(route.origin.lat,16);assert.equal(route.destination.lon,120.01);
    assert.equal(historicalRoute(record(1)),null);
    assert.equal(storedGeometry('{broken'),null);
    assert.equal(storedGeometry({type:'LineString',coordinates:[[500,16],[120,16]]}),null);
});
test('Historical fare details preserve stored decimal amounts and missing values', () => {
    const values=historicalAmounts({...record(1),base_fare:'9.25',subtotal:'12.30'});
    assert.equal(values.find(([label])=>label==='Base fare')[1],9.25);
    assert.equal(values.find(([label])=>label==='Discount amount')[1],null);
    assert.equal(values.find(([label])=>label==='Saved estimated total')[1],12.3);
});
test('Route ownership is enforced even if the geometry is missing', () => {
    assert.equal(ownedRecords([record(1)],7,'routes').length,1);
    assert.throws(()=>ownedRecords([record(1,{user_id:8})],7,'routes'));
});
test('Protected response failures have explicit 401/403/404 messages', () => {
    assert.match(recordError({status:401}),/session expired/);
    assert.match(recordError({status:403}),/Access denied/);
    assert.match(recordError({status:404}),/no longer available/);
});
test('History never calls preview, save, current settings, or direct providers', async () => {
    for(const name of ['history.js','dashboard.js','passenger-data.js']){
        const source=await readFile(new URL('../public/js/'+name,import.meta.url),'utf8');
        assert.doesNotMatch(source,/\/api\/routes\/calculate|\/api\/settings|nominatim\.openstreetmap\.org|router\.project-osrm\.org|method:\s*'POST'/);
    }
});

async function sessionTest(callback) {
    const previous = { fetch: globalThis.fetch, window: globalThis.window, sessionStorage: globalThis.sessionStorage };
    const storage = new Map(); const calls = []; const redirects = [];
    globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value), removeItem: key => storage.delete(key) };
    globalThis.window = { location: { replace: path => redirects.push(path) }, dispatchEvent() {} };
    const user = { id:7, name:'Offline test', email:'offline@example.invalid', role:'passenger' };
    sessionStorage.setItem('trifare.session',JSON.stringify({token:'offline-only',user}));
    try { await callback({ user, storage, calls, redirects }); }
    finally { for(const [key,value] of Object.entries(previous)) { if(value===undefined)delete globalThis[key];else globalThis[key]=value; } }
}
test('Verified administrators are redirected before passenger record requests', async () => {
    await sessionTest(async ({user,calls,redirects}) => {
        globalThis.fetch=async path=>{calls.push(path);return Response.json({user:{...user,role:'admin'}});};
        assert.equal(await requirePassenger(),null);
        assert.deepEqual(calls,['/api/users/7']);assert.deepEqual(redirects,['/admin.html']);
    });
});
test('Guest and mismatched verified accounts never become passenger sessions', async () => {
    await sessionTest(async ({user,storage,calls,redirects})=>{
        storage.clear();globalThis.fetch=async path=>{calls.push(path);return Response.json({user});};
        assert.equal(await requirePassenger(),null);assert.equal(calls.length,0);assert.deepEqual(redirects,['/login.html']);
        sessionStorage.setItem('trifare.session',JSON.stringify({token:'offline-only',user}));
        globalThis.fetch=async()=>Response.json({user:{...user,id:8}});
        await assert.rejects(requirePassenger(),/did not match/);
    });
});
test('Protected 401 preserves existing session clearing and redirect behavior', async () => {
    await sessionTest(async ({storage,redirects})=>{
        globalThis.fetch=async()=>Response.json({message:'Expired'},{status:401});
        await assert.rejects(apiRequest('/api/fares',{authenticated:true}),error=>error.status===401);
        assert.equal(storage.size,0);assert.deepEqual(redirects,['/login.html?reason=expired']);
    });
});
