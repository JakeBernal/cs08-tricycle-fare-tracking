// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
import {apiRequest} from './api.js';
import {setStatus} from './auth.js';
import {el,button,dateNode,distance} from './passenger-ui.js';
import {categories} from './passenger-data.js';
import {values,categoryLabels,documentPreview} from './eligibility-ui.js';
import {money} from './fare-view.js';
import {adminTable} from './admin-portal.js';

export const reportTypes={
    overcharging:'Suspected overcharging',discount_not_honored:'Applicable discount not honored',
    incorrect_fare:'Incorrect fare charged',other:'Other fare-related concern'
};
const states={pending_review:'Pending review',under_review:'Under review',resolved:'Resolved',dismissed:'Dismissed',withdrawn:'Withdrawn'};
const events={...states,submitted:'Report submitted',clarification:'Clarification requested',evidence_added:'Evidence attached',evidence_read:'Evidence viewed'};
const badge=state=>el('span',states[state],'report-state report-'+state);
const referenceHint='Keep this to check your report.';
export function formatReference(value){
    const match=/^FR-([A-F0-9]{16})$/.exec(String(value??''));
    return match?['FR',...match[1].match(/.{4}/g)].join('-'):String(value??'');
}
const amounts=r=>[['Estimated',money(r.estimated_fare)],['Actual',money(r.actual_fare)],['Difference',money(r.difference_amount)]];
function block(target,title,rows){
    const section=el('section',undefined,'report-block');
    section.append(el('h3',title));values(section,rows);target.append(section);
}
export function renderSnapshot(target,r,{admin=false}={}){
    block(target,'Passenger & route',[
        ['Passenger',r.passenger_name],['Email',r.passenger_email],['Fare category',categories[r.discount_type]],
        ['From',r.origin_name],['To',r.destination_name],['Distance',distance(r.distance_km)]
    ]);
    const title=admin?'Saved fare record #'+r.source_fare_id+(r.saved_fare_linked?'':' · original deleted'):'Fare estimate you saved';
    block(target,title,[
        ['Base fare',money(r.base_fare)],['Additional charge',money(r.additional_charge)],
        ['Subtotal',money(r.subtotal)],['Discount',money(r.discount_amount)],
        ['Minimum applied',Number(r.minimum_fare_applied)?'Yes':'No'],['Saved estimate',money(r.estimated_fare)]
    ]);
    if(!admin)target.append(el('p',(!r.saved_fare_linked?'The original saved fare is no longer in your history; this report keeps its saved amounts. ':'')+
        'These amounts were saved with your estimate. Later rate changes don\u2019t affect them.','report-note'));
}
function summaryBlock(target,title,rows){
    const section=el('section',undefined,'report-block');
    section.append(el('h3',title));values(section,rows);target.append(section);
}
function summarySection(r){
    const section=el('article',undefined,'report-summary-document');
    section.append(el('h2','Fare report summary'),
        el('p','Passenger-prepared summary from TRIKE, an academic fare tracking system. It is not an official finding of overcharging, liability, or refund by the LGU or TODA. Submit it yourself through the LGU or TODA\u2019s official channel.','report-note'));
    summaryBlock(section,'Report',[
        ['Reference',formatReference(r.reference)],['Status',states[r.status]||r.status],['Report type',reportTypes[r.report_type]||r.report_type]
    ]);
    summaryBlock(section,'Passenger & route',[
        ['Passenger',r.passenger_name||'Not recorded'],['Fare category',categories[r.discount_type]||r.discount_type||'Not recorded'],
        ['From',r.origin_name||'Not recorded'],['To',r.destination_name||'Not recorded'],['Distance',distance(r.distance_km)]
    ]);
    summaryBlock(section,'Fare comparison',[
        ['Saved estimate',money(r.estimated_fare)],['Actual fare charged',money(r.actual_fare)],['Difference (actual - estimate)',money(r.difference_amount)]
    ]);
    summaryBlock(section,'Incident',[
        ['When',dateNode(r.incident_at)],['Location',r.incident_location||'Not recorded'],['Plate number',r.plate_number||'Not recorded'],
        ['Body number',r.body_number||'Not recorded'],['Description',r.description||'Not recorded']
    ]);
    summaryBlock(section,'Review',[
        ['Submitted',dateNode(r.created_at)],['Updated',dateNode(r.updated_at)],
        ...(r.closed_at?[['Closed',dateNode(r.closed_at)]]:[]),
        ['Administrator feedback',r.admin_feedback||'No administrator feedback yet']
    ]);
    return section;
}
function summaryDialog(root){
    const dialog=el('dialog',undefined,'report-summary'),content=el('div',undefined,'report-summary-content');
    const actions=el('div',undefined,'record-actions');
    const print=button('Print / Save as PDF',()=>window.print()),close=button('Close',()=>dialog.close());
    print.dataset.printSummary='';close.dataset.closeSummary='';
    actions.append(print,close);dialog.append(content,actions);root.append(dialog);
    let copy=null,owner=null;
    function cleanup(){
        if(copy){copy.remove();copy=null;document.body.classList.remove('printing-report');}
        content.replaceChildren();
    }
    dialog.addEventListener('close',()=>{
        cleanup();
        if(owner&&owner.isConnected&&owner.getClientRects().length)owner.focus();
        owner=null;
    });
    return {
        open(r,trigger){
            cleanup();owner=trigger;
            content.replaceChildren(summarySection(r));
            copy=el('section',undefined,'report-print');copy.setAttribute('aria-hidden','true');copy.append(summarySection(r));
            document.body.append(copy);document.body.classList.add('printing-report');
            if(!dialog.open)dialog.showModal();
        },
        clear(){if(dialog.open)dialog.close();cleanup();}
    };
}
function previewDialog(root,base){
    const dialog=el('dialog',undefined,'eligibility-preview'),caption=el('p'),image=el('img');
    dialog.setAttribute('aria-label','Private fare report evidence');
    caption.dataset.previewCaption='';caption.setAttribute('role','status');
    image.alt='Private synthetic fare report attachment';
    const close=el('button','Close preview','button');close.type='button';close.dataset.closePreview='';
    dialog.append(el('h3','Private fare report evidence'),caption,image,close);root.append(dialog);
    return documentPreview(dialog,({report,file})=>`${base}/${encodeURIComponent(report)}/evidence/${encodeURIComponent(file)}`);
}
function filter(form,label,name,options){
    const field=el('div',undefined,'field'),caption=el('label',label);
    const input=el(options?'select':'input');
    input.name=name;caption.htmlFor=input.id='filter-report-'+name;
    if(options){
        input.add(new Option('All',''));
        for(const [value,text] of Object.entries(options))input.add(new Option(text,value));
    }else if(name==='q'){input.type='search';input.maxLength=150;}
    else input.type='date';
    field.append(caption,input);form.append(field);
}
function passengerCards(reports,show){
    const cards=el('div',undefined,'report-blocks');
    for(const r of reports){
        const card=el('article',undefined,'report-block');
        card.append(badge(r.status),el('h3','Fare report'),el('p','Reference '+formatReference(r.reference),'report-reference'),
            el('strong',reportTypes[r.report_type]),el('p',r.origin_name+' → '+r.destination_name));
        values(card,[['Incident',dateNode(r.incident_at)],...amounts(r),['Submitted',dateNode(r.created_at)],
            ['Updated',dateNode(r.updated_at)],['Feedback',r.admin_feedback||'No feedback yet']]);
        card.append(button('View report',event=>show(r.id,event.currentTarget)));
        cards.append(card);
    }
    return cards;
}
function queue(reports,show){
    return adminTable(['Reference','Passenger','Category','Report type','Estimate','Actual','Difference','Submitted (PHT)','Status','Action'],reports,r=>{
        const person=el('div',undefined,'queue-applicant');person.append(el('strong',r.passenger_name),el('span',r.passenger_email));
        return [r.reference,person,categoryLabels[r.passenger_category],reportTypes[r.report_type],
            ...amounts(r).map(([,amount])=>amount),dateNode(r.created_at),badge(r.status),button('Review',event=>show(r.id,event.currentTarget))];
    });
}
export function reportWorkspace(root,admin=false){
    const base=admin?'/api/admin/reports':'/api/reports';
    const request=(path,options={})=>apiRequest(base+path,{authenticated:true,...options});
    const counts=el('div',undefined,'report-counts'),filters=el('form',undefined,'report-grid report-filters');
    const status=el('div',undefined,'notice'),list=el('div',undefined,'report-results'),pager=el('div',undefined,'record-actions');
    const detail=el('section',undefined,'report-detail'),preview=previewDialog(root,base),summary=admin?null:summaryDialog(root);
    const info=el('span'),prev=button('Previous',()=>refresh(page-1)),next=button('Next',()=>refresh(page+1));
    let page=1,version=0,applied=new URLSearchParams();
    status.setAttribute('role','status');status.tabIndex=-1;info.setAttribute('role','status');
    filter(filters,admin?'Reference, passenger, email or route':'Reference or route','q');
    filter(filters,'Report status','status',states);
    if(admin){
        filter(filters,'Passenger category','category',categoryLabels);filter(filters,'Report type','type',reportTypes);
        filter(filters,'Submitted from (PHT)','from');filter(filters,'Through (PHT)','until');
    }
    const search=el('button','Apply filters','button');search.type='submit';
    filters.append(search,button('Refresh reports',()=>refresh()));
    filters.addEventListener('submit',event=>{
        event.preventDefault();applied=new URLSearchParams(new FormData(filters));refresh(1);
    });
    pager.append(prev,info,next);pager.hidden=detail.hidden=status.hidden=true;
    root.append(counts,filters,status,list,pager,detail);
    function clear(){
        version++;preview.clear();summary?.clear();detail.hidden=pager.hidden=status.hidden=true;
        detail.replaceChildren();counts.replaceChildren();list.replaceChildren();
    }
    async function refresh(target=page){
        clear();const current=version;
        setStatus(status,'Loading reports…','loading');
        const params=new URLSearchParams(applied);params.set('page',target);
        try{
            const data=await request('?'+params);
            if(current!==version)return;
            const last=Math.max(1,Math.ceil(data.total/data.page_size));
            if(target>last)return refresh(last);
            page=data.page;
            if(admin){
                const total=Object.values(data.counts).reduce((sum,count)=>sum+count,0);
                for(const [key,label] of Object.entries({total:'All reports',...states})){
                    const card=el('article',undefined,'stat-card');
                    card.append(el('h3',label),el('strong',key==='total'?total:data.counts[key]||0));counts.append(card);
                }
            }
            if(data.reports.length)list.append(admin?queue(data.reports,show):passengerCards(data.reports,show));
            else list.append(el('p',admin||applied.size?'No reports match this view.':'No reports yet. Choose a saved fare in History to report a concern.','empty-state'));
            info.textContent=`Page ${page} of ${last} · ${data.total} matching reports`;
            prev.disabled=page<=1;next.disabled=page>=last;pager.hidden=false;status.hidden=true;
        }catch(error){if(current===version)setStatus(status,error.message+' Choose Refresh reports to retry.');}
    }
    async function show(id,trigger){
        const current=++version;preview.clear();summary?.clear();detail.replaceChildren();detail.hidden=false;
        const heading=el('h2','Loading report…'),bar=el('div',undefined,'card-toolbar');
        heading.tabIndex=-1;
        bar.append(heading,button('Close details',()=>{
            version++;preview.clear();detail.hidden=true;detail.replaceChildren();trigger.focus();
        }));
        detail.append(bar);heading.focus();
        try{
            const {report:r,events:history,evidence}=await request('/'+id);
            if(current!==version)return;
            heading.textContent='Fare report';
            const blocks=el('div',undefined,'report-blocks');
            detail.append(el('p','Reference '+formatReference(r.reference)+' · '+referenceHint,'report-reference'),badge(r.status),el('h3',reportTypes[r.report_type]),blocks);
            renderSnapshot(blocks,r,{admin});
            block(blocks,'Incident',[['When',dateNode(r.incident_at)],['Location',r.incident_location],['Plate',r.plate_number],
                ['Body number',r.body_number],['Description',r.description],['Declaration',r.declaration_accepted?'Accepted':'Not recorded']]);
            block(blocks,'Review',[...amounts(r),['Submitted',dateNode(r.created_at)],['Updated',dateNode(r.updated_at)],
                ...(r.closed_at?[['Closed',dateNode(r.closed_at)]]:[]),['Administrator feedback',r.admin_feedback||'No feedback yet']]);
            if(!admin){
                const summaryAction=button('Print / save summary',event=>summary.open(r,event.currentTarget));
                summaryAction.dataset.reportSummary='';
                const summaryBar=el('div',undefined,'record-actions');summaryBar.append(summaryAction);
                detail.append(el('p','Print or save a passenger summary to submit yourself to the LGU or TODA through its official channel.','report-note'),summaryBar);
            }
            detail.append(el('h3','Private synthetic evidence'));
            if(!evidence.length)detail.append(el('p','No attachment was submitted.'));
            for(const file of evidence){
                if(file.validation_status==='ready')detail.append(button('Preview evidence',()=>preview.open({report:r.id,file:file.id})));
                else detail.append(el('p','Attachment unavailable'+(file.purged_at?' · removed after retention.':'.')));
            }
            const timeline=el('ol',undefined,'report-timeline');
            detail.append(el('h3','Review history'),timeline);
            for(const event of history){
                const item=el('li');
                item.append(dateNode(event.created_at),el('strong',events[event.event_type]),
                    el('span',(event.from_status?states[event.from_status]+' → ':'')+states[event.to_status]));
                if(event.actor)item.append(el('span',`${event.actor.name} (#${event.actor.id} · ${event.actor.role})`));
                if(event.note)item.append(el('p',event.note));timeline.append(item);
            }
            if(r.status==='pending_review'||admin&&r.status==='under_review')actions(r,current);
            heading.focus();heading.scrollIntoView({block:'start'});
        }catch(error){if(current===version)heading.textContent=error.message;}
    }
    function actions(r,current){
        const bar=el('div',undefined,'record-actions'),feedback=el('textarea'),result=el('div',undefined,'notice');
        result.hidden=true;result.setAttribute('role','status');
        if(admin){
            const label=el('label','Feedback or reason (5–1,000 characters)');
            feedback.maxLength=1000;feedback.rows=4;label.htmlFor=feedback.id='report-feedback';
            detail.append(el('h3','Review actions'),label,feedback,
                el('p','Required for clarification, resolution and dismissal. Clarification puts the report under review. Describe any external referral only if it actually occurred.','loaded-note'));
        }
        const choices=admin?{...(r.status==='pending_review'?{under_review:'Mark under review'}:{resolved:'Resolve'}),
            clarification:'Request clarification',dismissed:'Dismiss'}:{withdrawn:'Withdraw report'};
        let saving=false;
        for(const [action,label] of Object.entries(choices)){
            bar.append(button(label,async()=>{
                if(saving||version!==current)return;
                const note=feedback.value.trim();
                if(admin&&(note||action!=='under_review')&&note.length<5){
                    setStatus(result,'Enter at least five characters of feedback.');feedback.focus();return;
                }
                if(!window.confirm(`${label} · ${r.reference}? ${admin?'Feedback will be visible to the passenger.':'The report and its history will be retained.'}`))return;
                saving=true;feedback.disabled=true;for(const item of bar.children)item.disabled=true;
                setStatus(result,'Saving…','loading');
                try{
                    const saved=await request('/'+r.id+(admin?'/review':'/withdraw'),{
                        method:'POST',expectedRevision:r.revision,body:admin?{action,feedback:note}:undefined});
                    if(current!==version)return;
                    const loading=refresh(),last=version;await loading;
                    if(last===version&&status.hidden){
                        setStatus(status,r.reference+' · '+events[action]+' · '+states[saved.report.status]+'.','success');status.focus();
                    }
                }catch(error){
                    if(current!==version)return;
                    setStatus(result,error.message+' Refresh reports to check the latest status.');
                    if(error.status===400){saving=false;feedback.disabled=false;for(const item of bar.children)item.disabled=false;}
                }
            },['withdrawn','dismissed'].includes(action)?'button button-danger':'button'));
        }
        detail.append(result,bar);
    }
    return {clear,refresh};
}
