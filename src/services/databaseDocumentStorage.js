// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// All SQL uses the service's existing transaction. Never opens a second pool.
import { randomBytes, createHash } from 'node:crypto';
import { DocumentError, normalizeImage } from './documentStorage.js';
import { sqlDate } from './eligibilityPolicy.js';
import { stagingDocumentLimits, stagingStorageLimits } from '../config/syntheticStaging.js';
import { demoSampleForHash } from './demoDocuments.js';
let processing=0;
const keyPattern=/^[a-f0-9]{64}$/;
export function createDatabasePrivateStore({now=Date.now,allowedInputHashes=null,allowDemoSamples=false,scope='eligibility'}={}) {
    if(allowedInputHashes!==null&&(!Array.isArray(allowedInputHashes)||!allowedInputHashes.length||allowedInputHashes.some(hash=>!/^[a-f0-9]{64}$/.test(hash))))throw new DocumentError('Approved synthetic fixture hashes required.',503);
    if(!['eligibility','fare_report'].includes(scope))throw new DocumentError('Invalid private storage scope.');
    const config=scope==='fare_report'?{
        quotaInsert:'INSERT INTO fare_report_storage_quota (id) VALUES (1) ON DUPLICATE KEY UPDATE id = id',
        quotaSelect:'SELECT payload_count, payload_bytes FROM fare_report_storage_quota WHERE id = 1 FOR UPDATE',
        quotaUpdate:'UPDATE fare_report_storage_quota',
        findByKey:'SELECT p.evidence_id AS document_id, p.byte_size FROM fare_report_evidence_payloads p JOIN fare_report_evidence e ON e.id = p.evidence_id WHERE e.storage_key = ? FOR UPDATE',
        deletePayload:'DELETE FROM fare_report_evidence_payloads WHERE evidence_id = ?',
        insertPayload:'INSERT INTO fare_report_evidence_payloads (evidence_id, payload, byte_size, created_at, retain_until) VALUES (?, ?, ?, ?, ?)',
        readPayload:'SELECT p.payload FROM fare_report_evidence_payloads p JOIN fare_report_evidence e ON e.id = p.evidence_id WHERE e.storage_key = ? AND p.retain_until > ? FOR UPDATE',
        expired:'SELECT e.id, e.user_id, e.storage_key FROM fare_report_evidence_payloads p JOIN fare_report_evidence e ON e.id = p.evidence_id WHERE p.retain_until <= ? ORDER BY p.evidence_id FOR UPDATE',
        purge:"UPDATE fare_report_evidence SET validation_status = 'purged', purged_at = ? WHERE id = ?",
        purgeLog:['FARE_REPORT_RETENTION_PURGED','Synthetic fare report evidence removed after retention.']
    }:{
        quotaInsert:'INSERT INTO eligibility_storage_quota (id) VALUES (1) ON DUPLICATE KEY UPDATE id = id',
        quotaSelect:'SELECT payload_count, payload_bytes FROM eligibility_storage_quota WHERE id = 1 FOR UPDATE',
        quotaUpdate:'UPDATE eligibility_storage_quota',
        findByKey:'SELECT p.document_id, p.byte_size FROM eligibility_document_payloads p JOIN eligibility_documents d ON d.id = p.document_id WHERE d.storage_key = ? FOR UPDATE',
        deletePayload:'DELETE FROM eligibility_document_payloads WHERE document_id = ?',
        insertPayload:'INSERT INTO eligibility_document_payloads (document_id, payload, byte_size, created_at, retain_until) VALUES (?, ?, ?, ?, ?)',
        readPayload:'SELECT p.payload FROM eligibility_document_payloads p JOIN eligibility_documents d ON d.id = p.document_id WHERE d.storage_key = ? AND p.retain_until > ? FOR UPDATE',
        expired:'SELECT d.id, d.user_id, d.storage_key FROM eligibility_document_payloads p JOIN eligibility_documents d ON d.id = p.document_id WHERE p.retain_until <= ? ORDER BY p.document_id FOR UPDATE',
        purge:"UPDATE eligibility_documents SET validation_status = 'purged', purged_at = ? WHERE id = ?",
        purgeLog:['ELIGIBILITY_RETENTION_PURGED','Synthetic private payload removed after retention.']
    };
    const requireConnection=connection=>{if(!connection?.execute)throw new DocumentError('A private document transaction is required.',503);};
    async function quota(connection){
        requireConnection(connection);
        await connection.execute(config.quotaInsert);
        const [[row]]=await connection.execute(config.quotaSelect);
        if(!row)throw new DocumentError('Private storage quota unavailable.',503);
        return row;
    }
    async function remove(connection,key){
        if(!keyPattern.test(key))throw new DocumentError('Invalid private storage key.');
        await quota(connection);
        const [[row]]=await connection.execute(config.findByKey,[key]);
        if(!row)return;
        await connection.execute(config.deletePayload,[row.document_id]);
        const [result]=await connection.execute(config.quotaUpdate+' SET payload_count = payload_count - 1, payload_bytes = payload_bytes - ? WHERE id = 1 AND payload_count >= 1 AND payload_bytes >= ?',[row.byte_size,row.byte_size]);
        if(result.affectedRows!==1)throw new DocumentError('Private storage accounting mismatch.',503);
    }
    return Object.freeze({
        transactional:true,limits:stagingDocumentLimits,
        async prepare(input){
            if(input.synthetic!==true)throw new DocumentError('Synthetic evidence acknowledgement is required.');
            const hash=Buffer.isBuffer(input.bytes)?createHash('sha256').update(input.bytes).digest('hex'):'';
            const sample=allowDemoSamples&&scope==='eligibility'?demoSampleForHash(hash):null;
            if(sample&&input.documentType!==sample.document_type)throw new DocumentError('Choose the document type that matches this sample, or select a matching sample from the library.');
            if(scope==='fare_report'&&!allowedInputHashes?.includes(hash))throw new DocumentError('Use the unchanged fictional trip note or an operator-approved synthetic image.');
            if(allowedInputHashes&&!allowedInputHashes.includes(hash)&&!sample)throw new DocumentError('Use an unchanged PNG from the sample document library, or an original operator-approved image. Real identification documents and edited samples are not accepted.',400);
            if(processing>=1)throw new DocumentError('Another image is being processed. Please wait a moment and try again.',503);
            processing++;
            try{return{...await normalizeImage(input,stagingDocumentLimits),key:randomBytes(32).toString('hex')};}
            finally{processing--;}
        },
        async write(connection,documentId,image){
            const row=await quota(connection);
            if(Number(row.payload_count)>=stagingStorageLimits.maxPayloads||Number(row.payload_bytes)+image.byteSize>stagingStorageLimits.maxBytes)throw new DocumentError('Private demonstration storage is full. Ask the administrator to check retention cleanup, then try again.',413);
            const timestamp=now();
            await connection.execute(config.insertPayload,
                [documentId,image.bytes,image.byteSize,sqlDate(timestamp),sqlDate(timestamp+stagingStorageLimits.retentionMs)]);
            await connection.execute(config.quotaUpdate+' SET payload_count = payload_count + 1, payload_bytes = payload_bytes + ? WHERE id = 1',[image.byteSize]);
        },
        async read(connection,key){
            requireConnection(connection);if(!keyPattern.test(key))throw new DocumentError('Invalid private storage key.');
            const [[row]]=await connection.execute(config.readPayload,[key,sqlDate(now())]);
            if(!row||!Buffer.isBuffer(row.payload)||row.payload.length>stagingDocumentLimits.maxBytes)throw new DocumentError('Synthetic document unavailable or past retention.',404);
            return row.payload;
        },
        async validateEvidence(connection,documents){
            for(const document of documents){
                const bytes=await this.read(connection,document.storage_key);
                if(bytes.length!==document.byte_size||createHash('sha256').update(bytes).digest('hex')!==document.sha256)throw new DocumentError('Private document integrity check failed.',503);
            }
        },
        remove,
        async cleanup(connection){
            await quota(connection);
            const [rows]=await connection.execute(config.expired,[sqlDate(now())]);
            for(const row of rows){
                await remove(connection,row.storage_key);
                await connection.execute(config.purge,[sqlDate(now()),row.id]);
                await connection.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)',[row.user_id,...config.purgeLog]);
            }
            return rows.length;
        }
    });
}
