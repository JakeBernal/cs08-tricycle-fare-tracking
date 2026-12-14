// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// Actual application and verified staging wrapper, with an in-memory SQL driver.
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import jwt from 'jsonwebtoken';
import { verifiedRuntimeFixture } from './verifiedRuntimeFixture.js';
Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_NAME:'trike_v2_test',DB_USER:'offline_only',DB_PASSWORD:'offline_only',JWT_SECRET:'portal-offline-secret-'.repeat(4),JWT_EXPIRES_IN:'24h',DEMO_ACCOUNTS_REVIEWED:'true',DEPLOYMENT_MODE:'single-process',NOMINATIM_BASE_URL:'https://geo.invalid',NOMINATIM_USER_AGENT:'TRIKE-Offline',OSRM_BASE_URL:'https://route.invalid'});
delete process.env.TRIKE_DEPLOYMENT;
const httpFetch=globalThis.fetch;
globalThis.fetch=async input=>{const url=new URL(input);if(url.pathname.endsWith('/search')){const start=url.searchParams.get('q').startsWith('Origin');return Response.json([{display_name:start?'Origin A':'Destination B',lat:start?'16':'16.01',lon:start?'120':'120.01'}]);}if(url.pathname.includes('/route/v1/driving/'))return Response.json({code:'Ok',routes:[{distance:5354,duration:528,geometry:{type:'LineString',coordinates:[[120,16],[120.01,16.01]]}}]});throw new Error('Unexpected provider request');};
const {default:pool}=await import('../../src/db/pool.js');
const closePool=pool.end.bind(pool);pool.getConnection=pool.execute=async()=>{throw new Error('Real database access forbidden');};pool.query=undefined;
const {default:events}=await import('../../src/utils/eventBus.js');events.removeAllListeners('activity');
let app;
export async function portalHarness({port=0}={}){
    const f=verifiedRuntimeFixture();pool.execute=f.database.execute;pool.getConnection=f.database.getConnection;
    f.image=await sharp({create:{width:100,height:70,channels:3,background:'#50356d'}}).png().toBuffer();
    Object.assign(process.env,f.env,{TRIKE_SYNTHETIC_IMAGE_SHA256:createHash('sha256').update(f.image).digest('hex')});
    app||= (await import('../../src/app.js')).default;
    const server=app.listen(port,'127.0.0.1');await once(server,'listening');f.base='http://127.0.0.1:'+server.address().port;
    f.close=()=>new Promise(resolve=>server.close(resolve));
    f.request=async(path,{user=103,method='GET',body,headers={},raw}={})=>{
        const token=user?jwt.sign({id:user,role:'admin'},process.env.JWT_SECRET,{expiresIn:'1h'}):null;
        const res=await httpFetch(f.base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},body:raw??(body?JSON.stringify(body):undefined)});
        return{status:res.status,headers:res.headers,data:res.headers.get('content-type')?.includes('application/json')?await res.json():Buffer.from(await res.arrayBuffer())};
    };
    f.registration=(category,email=category+'@valid.test')=>({name:'Ordinary '+category,email,password:'offline-test-password',passenger_category:category,declaration_accepted:true,...(category!=='regular'?{evidence:{document_type:{student:'school_id',pwd:'pwd_id',senior:'birth_certificate'}[category],mime_type:'image/png',filename:'synthetic.png',data:f.image.toString('base64'),synthetic:true,enrollment_ends_at:new Date(Date.now()+7*86400000).toISOString()}}:{})});
    return f;
}
export async function closePortalPool(){globalThis.fetch=httpFetch;await closePool();}
