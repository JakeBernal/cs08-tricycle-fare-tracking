// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import { STAGING, stagingConfig, verifyStagingTarget } from '../db/stagingMigrations.js';
export const stagingDocumentLimits = Object.freeze({maxBytes:524288,maxWidth:1024,maxHeight:1024,maxPixels:1048576,maxFiles:2});
export const stagingStorageLimits = Object.freeze({maxPayloads:200,maxBytes:104857600,retentionMs:7*86400000});
export function syntheticFixtureHashes(value){
    const hashes=typeof value==='string'?value.split(','):[];
    if(!hashes.length||hashes.length>16||hashes.some(hash=>!/^[a-f0-9]{64}$/.test(hash)))throw new Error('Approved synthetic fixture hashes required.');
    return Object.freeze([...new Set(hashes)]);
}

export function stagingRuntimePolicy(env=process.env) {
    if(env.TRIKE_DEPLOYMENT!=='synthetic-staging')return null;
    syntheticFixtureHashes(env.TRIKE_SYNTHETIC_IMAGE_SHA256);
    if(!['test','production'].includes(env.NODE_ENV)||env.DB_HOST!==STAGING.host||env.DB_PORT!=='4000'||env.DB_NAME!==STAGING.database||
        env.DB_SSL!=='true'||env.DB_USER!==env.TRIKE_STAGING_PREFIX+'.v2_app'||env.DB_USER.length>32||
        env.ELIGIBILITY_ENABLED!=='true'||env.ELIGIBILITY_SYNTHETIC_ONLY!=='true'||env.ELIGIBILITY_STORAGE_PROVIDER!=='database')throw new Error('Synthetic staging runtime configuration rejected.');
    // Reuse all exact target/marker/TLS configuration validation. Never use the
    // migration account in the web process; its temporary identity is not opened.
    const policy=stagingConfig({...env,NODE_ENV:'test',TRIKE_STAGING_USER:env.TRIKE_STAGING_PREFIX+'.v2_migrator',TRIKE_STAGING_PASSWORD:env.DB_PASSWORD});
    return {...policy,purpose:'runtime',logicalUser:'v2_app',connection:{...policy.connection,user:env.DB_USER}};
}
export function verifiedRuntimePool(pool,policy) {
    const database={
        async getConnection(){const connection=await pool.getConnection();try{await verifyStagingTarget(connection,policy);return connection;}catch(error){connection.release();throw error;}},
        async execute(sql,params){const connection=await database.getConnection();try{return await connection.execute(sql,params);}finally{connection.release();}},
        end:()=>pool.end()
    };
    return database;
}
