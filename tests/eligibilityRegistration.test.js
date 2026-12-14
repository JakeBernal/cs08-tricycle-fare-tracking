// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_USER:'offline_only',DB_PASSWORD:'offline_only',DB_NAME:'trike_v2_test',
    JWT_SECRET:'synthetic-registration-key-'.repeat(3),ELIGIBILITY_ENABLED:'true',ELIGIBILITY_SYNTHETIC_ONLY:'true'});
const {default:pool}=await import('../src/db/pool.js');
const noDatabase=async()=>{throw new Error('Unexpected real database attempt.');};pool.query=pool.execute=pool.getConnection=noDatabase;
const {default:eventBus}=await import('../src/utils/eventBus.js');eventBus.removeAllListeners('activity');
const {register}=await import('../src/controllers/authController.js');
const response=()=>({statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}});
async function run(body){const res=response();await register({body},res,error=>{throw error;});return res;}
const input={name:'Synthetic passenger',email:'registration@synthetic.test',password:'synthetic-test-password'};
test('explicit cloud synthetic staging blocks public registration before any database call',async()=>{
    const values={NODE_ENV:'production',TRIKE_DEPLOYMENT:'synthetic-staging',TRIKE_SYNTHETIC_IMAGE_SHA256:'a'.repeat(64),DB_HOST:'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',DB_PORT:'4000',DB_NAME:'trike_v2_staging',DB_SSL:'true',DB_USER:'testprefix.v2_app',DB_PASSWORD:'synthetic-offline-password-only',
        TRIKE_STAGING_PREFIX:'testprefix',TRIKE_STAGING_MARKER:'a'.repeat(64),TRIKE_STAGING_ACK:'synthetic-only-zero-spend',TRIKE_STAGING_HOST:'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',TRIKE_STAGING_PORT:'4000',TRIKE_STAGING_DATABASE:'trike_v2_staging',TRIKE_STAGING_INSTANCE:'trike-v2-staging',ELIGIBILITY_STORAGE_PROVIDER:'database'};
    values.TRIKE_STAGING_REGISTRATION_EMAILS='';
    const previous=Object.fromEntries(Object.keys(values).map(key=>[key,process.env[key]]));
    Object.assign(process.env,values);pool.execute=pool.getConnection=noDatabase;
    try{
        for(const passenger_category of ['regular','student','senior','pwd'])assert.equal((await run({...input,passenger_category})).statusCode,403);
        process.env.TRIKE_STAGING_REGISTRATION_EMAILS='staging201@synthetic.test';
        const synthetic={...input,name:'Synthetic Passenger',email:'staging201@synthetic.test',synthetic_acknowledgement:true};
        for(const tamper of [{email:'human@example.test'},{email:'staging202@synthetic.test'},{name:'Real Person'},{synthetic_acknowledgement:false}])assert.equal((await run({...synthetic,...tamper})).statusCode,403);
        for(const passenger_category of ['regular','student','senior','pwd']){
            let activation;
            pool.execute=async()=>[[]];pool.getConnection=async()=>({async beginTransaction(){},async execute(sql,args){if(sql.includes('passenger_account_activation'))activation=args;return[{insertId:15}];},async commit(){},async rollback(){},release(){}});
            const result=await run({...synthetic,passenger_category,role:'admin',activation:{status:'active'},verification_required:false});
            assert.equal(result.statusCode,201);assert.equal(result.body.user.role,'passenger');
            assert.deepEqual(activation,[15,passenger_category!=='regular']);
            assert.equal(result.body.activation.status,passenger_category==='regular'?'active':'pending_verification');
        }
    }
    finally{for(const [key,value]of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
test('Registration handler supports four categories without creating approvals or tokens',async()=>{
    for(const category of ['regular','student','senior','pwd']){
        const statements=[];let committed=false;
        pool.execute=async()=>[[]];pool.getConnection=async()=>({async beginTransaction(){},async execute(sql,args){statements.push({sql,args});return [{insertId:11}];},async commit(){committed=true;},async rollback(){},release(){}});
        const res=await run({...input,passenger_category:category,role:'admin',status:'approved',active_application_id:123,discount_rate:99});
        assert.equal(res.statusCode,201);assert.equal(committed,true);assert.equal(res.body.user.role,'passenger');assert.equal(res.body.user.passenger_category,category);
        assert.equal(res.body.eligibility.status,'unverified');assert.equal(res.body.token,undefined);assert.equal(statements[0].args[3],'passenger');
        assert.ok(await bcrypt.compare(input.password,statements[0].args[2]));assert.deepEqual(statements[1].args,[11,category]);
        assert.deepEqual(statements[2].args,[11,category!=='regular']);
        assert.ok(!statements.some(statement=>/eligibility_applications|active_application_id/.test(statement.sql)));
    }
    pool.execute=pool.getConnection=noDatabase;
});
test('Invalid/tampered categories fail before any SQL, and omitted category defaults to regular',async()=>{
    pool.execute=pool.getConnection=noDatabase;
    for(const category of ['admin','none','Student',null,{},['student'],true]){const res=await run({...input,passenger_category:category});assert.equal(res.statusCode,400);}
    let declared;pool.execute=async()=>[[]];pool.getConnection=async()=>({async beginTransaction(){},async execute(sql,args){if(sql.includes('passenger_eligibility'))declared=args[1];return [{insertId:12}];},async commit(){},async rollback(){},release(){}});
    assert.equal((await run(input)).statusCode,201);assert.equal(declared,'regular');pool.execute=pool.getConnection=noDatabase;
});
test('Disabled environment preserves regular legacy registration without eligibility-table queries',async()=>{
    process.env.ELIGIBILITY_ENABLED='false';const statements=[];
    pool.execute=async(sql,args)=>{statements.push(sql);return sql.includes('SELECT')?[[]]:[{insertId:13}];};pool.getConnection=noDatabase;
    try{const res=await run(input);assert.equal(res.statusCode,201);assert.ok(!statements.some(sql=>sql.includes('eligibility')));assert.equal((await run({...input,passenger_category:'pwd'})).statusCode,503);}
    finally{process.env.ELIGIBILITY_ENABLED='true';pool.execute=noDatabase;}
});
test('Profile insertion failure rolls back registration; duplicate emails preserve 409 behavior',async()=>{
    let rolled=false;pool.execute=async()=>[[]];pool.getConnection=async()=>({async beginTransaction(){},async execute(sql){if(sql.includes('passenger_eligibility'))throw new Error('Synthetic failure');return [{insertId:14}];},async commit(){throw new Error('Must not commit');},async rollback(){rolled=true;},release(){}});
    await assert.rejects(run(input),/Synthetic failure/);assert.equal(rolled,true);
    pool.execute=async()=>[[{id:14}]];assert.equal((await run(input)).statusCode,409);pool.execute=pool.getConnection=noDatabase;
});
