
// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { apiRequest } from './api.js';
import { setStatus } from './auth.js';
import { money } from './fare-view.js';
import { numeric, selectRecords, historicalAmounts, historicalRoute, categories, recordError } from './passenger-data.js';
import { el, button, dateNode, distance, fareTable } from './passenger-ui.js';
import { requireAdministrator, adminRecords, registeredUsers, filterUsers, dashboardData } from './admin-data.js';
import { initializeSettings } from './admin-settings.js';
import { createRouteMap } from './map.js';
import { createDetailNavigation } from './detail-navigation.js';
import { initializeAdminEligibility } from './admin-eligibility.js';
const get=id=>document.getElementById(id);
const resources={users:{data:null,error:null},fares:{data:null,error:null},routes:{data:null,error:null}};
const details=get('admin-record-details'), detailNavigation=createDetailNavigation(details);
let authorized=false,busy=false,snapshot=null,detailVersion=0,map=null,mapPromise=null;
function closeDetails(restore=true){detailVersion++;details.hidden=true;get('admin-map-panel').hidden=true;map?.clear();detailNavigation.close(restore);}
function deny(error){
    authorized=false;get('admin-content').hidden=true;closeDetails(false);
    for(const resource of Object.values(resources)){resource.data=null;resource.error=error;}
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    setStatus(get('account-status'),recordError(error));
}
const settings=initializeSettings({onUpdated:refreshOverview,onDenied:deny});
const verification=initializeAdminEligibility();
function activate(section){
    closeDetails(false);
    verification.clear();
    if(section==='verification')verification.refresh();
    for(const button of document.querySelectorAll('[data-admin-section]')){
        const selected=button.dataset.adminSection===section;button.setAttribute('aria-pressed',String(selected));get('admin-'+button.dataset.adminSection).hidden=!selected;
    }
}
for(const button of document.querySelectorAll('[data-admin-section]'))button.addEventListener('click',()=>activate(button.dataset.adminSection));
for(const button of document.querySelectorAll('[data-open-section]'))button.addEventListener('click',()=>activate(button.dataset.openSection));
function ownerName(record){const account=resources.users.data?.find(user=>Number(user.id)===Number(record.user_id));return account?account.name+' (#'+record.user_id+')':'Account #'+record.user_id;}
function table(headings,records,contents,emptyText){
    if(!records.length)return el('p',emptyText,'empty-state');
    const node=el('table',undefined,'records-table'),head=el('thead'),hr=el('tr');node.append(el('caption',headings.join(', '),'sr-only'));
    for(const label of headings){const th=el('th',label);th.scope='col';hr.append(th);}head.append(hr);node.append(head);const body=el('tbody');
    for(const record of records){const row=el('tr');contents(record).forEach((value,index)=>{const td=el('td');td.dataset.label=headings[index];td.append(value?.nodeType?value:el('span',value));row.append(td);});body.append(row);}node.append(body);return node;
}
function sectionReady(name,target){
    target.replaceChildren();const resource=resources[name],status=get(name+'-status');
    if(resource.error){setStatus(status,recordError(resource.error)+' Use Refresh dashboard to retry.');return false;}
    if(resource.data===null){setStatus(status,'Loading '+name+'...','loading');return false;}
    status.hidden=true;return true;
}
function renderUsers(){
    const target=get('users-list');get('users-count').textContent='';if(!sectionReady('users',target))return;
    const records=filterUsers(resources.users.data,get('user-search').value,get('user-role').value);
    target.append(table(['ID','Name','Email','Role','Registered (PHT)'],records,user=>[user.id,user.name,user.email,user.role==='admin'?'Administrator':'Passenger',dateNode(user.created_at)],'No registered users match this view.'));
    get('users-count').textContent='Showing '+records.length+' of '+resources.users.data.length+' registered accounts returned by the API.';
}
function renderFares(){
    const target=get('admin-fares-list');get('admin-fares-count').textContent='';if(!sectionReady('fares',target))return;
    const records=selectRecords(resources.fares.data,{search:get('admin-fare-search').value,discount:get('admin-discount').value,sort:get('admin-fare-sort').value});
    target.append(fareTable(records,{onView:viewFare,ownerName}));get('admin-fares-count').textContent='Showing '+records.length+' of '+resources.fares.data.length+' loaded saved estimates across all accounts.';
}
function routeLabel(record){const node=el('div',undefined,'record-route');node.append(el('strong',record.origin_name),el('span','\u2192 '+record.destination_name));return node;}
function renderRoutes(){
    const target=get('admin-routes-list');get('admin-routes-count').textContent='';if(!sectionReady('routes',target))return;
    const records=selectRecords(resources.routes.data,{search:get('admin-route-search').value,sort:get('admin-route-sort').value});
    target.append(table(['ID','Route','Account','Distance','Saved (PHT)','Action'],records,record=>[record.id,routeLabel(record),ownerName(record),distance(record.distance_km),dateNode(record.created_at),button('View route',event=>viewRoute(record,event.currentTarget))],'No stored routes match this view.'));
    get('admin-routes-count').textContent='Showing '+records.length+' of '+resources.routes.data.length+' loaded routes across all accounts.';
}
function renderOverview(){
    for(const node of document.querySelectorAll('[data-admin-stat]')){const key=node.dataset.adminStat;node.textContent=key==='totalEstimatedFare'?money(snapshot.stats[key]):snapshot.stats[key].toLocaleString('en-PH');}
    get('admin-recent-fares').replaceChildren(fareTable(snapshot.fareRecords.slice(0,5).map(record=>({...record,total_fare:Number(record.total_fare),distance_km:Number(record.distance_km)})),{recent:true,onView:viewFare,ownerName:record=>record.passenger}));
    const logs=snapshot.activityLogs;
    get('activity-list').replaceChildren(table(['Account','Action','Description','Time (PHT)'],logs,log=>[log.user_name||('Account #'+(log.user_id??'unavailable')),log.action,log.description,dateNode(log.created_at)],'No activity logs have been recorded.'));
}
async function refreshOverview(){
    try{snapshot=dashboardData(await apiRequest('/api/admin/dashboard',{authenticated:true}));renderOverview();}
    catch(error){if(error.status===403)deny(error);else setStatus(get('account-status'),'Settings update completed, but dashboard data could not refresh. '+recordError(error));}
}
async function loadAll(){
    if(busy||settings.isSaving())return;busy=true;get('refresh-admin').disabled=true;get('admin-content').hidden=true;closeDetails(false);
    setStatus(get('account-status'),'Verifying administrator access and loading the dashboard...','loading');
    try{
        const user=await requireAdministrator();if(!user)return;
        // This endpoint authorizes the actual JWT role before global record APIs run.
        snapshot=dashboardData(await apiRequest('/api/admin/dashboard',{authenticated:true}));authorized=true;
        get('welcome').textContent='Welcome, '+user.name+'.';renderOverview();get('account-status').hidden=true;get('admin-content').hidden=false;
        for(const resource of Object.values(resources)){resource.data=null;resource.error=null;}renderUsers();renderFares();renderRoutes();
        const results=await Promise.allSettled([
            apiRequest('/api/users',{authenticated:true}).then(registeredUsers),
            apiRequest('/api/fares',{authenticated:true}).then(data=>adminRecords(data.fares)),
            apiRequest('/api/routes',{authenticated:true}).then(data=>adminRecords(data.routes,'routes')),
            settings.load()
        ]);
        for(const [index,name] of ['users','fares','routes'].entries()){
            if(results[index].status==='fulfilled')resources[name].data=results[index].value;
            else{resources[name].error=results[index].reason;if(results[index].reason.status===403)deny(results[index].reason);}
        }
        if(authorized){renderUsers();renderFares();renderRoutes();}
    }catch(error){deny(error);}
    finally{busy=false;get('refresh-admin').disabled=false;}
}
for(const [id,event,render] of [['user-search','input',renderUsers],['user-role','change',renderUsers],['admin-fare-search','input',renderFares],['admin-discount','change',renderFares],['admin-fare-sort','change',renderFares],['admin-route-search','input',renderRoutes],['admin-route-sort','change',renderRoutes]])get(id).addEventListener(event,()=>{closeDetails(false);render();});
get('refresh-admin').addEventListener('click',loadAll);
get('admin-close-details').addEventListener('click',()=>closeDetails());
function startDetail(title,trigger){const version=++detailVersion;detailNavigation.open(trigger);details.hidden=false;get('admin-detail-title').textContent=title;get('admin-detail-status').hidden=true;get('admin-detail-values').replaceChildren();get('admin-map-panel').hidden=true;map?.clear();return version;}
function addValues(values){const dl=el('dl',undefined,'profile-details historical-values');for(const [label,value] of values){const row=el('div'),dd=el('dd');dd.append(value?.nodeType?value:el('span',value));row.append(el('dt',label),dd);dl.append(row);}get('admin-detail-values').append(dl);}
async function showRoute(record,version){
    const route=historicalRoute(record);
    if(!route){get('admin-detail-values').append(el('p','Stored geometry is unavailable, invalid, or outside the loaded 100-route window. No route is regenerated.','loaded-note'));return;}
    get('admin-map-panel').hidden=false;if(!mapPromise)mapPromise=createRouteMap(get('route-map'),get('admin-map-status'),{historical:true});map=await mapPromise;
    if(version!==detailVersion)return;map.show(route);requestAnimationFrame(()=>{if(version===detailVersion)map.resize();});
}
function reveal(version){if(version===detailVersion){detailNavigation.reveal();requestAnimationFrame(()=>{if(version===detailVersion)map?.resize();});}}
async function viewFare(record,trigger){
    if(!authorized)return;const version=startDetail('Historical Fare #'+record.id,trigger);setStatus(get('admin-detail-status'),'Loading stored fare values...','loading');
    try{
        const data=await apiRequest('/api/fares/'+encodeURIComponent(record.id),{authenticated:true});const [fare]=adminRecords([data.fare]);
        if(fare.id!==Number(record.id))throw new Error('The returned fare did not match this record.');if(version!==detailVersion)return;
        get('admin-detail-status').hidden=true;
        addValues([['Account',ownerName(fare)],['Origin',fare.origin_name],['Destination',fare.destination_name],['Distance',distance(fare.distance_km)],['Discount category',categories[fare.discount_type]||'Not recorded'],['Saved (PHT)',dateNode(fare.created_at)],
            ...historicalAmounts(fare).map(([label,value])=>[label,value===null?'Not recorded':money(value)]),['Minimum fare applied',[true,1,'1'].includes(fare.minimum_fare_applied)?'Yes':[false,0,'0'].includes(fare.minimum_fare_applied)?'No':'Not recorded'],['Settings version',numeric(fare.fare_setting_id)===null?'Not recorded':'#'+fare.fare_setting_id]]);
        get('admin-detail-values').append(el('p','Historical amounts only. Current rates are never applied. Original discount rates and minimum-fare amounts are not stored in these records.','loaded-note'));
        await showRoute(resources.routes.data?.find(route=>route.id===Number(fare.route_id)),version);
    }catch(error){if(error.status===403)deny(error);else if(version===detailVersion)setStatus(get('admin-detail-status'),recordError(error));}
    finally{reveal(version);}
}
async function viewRoute(record,trigger){
    if(!authorized)return;const version=startDetail('Stored Route #'+record.id,trigger);
    addValues([['Account',ownerName(record)],['Origin',record.origin_name],['Destination',record.destination_name],['Distance',distance(record.distance_km)],['Stored duration',numeric(record.duration_seconds)===null?'Not recorded':Number(record.duration_seconds)+' seconds'],['Saved (PHT)',dateNode(record.created_at)]]);
    await showRoute(record,version);reveal(version);
}
loadAll();
