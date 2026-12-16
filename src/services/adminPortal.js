// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import { EligibilityError, requireId } from './eligibilityPolicy.js';
import { epochIso, utcIso } from '../utils/timestamps.js';
const live = alias => `${alias}.status = 'approved' AND ${alias}.valid_from <= UTC_TIMESTAMP(3) AND ${alias}.valid_until > UTC_TIMESTAMP(3)`;
const ended = alias => `${alias}.status = 'approved' AND ${alias}.valid_until <= UTC_TIMESTAMP(3)`;
// `v` is the unique approved application (generated approved_user_id). It keeps
// this directory consistent with the account access the passenger actually has,
// including an approval whose active_application_id pointer was lost.
const approved = `(${live('a')} OR ${live('v')})`;
const accountSelect=`SELECT u.id,u.name,u.email,u.role,COALESCE(p.declared_category,'regular') AS passenger_category,
    UNIX_TIMESTAMP(u.created_at) AS registered_epoch, l.last_login_epoch,
    CASE WHEN u.role='admin' OR COALESCE(r.verification_required,0)=0 OR (${approved}) THEN 'active' ELSE 'pending_verification' END AS activation_status,
    CASE WHEN u.role='admin' THEN 'not_applicable' WHEN ${approved} THEN 'verified'
        WHEN ${ended('a')} OR ${ended('v')} THEN 'expired'
        WHEN c.status='submitted' THEN 'pending' WHEN c.status='rejected' THEN 'rejected'
        WHEN c.status='revoked' THEN 'revoked' WHEN c.status='draft' THEN 'draft' ELSE 'unverified' END AS verification_status
    FROM users u LEFT JOIN passenger_eligibility p ON p.user_id=u.id
    LEFT JOIN passenger_account_activation r ON r.user_id=u.id
    LEFT JOIN eligibility_applications a ON a.id=p.active_application_id AND a.user_id=u.id
    LEFT JOIN eligibility_applications v ON v.approved_user_id=p.user_id
    LEFT JOIN eligibility_applications c ON c.id=p.current_application_id AND c.user_id=u.id
    LEFT JOIN (SELECT user_id,MAX(UNIX_TIMESTAMP(created_at)) AS last_login_epoch FROM activity_logs WHERE action='USER_LOGIN' GROUP BY user_id) l ON l.user_id=u.id`;
export function portalPage(query={}){
    const number=(value,fallback,max)=>{if(value===undefined)return fallback;if(typeof value!=='string'||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<1||Number(value)>max)throw new EligibilityError('Choose a valid page and page size.');return Number(value);};
    const page=number(query.page,1,1000000),size=number(query.page_size,10,50);
    if(query.q!==undefined&&(typeof query.q!=='string'||query.q.trim().length>150))throw new EligibilityError('Search must be at most 150 characters.');
    return {page,size,offset:(page-1)*size,q:query.q?.trim()||''};
}
const account=row=>{const {registered_epoch,last_login_epoch,...safe}=row;return {...safe,passenger_category:row.role==='admin'?null:row.passenger_category,registered_at:epochIso(registered_epoch),last_login_at:epochIso(last_login_epoch)};};
const choices=(value,allowed,label)=>{if(value!==undefined&&value!==''&&(typeof value!=='string'||!allowed.includes(value)))throw new EligibilityError('Choose a valid '+label+'.');return value||'';};
export const activitySelect=`SELECT CONCAT('log:',l.id) AS event_id,l.user_id,u.name,u.email,p.declared_category AS category,
    l.action,l.description,UNIX_TIMESTAMP(l.created_at) AS occurred_epoch FROM activity_logs l
    LEFT JOIN users u ON u.id=l.user_id LEFT JOIN passenger_eligibility p ON p.user_id=l.user_id
    UNION ALL
    SELECT CONCAT('verification:',e.id),a.user_id,u.name,u.email,a.category,
    CASE WHEN e.event_type='created' AND a.previous_application_id IS NOT NULL THEN 'APPLICATION_RESUBMITTED' ELSE UPPER(e.event_type) END,
    CASE e.event_type WHEN 'created' THEN CASE WHEN a.previous_application_id IS NOT NULL THEN 'Linked resubmission created' ELSE 'Verification application created' END
    WHEN 'document_added' THEN CONCAT('Synthetic supporting document submitted',COALESCE(CONCAT(' — ',e.reason),''))
    WHEN 'submitted' THEN 'Verification application submitted for review' WHEN 'approved' THEN 'Verification approved'
    WHEN 'rejected' THEN CONCAT('Verification rejected: ',COALESCE(e.reason,'')) WHEN 'revoked' THEN CONCAT('Verification revoked: ',COALESCE(e.reason,''))
    WHEN 'withdrawn' THEN 'Verification application withdrawn' ELSE 'Previous approval superseded' END,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01 00:00:00',e.created_at)/1000000 FROM eligibility_events e
    JOIN eligibility_applications a ON a.id=e.application_id JOIN users u ON u.id=a.user_id
    WHERE e.event_type IN ('created','document_added','submitted','approved','rejected','revoked','withdrawn','superseded')`;
