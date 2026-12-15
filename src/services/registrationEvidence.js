// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import { EligibilityError, instant } from './eligibilityPolicy.js';
import { createDatabasePrivateStore } from './databaseDocumentStorage.js';
import { createLocalPrivateStore, normalizeImage, requireSyntheticMode } from './documentStorage.js';
export const documentTypes=Object.freeze({student:{school_id:'School ID',school_registration:'Current School Registration Form'},pwd:{pwd_id:'PWD ID'},senior:{birth_certificate:'PSA Birth Certificate',senior_id:'Senior Citizen ID',government_dob_id:'Government ID showing date of birth'}});
export function evidenceType(category,type){
    if(!Object.hasOwn(documentTypes[category]||{},type))throw new EligibilityError('Choose one of the supporting document types for your passenger category.');
    return type;
}
export function recordedDocumentType(reason){return typeof reason==='string'&&reason.startsWith('Evidence type: ')?reason.slice(15):null;}
// Registration accepts the date picker's calendar day, valid through that day
// in Asia/Manila. Persist the existing exclusive UTC instant, not local midnight.
// Keep legacy UTC timestamps working for already released registration clients.
export function registrationEnrollmentEnd(value,now=Date.now()){
    if(value==null||value==='')throw new EligibilityError('Choose the Student enrollment end date.');
    let end;
    if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
        const start=Date.parse(value+'T00:00:00+08:00');
        if(Number.isFinite(start)&&new Date(start+8*3600000).toISOString().slice(0,10)===value)end=start+86400000;
    }else end=instant(value);
    if(!Number.isFinite(end))throw new EligibilityError('Enter a valid enrollment end date in YYYY-MM-DD format.');
    if(end<=now)throw new EligibilityError('Enrollment end date has passed. Choose today or a future date in Philippine Time.');
    return new Date(end).toISOString();
}
export async function prepareRegistrationEvidence(config,category,evidence){
    if(category==='regular'){if(evidence)throw new EligibilityError('Regular accounts do not require a document.');return null;}
    if(!evidence||typeof evidence!=='object')throw new EligibilityError('Upload one supporting synthetic document for your passenger category.');
    const type=evidenceType(category,evidence.document_type);
    if(evidence.synthetic!==true)throw new EligibilityError('Confirm that the image is synthetic and contains no real personal information.');
    requireSyntheticMode(config.environment,config.syntheticOnly,config.staging);
    if(typeof evidence.data!=='string'||evidence.data.length>Math.ceil(config.limits.maxBytes/3)*4||!evidence.data.length||evidence.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(evidence.data))throw new EligibilityError('The image is missing, too large, or could not be read.');
    const bytes=Buffer.from(evidence.data,'base64');
    const enrollmentEndsAt=category==='student'?registrationEnrollmentEnd(evidence.enrollment_ends_at):null;
    const input={bytes,filename:evidence.filename,mimeType:evidence.mime_type,synthetic:true,documentType:type};
    const storage=config.provider==='database'?createDatabasePrivateStore({allowedInputHashes:config.staging?config.syntheticHashes:null,allowDemoSamples:config.staging===true}):await createLocalPrivateStore({...config,syntheticOnly:true});
    const image=storage.transactional?await storage.prepare(input):await normalizeImage(input,config.limits);
    return {storage,image,input,type,enrollmentEndsAt};
}
