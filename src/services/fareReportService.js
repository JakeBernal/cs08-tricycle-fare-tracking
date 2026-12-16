// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
import {createHash, randomBytes} from 'node:crypto';
import {createDatabasePrivateStore} from './databaseDocumentStorage.js';
import {requireSyntheticMode} from './documentStorage.js';
import {sqlDate} from './eligibilityPolicy.js';
import {fareEligibility} from './fareEligibility.js';
import {portalPage} from './adminPortal.js';
import {FareReportError, requireReportId, normalizedSnapshot, validateReportPayload, formatMoney,
    formatDistance, adminFeedback, validTransition, publicReport, publicEvidence, publicEvent,
    reportStatuses, reportTypes, passengerCategories, validateActualFare} from './fareReportPolicy.js';

const tripNoteHash='0ca7a32ee5cd86c612561d32c19eba2a6ab9c8f2abefd7471c76086c6cc2b0e5';
const hash=value=>createHash('sha256').update(value).digest('hex');
const duplicate=()=>new FareReportError('This fare or submission was already reported. Check My Reports.',409);
const missing=()=>new FareReportError('Report not found.',404);
const timestamps=['created_at','updated_at','incident_at','closed_at'].map(key=>`CAST(r.${key} AS CHAR) AS ${key}`).join(', ');
const summary=`r.id,r.reference,r.report_type,r.passenger_category,r.origin_name,r.destination_name,
    r.estimated_fare,r.actual_fare,r.difference_amount,r.status,r.admin_feedback,${timestamps}`;
const detail=`${summary},r.user_id,r.fare_id,r.source_fare_id,r.fare_setting_id,r.revision,r.passenger_name,
    r.passenger_email,r.distance_km,r.discount_type,r.base_fare,r.additional_charge,r.subtotal,
    r.discount_amount,r.minimum_fare_applied,r.incident_location,r.plate_number,r.body_number,
    r.description,r.declaration_accepted`;

async function transaction(database,work){
    const connection=await database.getConnection();
    let destroyed=false;
    try{
        await connection.beginTransaction();
        const result=await work(connection);
        await connection.commit();
        return result;
    }catch(error){
        try{await connection.rollback();}catch{destroyed=true;connection.destroy();}
        if(error.code==='ER_DUP_ENTRY')throw duplicate();
        throw error;
    }finally{if(!destroyed)connection.release();}
}

