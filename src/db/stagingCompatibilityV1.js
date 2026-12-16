// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
// Versioned TiDB 8.5 CHECK/FK representation; original manifests are immutable.
import { createHash } from 'node:crypto';
import { ledger } from './migrationSchema.js';
export const STAGING_REPRESENTATION = 'tidb-8.5-implicit-restrict-v1';
export const stagingLedger = Object.freeze({...ledger,name:'schema_migrations_tidb_v1'});
const sources = [
    'cd51496f7d9d0d19e817e6885bfad1f839a6295fec8f5a9b02e44f1a025ec54f',
    'b5fb745ad7b6fe3bfdc4498a0ccb8a14ce1764dff79000d3531605bc224b3d00',
    '2108a0f2a8e9a17c5ae56eccf9b12bbbcf22a5f5f65fcb81dc828e26ea15230f',
    'ee75cb81701b0188abc3a14d70bec1bf218ab3d62ea9b02e22bcfc917d39cd8f',
    '4be7f12985cb92237b592cabcfc44243a6d4a659feebc6c995b5305b18f542ee'
];
export function stagingCompatibilityV1(migrations) {
    if(migrations.length<2 || migrations.length>sources.length || migrations.some((migration,index)=>migration.version!==index+1 || migration.checksum!==sources[index]))throw new Error('Staging representation v1 requires its original versioned sources.');
    return migrations.map(migration=>{
        const tables=migration.tables.map(table=>{
            if(table.name!=='eligibility_applications')return{...table};
            let sql=table.sql;
            const expected=[['user_id'],['reviewed_by'],['previous_application_id','user_id']];
            if(table.foreignKeys.length!==expected.length)throw new Error('Unexpected staging FK representation.');
            for(const [index,key]of table.foreignKeys.entries()){
                if(JSON.stringify(key.columns)!==JSON.stringify(expected[index]) || key.onDelete!=='RESTRICT' || key.onUpdate)throw new Error('Only implicit restrictive FK behavior may be represented.');
                const name='CONSTRAINT `eligibility_applications_fk_'+index+'`';
                let changed=false;
                sql=sql.split('\n').map(line=>{
                    if(!line.includes(name))return line;
                    const replacement=line.replace(/ ON DELETE RESTRICT(,?)$/,'$1');
                    if(replacement===line)throw new Error('Unexpected restrictive staging DDL.');
                    changed=true;return replacement;
                }).join('\n');
                if(!changed)throw new Error('Missing restrictive staging FK.');
            }
            return{...table,sql};
        });
        // Commits to BOTH source checksum and explicitly versioned compiled SQL.
        const checksum=createHash('sha256').update(STAGING_REPRESENTATION+'\n'+migration.checksum+'\n'+tables.map(table=>table.sql).join('\n')).digest('hex');
        return{...migration,name:migration.name+'_tidb_v1',tables,checksum,sourceChecksum:migration.checksum,representation:STAGING_REPRESENTATION};
    });
}
