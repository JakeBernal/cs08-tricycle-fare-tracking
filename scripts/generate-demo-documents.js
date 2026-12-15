// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
// Build-time fictional assets only. No account inputs, uploads, secrets or DB.
import sharp from 'sharp';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const directory=new URL('../public/assets/demo-documents/',import.meta.url);
await mkdir(directory,{recursive:true});
const types={school_id:'School ID',school_registration:'School Registration Form',pwd_id:'PWD ID',birth_certificate:'PSA Birth Certificate sample',senior_id:'Senior Citizen ID',government_dob_id:'Government ID with date of birth'};
const themes={navy:'#1B3264',purple:'#50356D',magenta:'#B63770'};
const catalog=[];
for(const [type,label]of Object.entries(types))for(const [index,[theme,color]]of Object.entries(themes).entries()){
    const id=type+'-'+theme,filename=id+'.png',persona='Fictional Passenger '+String(index+1).padStart(3,'0');
    const detail=type.startsWith('school_')?'ENROLLMENT: demonstration review exercise':type==='pwd_id'?'CATEGORY: PWD demonstration - no diagnosis': 'DATE OF BIRTH: 01 Jan 1950 - fictional';
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="960" height="640" fill="#FAF5F9"/><rect width="960" height="115" fill="${color}"/><g font-family="sans-serif"><text x="35" y="48" font-size="22" fill="white">TRIKE CS-08 / FICTIONAL WORKFLOW SAMPLE</text><text x="35" y="90" font-size="28" fill="white">${label}</text><rect x="35" y="150" width="180" height="220" rx="12" fill="#e5ddeb"/><circle cx="125" cy="220" r="37" fill="${color}"/><path d="M65 335 Q65 265 125 265 Q185 265 185 335Z" fill="${color}"/><text x="250" y="180" font-size="18" fill="#50356D">FAKE APPLICANT - NO REAL PERSONAL DATA</text><text x="250" y="230" font-size="31" fill="#1B3264">${persona}</text><text x="250" y="280" font-size="18" fill="#50356D">SAMPLE REFERENCE: DEMO-${index+1}</text><text x="250" y="325" font-size="17" fill="#50356D">${detail}</text><text x="35" y="425" font-size="33" font-weight="bold" fill="#B63770">FICTIONAL SAMPLE - NOT VALID IDENTIFICATION</text><text x="35" y="470" font-size="20" fill="#1B3264">No official issuer, government seal, real ID number or signature.</text><text x="35" y="510" font-size="20" fill="#1B3264">Dates and document consistency require manual administrator review.</text><rect x="25" y="548" width="910" height="68" fill="${color}"/><text x="45" y="590" font-size="24" fill="white">DEMONSTRATION ONLY / NO LEGAL OR DISCOUNT ENTITLEMENT</text></g></svg>`;
    const bytes=await sharp(Buffer.from(svg)).png().toBuffer();
    await writeFile(new URL(filename,directory),bytes);
    catalog.push({id,document_type:type,label,theme,persona,url:'/assets/demo-documents/'+filename,sha256:createHash('sha256').update(bytes).digest('hex')});
}
await writeFile(new URL('../src/config/demoDocuments.json',import.meta.url),JSON.stringify(catalog,null,2)+'\n');
console.log('Generated '+catalog.length+' fictional PNG samples and their trusted manifest.');