async function lockActor(connection,user){
    const [[actor]]=await connection.execute('SELECT id, name, email, role FROM users WHERE id = ? FOR UPDATE',[user.id]);
    if(!actor||actor.role!==user.role)throw new FareReportError('Account access changed. Sign in again.',403);
    return actor;
}
async function snapshot(db,user,fareId,lock=false){
    const [[row]]=await db.execute(`SELECT f.id,f.user_id,f.fare_setting_id,f.discount_type,f.base_fare,
        f.additional_charge,f.subtotal,f.discount_amount,f.minimum_fare_applied,f.total_fare,
        h.user_id AS route_owner,h.origin_name,h.destination_name,h.distance_km
        FROM fare_calculations f JOIN route_history h ON h.id=f.route_id AND h.user_id=f.user_id
        WHERE f.id = ? AND f.user_id = ?${lock?' FOR UPDATE':''}`,[requireReportId(fareId),user.id]);
    if(!row)throw new FareReportError('Saved fare not found.',404);
    return normalizedSnapshot(row,user);
}
async function find(db,user,id,lock=false){
    const [[row]]=await db.execute(`SELECT ${detail} FROM fare_reports r WHERE r.id = ?
        AND r.user_id ${user.role==='admin'?'<>':'='} ?${lock?' FOR UPDATE':''}`,[requireReportId(id),user.id]);
    if(!row)throw missing();
    return row;
}
async function audit(db,id,actor,type,from,to,time,note=null,evidenceId=null){
    await db.execute(`INSERT INTO fare_report_events (report_id, actor_id, event_type, from_status, to_status, note, evidence_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,[id,actor,type,from,to,note,evidenceId,time]);
    await db.execute('INSERT INTO activity_logs (user_id, action, description) VALUES (?, ?, ?)',
        [actor,'FARE_REPORT_'+type.toUpperCase(),'Fare report: '+type.replaceAll('_',' ')+'.']);
}
function filters(user,query){
    const admin=user.role==='admin',page=portalPage(query);
    const clauses=[`r.user_id ${admin?'<>':'='} ?`],params=[user.id];
    for(const [key,column,options] of [['status','status',reportStatuses],['category','passenger_category',passengerCategories],['type','report_type',reportTypes]]){
        if(!query[key])continue;
        if(!options.includes(query[key]))throw new FareReportError('Invalid report filter.');
        clauses.push(`r.${column} = ?`);params.push(query[key]);
    }
    for(const key of ['from','until']){
        const date=query[key];if(!date)continue;
        if(typeof date!=='string'||!/^[1-9]\d{3}-\d\d-\d\d$/.test(date))throw new FareReportError('Invalid date filter.');
        const ms=Date.parse(date+'T00:00:00+08:00');
        if(!Number.isFinite(ms)||new Date(ms+28800000).toISOString().slice(0,10)!==date||date<'1000-01-02'||date>'9999-12-30')throw new FareReportError('Invalid date filter.');
        clauses.push(`r.created_at ${key==='from'?'>=':'<'} ?`);params.push(sqlDate(ms+(key==='until'?86400000:0)));
    }
    if(query.from&&query.until&&query.from>query.until)throw new FareReportError('Check the submission date range.');
    if(page.q){
        const fields=['reference','origin_name','destination_name',...(admin?['passenger_name','passenger_email']:[])];
        clauses.push('('+fields.map(key=>`LOCATE(LOWER(?),LOWER(r.${key}))>0`).join(' OR ')+')');
        params.push(...fields.map(()=>page.q));
    }
    return {...page,where:clauses.join(' AND '),params,admin};
}

export function createFareReportService(database,config,now=Date.now){
    const storage=createDatabasePrivateStore({scope:'fare_report',now,allowedInputHashes:[tripNoteHash,...(config.syntheticHashes||[])]});
    async function prepare(evidence){
        if(evidence==null)return null;
        requireSyntheticMode(config.environment,config.syntheticOnly,config.staging);
        const data=evidence.data;
        if(typeof data!=='string'||!data||data.length>Math.ceil(storage.limits.maxBytes/3)*4||
            data.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw new FareReportError('Choose one synthetic JPEG or PNG up to 512 KiB.');
        const bytes=Buffer.from(data,'base64');
        if(bytes.length>storage.limits.maxBytes||bytes.toString('base64')!==data)throw new FareReportError('Invalid or oversized image.');
        return storage.prepare({bytes,filename:evidence.filename,mimeType:evidence.mime_type,synthetic:evidence.synthetic});
    }
    return {
        async compare(user,body){
            const actual=validateActualFare(body?.actual_fare);
            const saved=await snapshot(database,user,body?.fare_id);
            return {estimated_fare:formatMoney(saved.estimated_fare),actual_fare:formatMoney(actual),difference_amount:formatMoney(actual-saved.estimated_fare)};
        },
        async create(user,body,key){
            if(user.role!=='passenger')throw new FareReportError('Passenger access required.',403);
            if(key!==undefined&&!/^[A-Za-z0-9_-]{16,128}$/.test(key))throw new FareReportError('Invalid Idempotency-Key.');
            const fareId=requireReportId(body?.fare_id);
            const image=await prepare(body.evidence);
            return transaction(database,async db=>{
                const actor=await lockActor(db,user);
                // Recheck activation after image handling; never reprice the stored trip.
                await fareEligibility(db,actor,{enabled:true,lock:true,now});
                const s=await snapshot(db,actor,fareId,true);
                const input=validateReportPayload(body,s,now());
                const time=sqlDate(now()),reference='FR-'+randomBytes(8).toString('hex').toUpperCase();
                const values=[actor.id,fareId,fareId,reference,hash(key??`fare:${fareId}`),input.report_type,
                    s.passenger_name,s.passenger_email,s.passenger_category,s.origin_name,s.destination_name,formatDistance(s.distance_km),
                    s.fare_setting_id,s.discount_type,formatMoney(s.base_fare),formatMoney(s.additional_charge),formatMoney(s.subtotal),
                    formatMoney(s.discount_amount),s.minimum_fare_applied,formatMoney(s.estimated_fare),formatMoney(input.actual_fare),
                    formatMoney(input.difference_amount),input.incident_at,input.incident_location,input.plate_number,input.body_number,
                    input.description,input.declaration_accepted,time,time];
                const [{insertId:id}]=await db.execute(`INSERT INTO fare_reports (user_id,fare_id,source_fare_id,reference,submission_key,
                    report_type,passenger_name,passenger_email,passenger_category,origin_name,destination_name,distance_km,
                    fare_setting_id,discount_type,base_fare,additional_charge,subtotal,discount_amount,minimum_fare_applied,
                    estimated_fare,actual_fare,difference_amount,incident_at,incident_location,plate_number,body_number,
                    description,declaration_accepted,created_at,updated_at) VALUES (${values.map(()=>'?').join(',')})`,values);
                await audit(db,id,actor.id,'submitted',null,'pending_review',time);
                if(image){
                    const [{insertId:evidenceId}]=await db.execute(`INSERT INTO fare_report_evidence
                        (report_id,user_id,storage_key,mime_type,byte_size,width,height,sha256,validation_status,created_at)
                        VALUES (?,?,?,?,?,?,?,?,?,?)`,[id,actor.id,image.key,image.mimeType,image.byteSize,image.width,image.height,image.sha256,'ready',time]);
                    await storage.write(db,evidenceId,image);
                    await audit(db,id,actor.id,'evidence_added','pending_review','pending_review',time,null,evidenceId);
                }
                return {id,reference,status:'pending_review',revision:1,difference_amount:formatMoney(input.difference_amount)};
            });
        },
        async list(user,query){
            const {where,params,admin,size,offset,page}=filters(user,query);
            const [[count]]=await database.execute(`SELECT COUNT(*) AS total FROM fare_reports r WHERE ${where}`,params);
            // Only portalPage's bounded integers enter SQL. TiDB rejects DOUBLE LIMIT bindings.
            const [rows]=await database.execute(`SELECT ${summary}${admin?',r.passenger_name,r.passenger_email':''}
                FROM fare_reports r WHERE ${where} ORDER BY r.id DESC LIMIT ${size} OFFSET ${offset}`,params);
            const result={page,page_size:size,total:Number(count.total),reports:rows.map(row=>{
                const r=publicReport(row);
                return {id:r.id,reference:r.reference,report_type:r.report_type,status:r.status,passenger_category:r.passenger_category,
                    origin_name:r.origin_name,destination_name:r.destination_name,estimated_fare:r.estimated_fare,actual_fare:r.actual_fare,
                    difference_amount:r.difference_amount,incident_at:r.incident_at,created_at:r.created_at,updated_at:r.updated_at,
                    admin_feedback:r.admin_feedback,...(admin?{passenger_name:r.passenger_name,passenger_email:r.passenger_email}:{})};
            })};
            if(admin){
                const [groups]=await database.execute('SELECT status, COUNT(*) AS total FROM fare_reports WHERE user_id <> ? GROUP BY status',[user.id]);
                result.counts=Object.fromEntries(groups.map(row=>[row.status,Number(row.total)]));
            }
            return result;
        },
        detail(user,id){
            return transaction(database,async db=>{
                const row=await find(db,user,id),admin=user.role==='admin';
                const [events]=await db.execute(`SELECT e.id,e.actor_id,u.name AS actor_name,u.role AS actor_role,e.event_type,
                    e.from_status,e.to_status,e.note,e.evidence_id,CAST(e.created_at AS CHAR) AS created_at
                    FROM fare_report_events e JOIN users u ON u.id=e.actor_id WHERE e.report_id = ? ORDER BY e.id`,[row.id]);
                const [evidence]=await db.execute(`SELECT id,mime_type,byte_size,width,height,validation_status,
                    CAST(created_at AS CHAR) AS created_at,CAST(purged_at AS CHAR) AS purged_at
                    FROM fare_report_evidence WHERE report_id = ? AND user_id = ? ORDER BY id`,[row.id,row.user_id]);
                return {report:publicReport(row),events:events.filter(e=>admin||e.event_type!=='evidence_read').map(e=>publicEvent(e,{admin})),
                    evidence:evidence.map(publicEvidence)};
            });
        },
        transition(user,id,revision,action,feedback){
            const admin=user.role==='admin';
            if(!(admin?['under_review','clarification','resolved','dismissed']:['withdrawn']).includes(action))throw new FareReportError('Invalid report action.');
            const note=admin?adminFeedback(feedback,action!=='under_review'):null;
            return transaction(database,async db=>{
                const actor=await lockActor(db,user),row=await find(db,actor,id,true);
                if(row.revision!==revision||!validTransition(row.status,action))throw new FareReportError('This action is no longer available. Refresh the report.',409);
                const status=action==='clarification'?'under_review':action,time=sqlDate(now());
                const [result]=await db.execute(`UPDATE fare_reports SET status = ?, admin_feedback = ?, reviewed_by = ?,
                    updated_at = ?, closed_at = ?, revision = revision + 1 WHERE id = ? AND revision = ?`,
                    [status,note,admin?actor.id:null,time,status==='under_review'?null:time,row.id,revision]);
                if(result.affectedRows!==1)throw new FareReportError('Report changed. Refresh to continue.',409);
                await audit(db,row.id,actor.id,action,row.status,status,time,note);
                return {id:row.id,status,revision:revision+1};
            });
        },
        evidence(user,id,evidenceId){
            return transaction(database,async db=>{
                const actor=await lockActor(db,user),row=await find(db,actor,id,true);
                const [[file]]=await db.execute(`SELECT id,storage_key,mime_type,byte_size,sha256 FROM fare_report_evidence
                    WHERE id = ? AND report_id = ? AND user_id = ? AND validation_status = 'ready' AND purged_at IS NULL FOR UPDATE`,
                    [requireReportId(evidenceId),row.id,row.user_id]);
                if(!file)throw missing();
                const bytes=await storage.read(db,file.storage_key);
                if(bytes.length!==file.byte_size||hash(bytes)!==file.sha256)throw new Error('Image integrity error');
                await audit(db,row.id,actor.id,'evidence_read',row.status,row.status,sqlDate(now()),null,file.id);
                return {bytes,mimeType:file.mime_type};
            });
        },
        async cleanup(){
            const [[expired]]=await database.execute('SELECT evidence_id FROM fare_report_evidence_payloads WHERE retain_until <= ? LIMIT 1',[sqlDate(now())]);
            if(expired)await transaction(database,db=>storage.cleanup(db));
        }
    };
}