export function createAdminPortal(database){
    async function users(query={},id=null){
        const options=portalPage(query),parameters=[],clauses=[];
        const role=choices(query.role,['passenger','admin'],'role'),category=choices(query.category,['regular','student','pwd','senior'],'category');
        const status=choices(query.status,['active','pending_verification','verified','pending','rejected','revoked','expired','draft','unverified'],'status');
        if(id){clauses.push('t.id=?');parameters.push(requireId(id));}
        if(options.q){clauses.push('(LOCATE(LOWER(?),LOWER(t.name))>0 OR LOCATE(LOWER(?),LOWER(t.email))>0)');parameters.push(options.q,options.q);}
        if(role){clauses.push('t.role=?');parameters.push(role);}
        if(category){clauses.push("t.role='passenger' AND t.passenger_category=?");parameters.push(category);}
        if(status){clauses.push(['active','pending_verification'].includes(status)?'t.activation_status=?':'t.verification_status=?');parameters.push(status);}
        const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
        const [[count]]=await database.execute(`/* portal:users-count */ SELECT COUNT(*) AS total FROM (${accountSelect}) t${where}`,parameters);
        const [rows]=await database.execute(`/* portal:users */ SELECT * FROM (${accountSelect}) t${where} ORDER BY t.id DESC LIMIT ${options.size} OFFSET ${options.offset}`,parameters);
        return {users:rows.map(account),total:Number(count.total),page:options.page,page_size:options.size};
    }
    async function activities(query={}){
        const options=portalPage(query),parameters=[],where=[];
        if(options.q){where.push('(LOCATE(LOWER(?),LOWER(COALESCE(t.name,\'\')))>0 OR LOCATE(LOWER(?),LOWER(COALESCE(t.email,\'\')))>0 OR LOCATE(LOWER(?),LOWER(t.description))>0)');parameters.push(options.q,options.q,options.q);}
        if(query.action){if(typeof query.action!=='string'||!/^[A-Z_]{1,50}$/.test(query.action))throw new EligibilityError('Choose a valid action.');where.push('t.action=?');parameters.push(query.action);}
        for(const key of ['from','until'])if(query[key]){
            if(typeof query[key]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(query[key]))throw new EligibilityError('Choose a valid date.');
            const ms=Date.parse(query[key]+'T00:00:00+08:00');if(!Number.isFinite(ms)||new Date(ms+8*3600000).toISOString().slice(0,10)!==query[key])throw new EligibilityError('Choose a valid date.');
            where.push(`t.occurred_epoch ${key==='from'?'>=':'<'} ?`);parameters.push((ms+(key==='until'?86400000:0))/1000);
        }
        if(query.from&&query.until&&query.from>query.until)throw new EligibilityError('The end date must follow the start date.');
        const clause=where.length?' WHERE '+where.join(' AND '):'';
        const [[count]]=await database.execute(`/* portal:activity-count */ SELECT COUNT(*) AS total FROM (${activitySelect}) t${clause}`,parameters);
        const [rows]=await database.execute(`/* portal:activity */ SELECT * FROM (${activitySelect}) t${clause} ORDER BY occurred_epoch DESC,event_id DESC LIMIT ${options.size} OFFSET ${options.offset}`,parameters);
        return {events:rows.map(({occurred_epoch,...row})=>({...row,occurred_at:epochIso(occurred_epoch)})),total:Number(count.total),page:options.page,page_size:options.size};
    }
    return {users,activities,async detail(id){
        requireId(id);
        const result=await users({},id);if(!result.users.length)throw new EligibilityError('Account not found.',404);
        const [applications]=await database.execute(`/* portal:account-history */ SELECT id,category,status,decision_reason,previous_application_id,
            CAST(submitted_at AS CHAR) AS submitted_at,CAST(valid_from AS CHAR) AS valid_from,CAST(valid_until AS CHAR) AS valid_until FROM eligibility_applications WHERE user_id=? ORDER BY id DESC LIMIT 100`,[id]);
        return {user:result.users[0],applications:applications.map(row=>({...row,submitted_at:utcIso(row.submitted_at),valid_from:utcIso(row.valid_from),valid_until:utcIso(row.valid_until)})),history_limit:100};
    },async overview(){
        const [[stats]]=await database.execute(`/* portal:summary */ SELECT COUNT(*) AS totalUsers,
            SUM(role='passenger') AS passengers,SUM(role='admin') AS administrators,
            SUM(role='passenger' AND passenger_category='regular') AS regular,SUM(role='passenger' AND passenger_category='student') AS student,
            SUM(role='passenger' AND passenger_category='pwd') AS pwd,SUM(role='passenger' AND passenger_category='senior') AS senior,
            SUM(role='passenger' AND verification_status='verified') AS verified FROM (${accountSelect}) t`);
        const [applications]=await database.execute(`/* portal:application-counts */ SELECT status,COUNT(*) AS total,SUM(status='approved' AND valid_until<=UTC_TIMESTAMP(3)) AS expired FROM eligibility_applications GROUP BY status`);
        const [[fares]]=await database.execute('SELECT COUNT(*) AS total_calculations, COALESCE(SUM(total_fare),0) AS estimated_fares FROM fare_calculations');
        const counts=Object.fromEntries(applications.map(row=>[row.status,Number(row.total)]));
        const recent=await activities({page_size:'8'});
        return {stats:Object.fromEntries(Object.entries(stats).map(([key,value])=>[key,Number(value)||0])),applications:{pending:counts.submitted||0,rejected:counts.rejected||0,revoked:counts.revoked||0,expired:applications.reduce((sum,row)=>sum+Number(row.expired||0),0)},fares:{count:Number(fares.total_calculations),estimated_total:Number(fares.estimated_fares)},recent:recent.events};
    }};
}
