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
test('Registration handler supports four categories without creating approvals or tokens',async()=>{
    for(const category of ['regular','student','senior','pwd']){
        const statements=[];let committed=false;
        pool.execute=async()=>[[]];pool.getConnection=async()=>({async beginTransaction(){},async execute(sql,args){statements.push({sql,args});return [{insertId:11}];},async commit(){committed=true;},async rollback(){},release(){}});
        const res=await run({...input,passenger_category:category,role:'admin',status:'approved',active_application_id:123,discount_rate:99});
        assert.equal(res.statusCode,201);assert.equal(committed,true);assert.equal(res.body.user.role,'passenger');assert.equal(res.body.user.passenger_category,category);
        assert.equal(res.body.eligibility.status,'unverified');assert.equal(res.body.token,undefined);assert.equal(statements[0].args[3],'passenger');
        assert.ok(await bcrypt.compare(input.password,statements[0].args[2]));assert.deepEqual(statements[1].args,[11,category]);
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
