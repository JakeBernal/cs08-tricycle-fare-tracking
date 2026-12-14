// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// Offline browser acceptance only. In-memory records; never use hosted secrets.
import bcrypt from 'bcrypt';
import { portalHarness } from '../helpers/portalHarness.js';
const f=await portalHarness({port:3003});
for(const user of f.state.users)user.password_hash=await bcrypt.hash('offline-preview-passphrase',4);
for(const category of ['regular','student','pwd','senior']){
    const result=await f.request('/api/auth/register',{user:null,method:'POST',body:f.registration(category)});
    if(result.status!==201)throw new Error('Preview registration fixture failed');
}
const student=f.state.applications.find(app=>app.category==='student');
await f.request('/api/admin/eligibility/applications/'+student.id+'/decision',{method:'POST',headers:{'If-Match':'"'+student.revision+'"'},body:{decision:'approved',valid_from:new Date(Date.now()-60000).toISOString(),valid_until:new Date(Date.now()+86400000).toISOString()}});
await f.request('/api/fares',{user:student.user_id,method:'POST',body:{origin:'Origin A',destination:'Destination B'}});
console.log('Offline TRIKE portal preview ready on the designated localhost port. All records are in memory.');
