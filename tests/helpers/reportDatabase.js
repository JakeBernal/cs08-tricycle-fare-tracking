// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
// Uses the parent driver's state so rollback includes quota, BLOBs and audit.
import assert from 'node:assert/strict';

export function reportDatabase(state,tables){
    Object.assign(state,{reports:[],reportEvents:[],evidence:[],reportPayloads:[],reportQuota:{payload_count:0,payload_bytes:0}});
    const records={fare_reports:'reports',fare_report_events:'reportEvents',fare_report_evidence:'evidence',fare_report_evidence_payloads:'reportPayloads'};
    return (sql,p)=>{
        if(sql.startsWith('INSERT INTO fare_report_storage_quota'))return [{}];
        if(sql.startsWith('INSERT INTO fare_report')){
            const [,table,columns]=/^INSERT INTO (\w+) \(([^)]+)\)/.exec(sql);
            const rows=state[records[table]],names=columns.split(',').map(key=>key.trim());
            assert.equal(names.length,p.length);
            for(const key of names)assert.ok(tables.get(table).has(key),'Unknown column '+key);
            const row=Object.fromEntries(names.map((key,i)=>[key,p[i]]));
            const id=rows.length+1;
            if(table==='fare_reports'){
                if(rows.some(r=>r.reference===row.reference||r.user_id===row.user_id&&
                    (r.source_fare_id===row.source_fare_id||r.submission_key===row.submission_key)))throw Object.assign(new Error('Conflict'),{code:'ER_DUP_ENTRY'});
                Object.assign(row,{revision:1,status:'pending_review',admin_feedback:null,closed_at:null});
            }
            if(table==='fare_report_evidence')assert.ok(state.reports.some(r=>r.id===row.report_id&&r.user_id===row.user_id));
            rows.push({...row,id});return [{insertId:id}];
        }
        if(sql.startsWith('UPDATE fare_reports SET')){
            const [status,admin_feedback,reviewed_by,updated_at,closed_at,id,revision]=p;
            const row=state.reports.find(r=>r.id===id&&r.revision===revision);
            if(row)Object.assign(row,{status,admin_feedback,reviewed_by,updated_at,closed_at,revision:revision+1});
            return [{affectedRows:row?1:0}];
        }
        if(sql.includes('FROM fare_reports r')){
            let index=0,rows=state.reports;
            if(sql.includes('r.id = ?')){rows=rows.filter(r=>r.id===p[0]);index++;}
            const actor=p[index++],admin=sql.includes('r.user_id <> ?');
            assert.ok(admin||sql.includes('r.user_id = ?'));
            rows=rows.filter(r=>admin?r.user_id!==actor:r.user_id===actor);
            for(const key of ['status','passenger_category','report_type']){
                if(sql.includes(`r.${key} = ?`)){const value=p[index++];rows=rows.filter(r=>r[key]===value);}
            }
            if(sql.includes('r.created_at >= ?')){const from=p[index++];rows=rows.filter(r=>r.created_at>=from);}
            if(sql.includes('r.created_at < ?')){const end=p[index++];rows=rows.filter(r=>r.created_at<end);}
            if(sql.includes('LOCATE')){
                const fields=[...sql.matchAll(/LOWER\(r\.(\w+)\)/g)].map(m=>m[1]);
                rows=rows.filter(r=>fields.some((key,i)=>r[key].toLowerCase().includes(p[index+i].toLowerCase())));
            }
            if(sql.startsWith('SELECT COUNT'))return [[{total:rows.length}]];
            const page=/LIMIT (\d+) OFFSET (\d+)$/.exec(sql);
            if(page)rows=rows.toReversed().slice(+page[2],+page[2]+Number(page[1]));
            return [structuredClone(rows)];
        }
        if(sql.includes('FROM fare_reports WHERE')){
            const rows=state.reports.filter(r=>r.user_id!==p[0]);
            return [Object.entries(Object.groupBy(rows,r=>r.status)).map(([status,items])=>({status,total:items.length}))];
        }
        if(sql.includes('FROM fare_report_events e'))return [state.reportEvents.filter(e=>e.report_id===p[0]).map(e=>{
            const actor=state.users.find(u=>u.id===e.actor_id);return {...e,actor_name:actor.name,actor_role:actor.role};
        })];
        if(sql.includes('FROM fare_report_evidence WHERE report_id'))return [state.evidence.filter(e=>e.report_id===p[0]&&e.user_id===p[1])];
        if(sql.includes('FROM fare_report_evidence WHERE id'))return [state.evidence.filter(e=>e.id===p[0]&&e.report_id===p[1]&&e.user_id===p[2]&&e.validation_status==='ready'&&!e.purged_at)];
        if(sql.startsWith('SELECT payload_count'))return [[{...state.reportQuota}]];
        if(sql.startsWith('UPDATE fare_report_storage_quota')){
            const sign=sql.includes('payload_count + 1')?1:-1;
            state.reportQuota.payload_count+=sign;state.reportQuota.payload_bytes+=sign*p[0];return [{affectedRows:1}];
        }
        if(sql.startsWith('SELECT evidence_id'))return [state.reportPayloads.filter(r=>r.retain_until<=p[0]).slice(0,1)];
        if(sql.startsWith('SELECT e.id, e.user_id, e.storage_key'))return [state.evidence.filter(e=>state.reportPayloads.some(r=>r.evidence_id===e.id&&r.retain_until<=p[0]))];
        if(sql.startsWith('SELECT p.payload')||sql.startsWith('SELECT p.evidence_id')){
            const file=state.evidence.find(e=>e.storage_key===p[0]);
            const row=state.reportPayloads.find(r=>r.evidence_id===file?.id&&(!sql.includes('retain_until >')||r.retain_until>p[1]));
            return [row?[{...row,document_id:row.evidence_id,payload:Buffer.from(row.payload)}]:[]];
        }
        if(sql.startsWith('DELETE FROM fare_report_evidence_payloads')){
            state.reportPayloads=state.reportPayloads.filter(r=>r.evidence_id!==p[0]);return [{}];
        }
        if(sql.startsWith('UPDATE fare_report_evidence SET')){
            Object.assign(state.evidence.find(e=>e.id===p[1]),{validation_status:'purged',purged_at:p[0]});return [{}];
        }
        throw new Error('Unexpected report fixture query');
    };
}
