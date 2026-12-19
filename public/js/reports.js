// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
import {apiRequest} from './api.js';
import {setStatus} from './auth.js';
import {ownedRecords,requirePassenger} from './passenger-data.js';
import {link} from './passenger-ui.js';
import {phtInstant,validateUpload} from './eligibility-ui.js';
import {money} from './fare-view.js';
import {reportWorkspace,reportTypes,renderSnapshot,formatReference} from './report-workspace.js';

const get=id=>document.getElementById(id);
const message=get('report-message');
const send=(path,body,key)=>apiRequest('/api/reports'+path,{authenticated:true,method:'POST',body,idempotencyKey:key,timeoutMs:30000});
function history(){
    get('report-list').hidden=false;
    reportWorkspace(get('report-workspace')).refresh();
}
function formFor(user,fare){
    const form=get('report-form'),amount=get('actual-fare'),submit=get('submit-report'),status=get('submit-status');
    const declaration=get('report-declaration'),synthetic=get('report-synthetic'),file=get('report-file');
    const key=crypto.randomUUID();
    let attachment=null,busy=false,loading=false,version=0;
    form.reset();
    renderSnapshot(get('report-snapshot'),{...fare,source_fare_id:fare.id,saved_fare_linked:true,
        passenger_name:user.name,passenger_email:user.email,estimated_fare:fare.total_fare});
    for(const [value,label] of Object.entries(reportTypes))get('report-type').add(new Option(label,value));
    get('estimated-fare').textContent=money(fare.total_fare);
    get('incident-at').max=new Date(Date.now()+28800000).toISOString().slice(0,16);
    get('incident-at').addEventListener('focus',()=>{get('incident-at').max=new Date(Date.now()+28800000).toISOString().slice(0,16);});
    function sync(){submit.disabled=busy||loading||!declaration.checked||Boolean(attachment&&!synthetic.checked);}
    form.addEventListener('change',sync);
    amount.addEventListener('input',()=>{
        version++;
        get('charged-fare').textContent=amount.value&&amount.validity.valid?money(amount.value):'—';
        get('fare-difference').textContent='—';
    });
    amount.addEventListener('change',async()=>{
        if(!amount.validity.valid)return;
        const current=++version,target=get('fare-difference');
        target.textContent='Checking…';
        try{
            const comparison=await send('/compare',{fare_id:fare.id,actual_fare:amount.value});
            if(version===current)target.textContent=money(comparison.difference_amount);
        }catch{if(version===current)target.textContent='Checked on submission';}
    });
    function attach(image){
        attachment=image;synthetic.checked=false;synthetic.required=Boolean(image);
        get('synthetic-label').hidden=get('remove-note').hidden=!image;
        get('attachment-status').textContent=image?'Selected: '+image.name:'No attachment selected.';
        sync();
    }
    file.addEventListener('change',()=>attach(file.files[0]));
    get('remove-note').addEventListener('click',()=>{file.value='';attach(null);});
    get('attach-note').addEventListener('click',async()=>{
        if(loading||busy)return;
        file.value='';attach(null);loading=true;sync();
        file.disabled=get('attach-note').disabled=true;
        get('attachment-status').textContent='Loading fictional trip note…';
        try{
            const response=await fetch('/assets/demo-trip-note.png');
            if(!response.ok)throw new Error();
            attach(new File([await response.blob()],'demo-trip-note.png',{type:'image/png'}));
        }catch{get('attachment-status').textContent='The sample could not load. Retry or continue without an attachment.';}
        finally{file.disabled=get('attach-note').disabled=loading=false;sync();}
    });
    form.addEventListener('submit',async event=>{
        event.preventDefault();sync();if(submit.disabled)return;
        const body={...Object.fromEntries(new FormData(form)),fare_id:fare.id,declaration_accepted:declaration.checked};
        busy=true;sync();
        for(const field of form.elements)field.disabled=true;
        setStatus(status,'Submitting your report…','loading');
        let saved;
        try{
            body.incident_at=phtInstant(body.incident_at);
            if(attachment){
                validateUpload(attachment,{limits:{maxBytes:524288}},synthetic.checked);
                const data=await new Promise((resolve,reject)=>{
                    const reader=new FileReader();
                    reader.onload=()=>resolve(reader.result.split(',')[1]);
                    reader.onerror=()=>reject(new Error('Choose the image again.'));
                    reader.readAsDataURL(attachment);
                });
                body.evidence={filename:attachment.name,mime_type:attachment.type,data,synthetic:synthetic.checked};
            }
            saved=await send('',body,key);
        }catch(error){
            setStatus(status,error.message+(error.status===0?' Check My Reports before retrying.':''));
            status.append(document.createElement('br'),link('My Reports','/reports.html'));status.focus();
            for(const field of form.elements)field.disabled=false;
            busy=false;sync();return;
        }
        get('report-entry').hidden=true;form.reset();attachment=null;
        window.history.replaceState(null,'','/reports.html');
        setStatus(message,saved.message+' Reference '+formatReference(saved.report.reference)+' — keep this to check its status. Pending review.','success');
        message.focus();history();
    });
    sync();get('report-entry').hidden=false;
}
try{
    const user=await requirePassenger();
    if(user){
        const id=new URLSearchParams(location.search).get('fare');
        if(id!==null){
            if(!/^[1-9]\d{0,9}$/.test(id))throw new Error('Choose a valid saved fare.');
            const {fare}=await apiRequest('/api/fares/'+id,{authenticated:true});
            const [owned]=ownedRecords([fare],user.id);
            if(owned.id!==Number(id))throw new Error('The selected fare could not be verified.');
            formFor(user,owned);
        }else history();
        message.hidden=true;
    }
}catch(error){
    setStatus(message,error.message);
    message.append(document.createElement('br'),link('My Reports','/reports.html'));
}
