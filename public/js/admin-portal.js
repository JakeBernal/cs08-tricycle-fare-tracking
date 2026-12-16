// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import { apiRequest } from './api.js';
import { setStatus } from './auth.js';
import { el, button, dateNode } from './passenger-ui.js';
import { values, categoryLabels } from './eligibility-ui.js';
import { money } from './fare-view.js';
export const accountStatusLabels={active:'Active',pending_verification:'Limited access',verified:'Verified',pending:'Pending review',rejected:'Rejected',expired:'Expired',revoked:'Revoked',draft:'Draft',unverified:'Unverified',not_applicable:'Not applicable'};
export function adminTable(headings,records,cells,empty='No records match these filters.'){
    if(!records.length)return el('p',empty,'empty-state');
    const table=el('table',undefined,'records-table'),head=el('thead'),tr=el('tr'),body=el('tbody');
    table.append(el('caption',headings.join(', '),'sr-only'));
    for(const label of headings){const th=el('th',label);th.scope='col';tr.append(th);}head.append(tr);table.append(head,body);
    for(const record of records){const row=el('tr');for(const [index,value]of cells(record).entries()){const td=el('td');td.dataset.label=headings[index];td.append(value?.nodeType?value:el('span',value??'Not recorded'));row.append(td);}body.append(row);}
    return table;
}
export function badge(value){return el('span',accountStatusLabels[value]||value?.replaceAll('_',' ')||'Not recorded','status-badge status-'+value);}
export function initializeAdminPortal(){
    const get=id=>document.getElementById(id),request=(path)=>apiRequest('/api/admin/'+path,{authenticated:true});
    let usersPage=1,activityPage=1,userVersion=0,activityVersion=0,summaryVersion=0,detailVersion=0;
    const pagination=(prefix,data)=>{get(prefix+'-page').textContent='Page '+data.page+' of '+Math.max(1,Math.ceil(data.total/data.page_size))+' · '+data.total+' records';get(prefix+'-prev').disabled=data.page<=1;get(prefix+'-next').disabled=data.page*data.page_size>=data.total;};
    async function summary(){
        const version=++summaryVersion;setStatus(get('overview-status'),'Loading live database summaries…','loading');
        try{
            const data=await request('summary');if(version!==summaryVersion)return;
            const stats={...data.stats,pending:data.applications.pending,rejected:data.applications.rejected,expiredRevoked:data.applications.expired+data.applications.revoked,totalCalculations:data.fares.count,totalEstimatedFare:data.fares.estimated_total};
            for(const node of document.querySelectorAll('[data-admin-stat]')){const value=stats[node.dataset.adminStat];node.textContent=node.dataset.adminStat==='totalEstimatedFare'?money(value):Number(value).toLocaleString('en-PH');}
            const chart=get('category-chart');chart.replaceChildren();
            for(const category of ['regular','student','pwd','senior']){
                const count=data.stats[category],row=el('div',undefined,'category-row'),bar=el('span',undefined,'category-bar'),fill=el('span');
                fill.style.width=(data.stats.passengers?count/data.stats.passengers*100:0)+'%';bar.append(fill);bar.setAttribute('aria-hidden','true');
                row.append(el('span',categoryLabels[category]),bar,el('strong',count.toLocaleString('en-PH')));chart.append(row);
            }
            get('recent-activity').replaceChildren(activityTable(data.recent));get('overview-status').hidden=true;
        }catch(error){if(version!==summaryVersion)return;for(const node of document.querySelectorAll('[data-admin-stat]'))node.textContent='—';get('category-chart').replaceChildren();get('recent-activity').replaceChildren();setStatus(get('overview-status'),error.message+' Use Refresh dashboard to retry.');}
    }
    async function detail(id){
        const version=++detailVersion;
        const dialog=get('account-dialog'),target=get('account-dialog-values');target.replaceChildren(el('p','Loading account details…'));dialog.showModal();
        try{
            const data=await request('accounts/'+id);if(!dialog.open||version!==detailVersion)return;target.replaceChildren();const user=data.user;
            values(target,[['Full name',user.name],['Email',user.email],['Role',user.role],['Passenger category',categoryLabels[user.passenger_category]||'Not applicable'],['Account access',accountStatusLabels[user.activation_status]],['Verification',accountStatusLabels[user.verification_status]],['Registered',user.registered_at?dateNode(user.registered_at):'Not recorded'],['Last successful login',user.last_login_at?dateNode(user.last_login_at):'No successful login recorded']]);
            target.append(el('p','A successful login is an historical event. It does not indicate whether this account is online.','loaded-note'),el('h3','Verification history'));
            target.append(adminTable(['Application','Category','Status','Submitted (PHT)','Valid from (PHT)','Valid until (PHT, exclusive)','Feedback','Previous'],data.applications,app=>['#'+app.id,categoryLabels[app.category],badge(app.status),app.submitted_at?dateNode(app.submitted_at):'Not submitted',app.valid_from?dateNode(app.valid_from):'Not approved',app.valid_until?dateNode(app.valid_until):'Not approved',app.decision_reason||'No feedback recorded',app.previous_application_id?'#'+app.previous_application_id:'None'],'No verification applications for this account.'));
            target.append(el('p','Latest '+data.history_limit+' applications at most. Open Passenger Verification to securely review evidence if you are a designated reviewer.','loaded-note'));
        }catch(error){if(dialog.open&&version===detailVersion)target.replaceChildren(el('p',error.message,'notice'));}
    }
    async function users(){
        const version=++userVersion;setStatus(get('users-status'),'Loading registered accounts…','loading');get('users-list').replaceChildren();
        for(const id of ['users-prev','users-next'])get(id).disabled=true;
        const query=new URLSearchParams({page:String(usersPage),q:get('user-search').value,role:get('user-role').value,category:get('user-category').value,status:get('user-status').value});
        try{
            const data=await request('accounts?'+query);if(version!==userVersion)return;
            get('users-list').append(adminTable(['Account','Email','Role / category','Activation','Verification','Registered (PHT)','Last login (PHT)','Action'],data.users,user=>[user.name,user.email,user.role+' · '+(categoryLabels[user.passenger_category]||'Not applicable'),badge(user.activation_status),badge(user.verification_status),user.registered_at?dateNode(user.registered_at):'Not recorded',user.last_login_at?dateNode(user.last_login_at):'Not recorded',button('View details',()=>detail(user.id))]));
            pagination('users',data);get('users-count').textContent='Database results · successful login times do not indicate online status.';get('users-status').hidden=true;
        }catch(error){if(version===userVersion)setStatus(get('users-status'),error.message+' Use Search or Refresh dashboard to retry.');}
    }
    function activityTable(records){return adminTable(['Account','Email / category','Event','Description','Time (PHT)'],records,item=>[item.name||'Former account',el('span',(item.email||'Not recorded')+' · '+(categoryLabels[item.category]||'Not applicable')),item.action.replaceAll('_',' '),item.description,item.occurred_at?dateNode(item.occurred_at):'Timestamp not recorded']);}
    async function activities(){
        const version=++activityVersion;setStatus(get('activity-status'),'Loading recorded activity…','loading');get('activity-list').replaceChildren();
        for(const id of ['activity-prev','activity-next'])get(id).disabled=true;
        const query=new URLSearchParams({page:String(activityPage),q:get('activity-search').value,action:get('activity-action').value,from:get('activity-from').value,until:get('activity-until').value});
        try{const data=await request('activities?'+query);if(version!==activityVersion)return;get('activity-list').append(activityTable(data.events));pagination('activity',data);get('activity-status').hidden=true;}
        catch(error){if(version===activityVersion)setStatus(get('activity-status'),error.message+' Use Apply filters to retry.');}
    }
    get('account-dialog-close').addEventListener('click',()=>get('account-dialog').close());
    get('user-filters').addEventListener('submit',event=>{event.preventDefault();usersPage=1;users();});
    get('activity-filters').addEventListener('submit',event=>{event.preventDefault();activityPage=1;activities();});
    for(const [prefix,load,change]of [['users',users,value=>{usersPage+=value;}],['activity',activities,value=>{activityPage+=value;}]])for(const [suffix,delta]of [['prev',-1],['next',1]])get(prefix+'-'+suffix).addEventListener('click',()=>{change(delta);load();});
    return {summary,users,activities,load:()=>Promise.all([summary(),users(),activities()])};
}
