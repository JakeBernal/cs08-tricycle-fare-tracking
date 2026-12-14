// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import {blobDatabase} from './helpers/blobDatabase.js';
import {passengerActivation,activationAccess} from '../src/services/passengerActivation.js';
import {createEligibilityService} from '../src/services/eligibilityService.js';
import {createDatabasePrivateStore} from '../src/services/databaseDocumentStorage.js';
import {syntheticRegistrationEmails} from '../src/config/stagingRegistration.js';
import {loadMigrations} from '../src/db/migrationRunner.js';
import {stagingCompatibilityV1} from '../src/db/stagingCompatibilityV1.js';
Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_USER:'offline_only',DB_PASSWORD:'offline_only',DB_NAME:'trike_v2_test',JWT_SECRET:'synthetic-activation-secret-'.repeat(3),ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true'});
const {default:pool}=await import('../src/db/pool.js');
const unavailable=async()=>{throw new Error('No actual database allowed');};pool.execute=pool.query=pool.getConnection=unavailable;
const {authenticate}=await import('../src/middleware/auth.js');
const {login}=await import('../src/controllers/authController.js');
const response=()=>({statusCode:200,status(code){this.statusCode=code;return this;},json(value){this.body=value;return this;}});
test('additive activation migration preserves all three existing source and staging checksums',async()=>{
    const migrations=await loadMigrations();assert.equal(migrations.length,4);
    assert.deepEqual(migrations.slice(0,3).map(row=>row.checksum),['cd51496f7d9d0d19e817e6885bfad1f839a6295fec8f5a9b02e44f1a025ec54f','b5fb745ad7b6fe3bfdc4498a0ccb8a14ce1764dff79000d3531605bc224b3d00','2108a0f2a8e9a17c5ae56eccf9b12bbbcf22a5f5f65fcb81dc828e26ea15230f']);
    assert.deepEqual(stagingCompatibilityV1(migrations).slice(0,3),stagingCompatibilityV1(migrations.slice(0,3)));
    assert.equal(migrations[3].tables.length,1);assert.equal(migrations[3].tables[0].name,'passenger_account_activation');
});
test('legacy and Regular accounts stay active; new special accounts start limited without any approval',async()=>{
    const database=blobDatabase(),user={id:1,role:'passenger'};
    assert.equal((await passengerActivation(database,user)).status,'active');
    database.state.activations.push({user_id:1,verification_required:0});assert.equal((await passengerActivation(database,user)).status,'active');
    database.state.activations[0].verification_required=1;assert.equal((await passengerActivation(database,user)).status,'pending_verification');
    assert.equal(database.state.applications.length,0);
});
test('rejection/resubmission/approval, renewal and revocation use current BLOB-backed eligibility atomically',async()=>{
    const database=blobDatabase(),user={id:1,role:'passenger'},service=createEligibilityService({database,storage:createDatabasePrivateStore(),environment:'test',syntheticOnly:true});
    database.state.activations.push({user_id:1,verification_required:1});
    const bytes=await sharp({create:{width:8,height:8,channels:3,background:'#50356d'}}).png().toBuffer();
    async function submit(){const app=await service.createApplication({actorId:1,category:'pwd'}),doc=await service.addDocument({actorId:1,applicationId:app.id,expectedRevision:app.revision,bytes,filename:'synthetic.png',mimeType:'image/png',synthetic:true});return service.transition({actorId:1,applicationId:app.id,expectedRevision:doc.revision,to:'submitted'});}
    const first=await submit();assert.equal((await passengerActivation(database,user)).status,'pending_verification');
    await assert.rejects(service.transition({actorId:1,applicationId:first.id,expectedRevision:first.revision,to:'approved'}),error=>error.statusCode===403);
    await service.transition({actorId:3,applicationId:first.id,expectedRevision:first.revision,to:'rejected',reason:'Correct the synthetic evidence.'});
    assert.equal((await passengerActivation(database,user)).status,'pending_verification');
    const second=await submit();assert.equal(database.state.applications[1].previous_application_id,first.id);
    const approved=await service.transition({actorId:3,applicationId:second.id,expectedRevision:second.revision,to:'approved',validFrom:new Date(Date.now()-60000).toISOString(),validUntil:new Date(Date.now()+86400000).toISOString()});
    assert.equal((await passengerActivation(database,user)).status,'active');
    const renewal=await submit();await service.transition({actorId:3,applicationId:renewal.id,expectedRevision:renewal.revision,to:'rejected',reason:'Synthetic correction.'});
    assert.equal((await passengerActivation(database,user)).status,'active');
    assert.equal((await passengerActivation(database,user,{now:Date.now()+2*86400000})).status,'pending_verification');
    await service.transition({actorId:3,applicationId:approved.id,expectedRevision:approved.revision,to:'revoked',reason:'Synthetic revocation.'});
    assert.equal((await passengerActivation(database,user)).status,'pending_verification');
    assert.equal(database.state.fares[0].total_fare,'20.00');
});
test('pending route allowlist denies full APIs and other profiles while retaining own application access',()=>{
    for(const [method,path,allowed]of [['GET','/api/users/1',true],['GET','/api/users/2',false],['POST','/api/users/1',false],['POST','/api/eligibility/applications',true],['GET','/api/eligibility/documents/1/content',true],['GET','/api/eligibilityevil',false],['GET','/api/admin/eligibility/applications',false],['GET','/api/fares',false],['POST','/api/fares',false],['DELETE','/api/fares/1',false],['GET','/api/routes',false]]){
        const res=response();let next=false;activationAccess({method,originalUrl:path,user:{id:1,role:'passenger',activation:{status:'pending_verification'}}},res,()=>{next=true;});
        assert.equal(next,allowed,path);if(!allowed)assert.equal(res.body.code,'ACCOUNT_VERIFICATION_REQUIRED');
    }
});
test('actual JWT middleware ignores claimed activation/roles and reloads approval on every request',async()=>{
    let approved=false;
    pool.execute=async sql=>sql.includes('FROM passenger_account_activation')?[[{verification_required:1,...(approved?{id:10,category:'pwd',status:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()}: {})}]]:[[{id:1,name:'Synthetic',email:'staging201@synthetic.test',role:'passenger'}]];
    const token=jwt.sign({id:1,role:'admin',activation:{status:'active'}},process.env.JWT_SECRET,{expiresIn:'1h'});
    try{
        for(const [path,allowed]of [['/api/fares',false],['/api/users/1',true],['/api/eligibility/applications',true]]){
            const res=response();let passed=false;await authenticate({headers:{authorization:'Bearer '+token},method:'GET',originalUrl:path},res,error=>{if(error)throw error;passed=true;});assert.equal(passed,allowed);
        }
        approved=true;let passed=false;await authenticate({headers:{authorization:'Bearer '+token},method:'GET',originalUrl:'/api/fares'},response(),error=>{if(error)throw error;passed=true;});assert.equal(passed,true);
        pool.execute=unavailable;await authenticate({headers:{authorization:'Bearer '+token},method:'GET',originalUrl:'/api/fares'},response(),error=>assert.ok(error));
    }finally{pool.execute=unavailable;}
});
test('pending login succeeds with limited account information and no trusted activation JWT claim',async()=>{
    const hash=await bcrypt.hash('synthetic-password',4);
    pool.execute=async sql=>sql.includes('FROM passenger_account_activation')?[[{verification_required:1}]]:[[{id:1,name:'Synthetic',email:'staging201@synthetic.test',role:'passenger',password_hash:hash}]];
    const {default:events}=await import('../src/utils/eventBus.js');events.removeAllListeners('activity');
    try{const res=response();await login({body:{email:'staging201@synthetic.test',password:'synthetic-password'}},res,error=>{throw error;});assert.equal(res.statusCode,200);assert.equal(res.body.user.activation.status,'pending_verification');assert.equal(jwt.decode(res.body.token).activation,undefined);assert.equal(res.body.user.password_hash,undefined);}
    finally{pool.execute=unavailable;}
});
test('synthetic registration email allowlist is bounded, exact and private',()=>{
    assert.deepEqual(syntheticRegistrationEmails({}),[]);
    assert.deepEqual(syntheticRegistrationEmails({TRIKE_STAGING_REGISTRATION_EMAILS:'staging201@synthetic.test, staging202@synthetic.test'}),['staging201@synthetic.test','staging202@synthetic.test']);
    for(const value of ['person@example.com','staging201@synthetic.test.evil',Array(51).fill('staging201@synthetic.test').join(',')])assert.throws(()=>syntheticRegistrationEmails({TRIKE_STAGING_REGISTRATION_EMAILS:value}));
});
