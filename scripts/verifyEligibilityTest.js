// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Explicitly approved, marker-guarded disposable local DB only. Never loads .env.
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import sharp from 'sharp';
import bcrypt from 'bcrypt';
import { loadMigrations, runMigrations, verifyMigrationTarget } from '../src/db/migrationRunner.js';
import { createLocalPrivateStore } from '../src/services/documentStorage.js';
import { createEligibilityService } from '../src/services/eligibilityService.js';
import { provisionReviewer } from '../src/db/provisionEligibilityReviewer.js';
import { privateTestAcl } from './privateTestFiles.js';
import { databaseAuthenticationOptions } from '../src/config/databaseAuthentication.js';

const databaseName = 'trike_v2_test';
const resetOrder = ['passenger_account_activation','eligibility_document_payloads','eligibility_storage_quota','eligibility_events','eligibility_documents','passenger_eligibility','eligibility_applications','eligibility_reviewers',
    'fare_calculations','route_history','fare_settings','activity_logs','users','schema_migrations'];
export async function readTestConfig(filename) {
    if (!path.isAbsolute(filename) || path.basename(filename) !== 'test-config.json' || !path.basename(path.dirname(filename)).startsWith('trike-v2-test-')) throw new Error('Unexpected test configuration path.');
    privateTestAcl(path.dirname(filename));
    privateTestAcl(filename);
    const config = JSON.parse(await readFile(filename,'utf8'));
    if (config.host !== '127.0.0.1' || config.port !== 3306 || config.database !== databaseName || config.user !== 'trike_migrator_v2_test' || config.fixtureUser !== 'trike_fixture_v2_test' ||
        ![config.password,config.fixturePassword,config.marker].every(value=>/^[a-f0-9]{64}$/.test(value))) throw new Error('Unexpected disposable configuration.');
    return config;
}
export async function verifyIsolatedDatabase(config) {
    if (config.database !== databaseName || config.host !== '127.0.0.1') throw new Error('Only trike_v2_test on localhost is allowed.');
    process.env.NODE_ENV='test';
    // Use pinned RSA authentication for isolated local MySQL testing.
const authOptions = databaseAuthenticationOptions({
    NODE_ENV: 'development',
    DB_HOST: config.host,
    DB_SERVER_PUBLIC_KEY_PATH: process.env.DB_SERVER_PUBLIC_KEY_PATH
});

const options = {
    host: config.host,
    port: config.port,
    database: databaseName,
    connectTimeout: 10000,
    dateStrings: true,
    timezone: 'Z',
    multipleStatements: false,
    ...authOptions
};
    const migrationConfig = {...options,user:config.user,password:config.password};
    let fixture, migration, pool, directory, stage='target verification'; const passed=[];
    const mark = name => {passed.push(name);console.log('PASS: '+name);};
    async function guard() {
        const [[identity]]=await fixture.execute('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
        if(identity.db!==databaseName || identity.account.split('@')[0]!==config.fixtureUser || !/^8\.0\./.test(identity.version))throw new Error('Unexpected fixture server identity.');
        const [[row]]=await fixture.execute('SELECT marker FROM trike_test_guard WHERE id = 1');
        if(row?.marker!==config.marker)throw new Error('Disposable ownership marker mismatch.');
    }
    async function reset() {
        await guard();
        const [tables] = await fixture.execute('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
        if (tables.some(table => ![...resetOrder,'trike_test_guard'].includes(table.name))) throw new Error('Unrecognized tables; refusing fixture reset.');
        for(const table of resetOrder)await fixture.execute('DROP TABLE IF EXISTS `'+table+'`');
    }
    async function legacySchema() {
        const source=await readFile(new URL('../src/db/schema.sql',import.meta.url),'utf8');
        for(const sql of source.replace(/^--.*$/gm,'').split(';').map(value=>value.trim()).filter(Boolean))await fixture.execute(sql);
    }
    async function seed() {
        const hash=await bcrypt.hash(randomBytes(32).toString('hex'),10);
        for(const [id,role]of[[101,'passenger'],[102,'passenger'],[103,'admin'],[104,'admin']])await fixture.execute('INSERT INTO users (id,name,email,password_hash,role) VALUES (?, ?, ?, ?, ?)',[id,'Synthetic account '+id,'account'+id+'@synthetic.test',hash,role]);
        await fixture.execute(`INSERT INTO fare_settings (id,base_fare,included_km,rate_per_km,minimum_fare,student_discount,senior_discount,pwd_discount,is_active,updated_by) VALUES (701,15,1,5,15,20,20,20,FALSE,103),(702,15,1,6,15,20,20,20,TRUE,103)`);
        await fixture.execute(`INSERT INTO route_history (id,user_id,origin_name,destination_name,origin_lat,origin_lon,destination_lat,destination_lon,distance_km) VALUES (501,101,'Synthetic origin','Synthetic destination',15.8,120.2,15.9,120.3,3)`);
        await fixture.execute(`INSERT INTO fare_calculations (id,user_id,route_id,fare_setting_id,discount_type,base_fare,additional_charge,subtotal,discount_amount,total_fare) VALUES (801,101,501,701,'student',15,10,25,5,20)`);
        await fixture.execute("INSERT INTO activity_logs (user_id,action,description) VALUES (101,'SYNTHETIC_FIXTURE','Disposable preservation fixture.')");
    }
    async function snapshot() {
        const result={};for(const table of ['users','fare_settings','route_history','fare_calculations','activity_logs'])[result[table]]=await fixture.execute('SELECT * FROM `'+table+'` ORDER BY id');return result;
    }
    try {
        fixture = await mysql.createConnection({...options,user:config.fixtureUser,password:config.fixturePassword});
        migration = await mysql.createConnection(migrationConfig);
        pool = mysql.createPool({...migrationConfig,connectionLimit:4});
        await guard();await verifyMigrationTarget(migration,migrationConfig);const migrations=await loadMigrations();
        stage='fresh installation';await reset();await runMigrations(migration,migrationConfig,{apply:true,migrations});
        const [[count]]=await fixture.execute('SELECT COUNT(*) AS total FROM schema_migrations WHERE status = ?',['applied']);assert.equal(Number(count.total),migrations.length);mark('fresh installation from empty disposable schema');
        stage='repeat execution';await runMigrations(migration,migrationConfig,{apply:true,migrations});mark('repeat execution verifies existing schema');
        stage='legacy preservation';await reset();await legacySchema();await seed();const before=await snapshot();
        await runMigrations(migration,migrationConfig,{apply:true,migrations});assert.deepEqual(await snapshot(),before);
        const [[profiles]]=await fixture.execute('SELECT COUNT(*) AS total FROM passenger_eligibility');assert.equal(Number(profiles.total),0);mark('populated legacy upgrade preserves IDs, hashes, routes, fares and settings versions');
        stage='interrupted DDL';await reset();await legacySchema();await seed();let interrupted=false;
        const interruptedConnection={execute:async(sql,params)=>{const result=await migration.execute(sql,params);if(!interrupted&&sql.startsWith('CREATE TABLE IF NOT EXISTS `eligibility_applications`')){interrupted=true;throw new Error('Synthetic lost DDL acknowledgement');}return result;}};
        await assert.rejects(runMigrations(interruptedConnection,migrationConfig,{apply:true,migrations}));assert.equal(interrupted,true);
        const interruptedBefore=await snapshot();await runMigrations(migration,migrationConfig,{apply:true,migrations});assert.deepEqual(await snapshot(),interruptedBefore);mark('interrupted DDL recovery preserves populated fixtures');
        stage='reviewer provisioning';await provisionReviewer(fixture,{reviewerId:103,grantorId:104});mark('controlled synthetic reviewer provisioning');
        directory=await mkdtemp(path.join(tmpdir(),'trike-v2-db-images-'));
        const storage=await createLocalPrivateStore({root:directory,environment:'test',syntheticOnly:true});
        const service=createEligibilityService({database:pool,storage,environment:'test',syntheticOnly:true});
        assert.equal((await service.getEligibility(101)).category,'regular');
        const image=await sharp({create:{width:8,height:8,channels:3,background:'#50356d'}}).png().toBuffer();
        const future=new Date(Date.now()+20*86400000).toISOString();
        async function submitted(actorId=101) {
            const app=await service.createApplication({actorId,category:'student',enrollmentEndsAt:future});
            const doc=await service.addDocument({actorId,applicationId:app.id,expectedRevision:app.revision,bytes:image,filename:'synthetic.png',mimeType:'image/png',synthetic:true});
            return {...await service.transition({actorId,applicationId:app.id,expectedRevision:doc.revision,to:'submitted'}),documentId:doc.id};
        }
        const app=await submitted();const approval={actorId:103,applicationId:app.id,expectedRevision:app.revision,to:'approved',validFrom:new Date(Date.now()-60000).toISOString(),validUntil:new Date(Date.now()+86400000).toISOString()};
        stage='concurrent decisions';const outcomes=await Promise.allSettled([service.transition(approval),service.transition(approval)]);
        assert.equal(outcomes.filter(result=>result.status==='fulfilled').length,1);assert.equal(outcomes.find(result=>result.status==='rejected').reason.statusCode,409);mark('two real concurrent decisions yield one approval and one stale conflict');
        stage='foreign keys';const other=await service.createApplication({actorId:102,category:'pwd'});
        await assert.rejects(fixture.execute('UPDATE passenger_eligibility SET active_application_id = ? WHERE user_id = ?',[other.id,101]),error => ['ER_NO_REFERENCED_ROW', 'ER_NO_REFERENCED_ROW_2'].includes(error.code)
    && error.sqlState === '23000');mark('cross-owner active approval foreign key rejects tampering');
        stage='unique approval';await assert.rejects(fixture.execute(`INSERT INTO eligibility_applications (user_id,category,status,attempt_number,reviewed_by,valid_from,valid_until,created_at) VALUES (101,'pwd','approved',99,103,UTC_TIMESTAMP(3),DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 1 DAY),UTC_TIMESTAMP(3))`),error=>error.code==='ER_DUP_ENTRY');mark('database unique constraint rejects a second approved application');
        stage='self review';await assert.rejects(service.transition({...approval,actorId:101}),error=>error.statusCode===403);mark('self-review and unauthorized approval rejected');
        stage='private evidence';assert.deepEqual((await service.readDocument({actorId:103,documentId:app.documentId})).bytes,await storage.read((await fixture.execute('SELECT storage_key FROM eligibility_documents WHERE id = ?',[app.documentId]))[0][0].storage_key));
        await assert.rejects(service.readDocument({actorId:102,documentId:app.documentId}),error=>error.statusCode===403);mark('private evidence ownership, reviewer access and read audit');
        stage='renewal';const renewal=await submitted();await service.transition({actorId:103,applicationId:renewal.id,expectedRevision:renewal.revision,to:'rejected',reason:'Synthetic correction requested.'});assert.equal((await service.getEligibility(101)).applicationId,app.id);mark('rejected renewal retains an existing valid approval');
        stage='transaction rollback';const replacement=await submitted();const [[beforeApp]]=await fixture.execute('SELECT status,revision FROM eligibility_applications WHERE id = ?',[app.id]);
        const failurePool={getConnection:async()=>{const connection=await pool.getConnection();return {beginTransaction:()=>connection.beginTransaction(),commit:()=>connection.commit(),rollback:()=>connection.rollback(),release:()=>connection.release(),destroy:()=>connection.destroy(),execute:(sql,params)=>sql.startsWith('INSERT INTO eligibility_events')?Promise.reject(new Error('Synthetic audit interruption')):connection.execute(sql,params)};}};
        const failingService=createEligibilityService({database:failurePool,storage,environment:'test',syntheticOnly:true});
        await assert.rejects(failingService.transition({...approval,applicationId:replacement.id,expectedRevision:replacement.revision}));
        const [[afterApp]]=await fixture.execute('SELECT status,revision FROM eligibility_applications WHERE id = ?',[app.id]);assert.deepEqual(afterApp,beforeApp);assert.equal((await service.getEligibility(101)).applicationId,app.id);mark('actual SQL rollback restores approval/supersession when audit fails');
        stage='historical preservation after lifecycle';const after=await snapshot();assert.deepEqual(after.fare_calculations,interruptedBefore.fare_calculations);assert.deepEqual(after.fare_settings,interruptedBefore.fare_settings);assert.deepEqual(after.route_history,interruptedBefore.route_history);assert.deepEqual(after.users,interruptedBefore.users);mark('historical accounts, fares, routes and rate versions unchanged after lifecycle operations');
        return {passed,version:(await fixture.execute('SELECT VERSION() AS version'))[0][0].version};
    } catch(error) {
        const safe=error.message?.startsWith('Schema drift in ')?error.message:error.code || error.name;
        throw new Error('Isolated verification failed at '+stage+' ('+safe+'). Credentials and SQL values omitted.');
    } finally {
        if(pool)await pool.end();if(migration)await migration.end().catch(()=>{});if(fixture)await fixture.end().catch(()=>{});
        if(directory){if(path.dirname(path.resolve(directory))!==path.resolve(tmpdir())||!path.basename(directory).startsWith('trike-v2-db-images-'))throw new Error('Unexpected temporary cleanup target.');await rm(directory,{recursive:true,force:true});}
    }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const args=process.argv.slice(2),filename=args.find(arg=>arg.startsWith('--config='))?.slice(9);
    if(args.length!==3||!filename||!args.includes('--confirm=trike_v2_test')||!args.includes('--reset-synthetic-tables')){console.error('Use --config=<private test-config.json path> --confirm=trike_v2_test --reset-synthetic-tables; resets only marker-owned synthetic tables.');process.exitCode=1;}
    else try{const result=await verifyIsolatedDatabase(await readTestConfig(filename));console.log('Verified '+result.passed.length+' checks on MySQL '+result.version+'. Temporary synthetic images removed. Test schema retained for review.');}
    catch(error){console.error(error.message.startsWith('Isolated verification failed')?error.message:'Disposable verification stopped before completion; inspect target privately.');process.exitCode=1;}
}
