// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
// The reviewed build manifest approves fixed, wholly fictional image content.
// A watermark/filename/checkbox alone is never evidence that an upload is safe.
import catalog from '../config/demoDocuments.json' with {type:'json'};
const types=new Set(['school_id','school_registration','pwd_id','birth_certificate','senior_id','government_dob_id']);
if(!Array.isArray(catalog)||catalog.length!==18||catalog.some(sample=>!types.has(sample.document_type)||!/^[a-f0-9]{64}$/.test(sample.sha256)||sample.url!=='/assets/demo-documents/'+sample.id+'.png'||!/^[a-z_]+-(navy|purple|magenta)$/.test(sample.id)))throw new Error('Invalid reviewed demonstration document catalog.');
const byHash=new Map(catalog.map(sample=>[sample.sha256,Object.freeze({...sample})]));
if(byHash.size!==catalog.length)throw new Error('Duplicate demonstration document fingerprints.');
export const demoSampleForHash=hash=>byHash.get(hash);
export const publicDemoDocuments=Object.freeze(catalog.map(({sha256,...sample})=>Object.freeze(sample)));
