// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { pathToFileURL } from 'node:url';
import { stagingConfig, stagingOptions, openStagingConnection, runStagingMigrations } from '../src/db/stagingMigrations.js';
import { STAGING_REPRESENTATION, stagingLedger } from '../src/db/stagingCompatibilityV1.js';
export async function main(args=process.argv.slice(2),env=process.env) {
    let connection;
    try {
        const options=stagingOptions(args),policy=stagingConfig(env);
        connection=await openStagingConnection(policy);
        const plan=await runStagingMigrations(connection,policy,options);
        console.log('Representation: '+STAGING_REPRESENTATION+'; ledger: '+stagingLedger.name+'; original ledger is read-only.');
        for (const item of plan) console.log(item.version+': '+item.action+' '+item.table);
        console.log(options.apply ? 'Staging migrations verified and recorded.' : 'Read-only staging plan; no writes performed.');
        return true;
    } catch {
        console.error('Staging migration stopped. Check private target, TLS, restricted grants, ownership marker, schema and ledger. No driver details printed.');
        return false;
    } finally { if(connection) await connection.end().catch(()=>{}); }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&!await main())process.exitCode=1;
