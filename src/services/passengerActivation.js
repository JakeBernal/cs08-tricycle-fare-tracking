// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import { eligibilityWithRecovery } from './approvalLookup.js';
export async function passengerActivation(database,user,{enabled=true,now=Date.now()}={}){
    const active={status:'active',verification_required:false,reason:null};
    if(!enabled||user.role!=='passenger')return active;
    const [[row]]=await database.execute(`SELECT r.verification_required, p.user_id AS profile_user_id, a.id, a.category, a.status,
        CAST(a.valid_from AS CHAR) AS valid_from, CAST(a.valid_until AS CHAR) AS valid_until
        FROM passenger_account_activation r LEFT JOIN passenger_eligibility p ON p.user_id = r.user_id
        LEFT JOIN eligibility_applications a ON a.id = p.active_application_id AND a.user_id = r.user_id WHERE r.user_id = ?`,[user.id]);
    // Missing rows belong to existing accounts: no inferred verification/backfill.
    if(!row||Number(row.verification_required)!==1)return active;
    // A lost or stale pointer is repaired read-only; superseded, revoked and
    // future-dated approvals are still refused by effectiveEligibility.
    const effective=await eligibilityWithRecovery(database,user.id,row,now,{recover:row.profile_user_id!=null});
    return {status:effective.status==='approved'?'active':'pending_verification',verification_required:true,reason:effective.status==='approved'?null:effective.status};
}
export function limitedPassengerRoute(req){
    const path=String(req.originalUrl||'').split('?')[0];
    return /^\/api\/eligibility(?:\/|$)/.test(path)||
        req.method==='GET'&&path.replace(/\/$/,'')==='/api/users/'+req.user.id;
}
export function activationAccess(req,res,next){
    if(req.user?.activation?.status==='pending_verification'&&!limitedPassengerRoute(req))return res.status(403).json({error:'Verification Required',message:'Complete passenger verification before using full account features.',statusCode:403,code:'ACCOUNT_VERIFICATION_REQUIRED'});
    next();
}
