
// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { apiRequest } from './api.js';
import { setStatus } from './auth.js';
import { money } from './fare-view.js';
import { createRouteMap } from './map.js';
import { createDetailNavigation } from './detail-navigation.js';
import { requirePassenger, loadFares, loadRoutes, ownedRecords, summarize, selectRecords, historicalRoute,
    historicalAmounts, categories, recordError, numeric } from './passenger-data.js';
import { el, button, dateNode, distance, fareTable, reportLink, notifyRecordsChanged, watchRecordsChanged } from './passenger-ui.js';
const get = id => document.getElementById(id);
const status=get('records-status'), list=get('records-list'), details=get('record-details');
const detailNavigation=createDetailNavigation(details);
const dialog=get('delete-dialog'), confirmButton=get('confirm-delete'), cancelButton=get('cancel-delete');
let user, fares=null, routes=null, faresError=null, routesError=null, mode='fares', loading=false;
let detailVersion=0, map=null, mapPromise=null, pendingDelete=null, deleting=false;
const uncertainDeletes=new Set();
function closeDetails(focus = true) {
    detailVersion++; details.hidden=true; get('historical-map-panel').hidden=true; map?.clear();
    detailNavigation.close(focus);
}
get('close-details').addEventListener('click',()=>closeDetails());
function rows() {
    return selectRecords(mode==='fares' ? fares||[] : routes||[], {
        search:get('history-search').value, discount:mode==='fares'?get('history-discount').value:'', sort:get('history-sort').value
    });
}
function routeTable(records) {
    if(!records.length)return el('p','No stored routes match this view. Routes are recorded when a fare is saved.','empty-state');
    const table=el('table',undefined,'records-table');table.append(el('caption','Loaded route history','sr-only'));
    const head=el('thead'),row=el('tr');
    for(const label of ['ID','Route','Distance','Date (PHT)','Action']){const cell=el('th',label);cell.scope='col';row.append(cell);}head.append(row);table.append(head);
    const body=el('tbody');
    for(const record of records){
        const tr=el('tr'); const route=el('div',undefined,'record-route');route.append(el('strong',record.origin_name),el('span','\u2192 '+record.destination_name));
        for(const [label,content] of [['ID',el('span',record.id)],['Route',route],['Distance',el('span',distance(record.distance_km))],['Date (PHT)',dateNode(record.created_at)],['Action',button('View route',event=>viewRoute(record,event.currentTarget))]]){
            const cell=el('td');cell.dataset.label=label;cell.append(content);tr.append(cell);
        }body.append(tr);
    }table.append(body);return table;
}
function render() {
    list.replaceChildren();get('history-summary').textContent='';
    const error=mode==='fares'?faresError:routesError;
    const all=mode==='fares'?fares:routes;
    if(error){setStatus(status,recordError(error));get('record-count').textContent='Records unavailable. Refresh records to try again.';return;}
    if(all===null){setStatus(status,'Loading your records...','loading');get('record-count').textContent='';return;}
    status.hidden=true;
    const records=rows();
    list.append(mode==='fares'?fareTable(records,{onView:viewFare,onDelete:askDelete,reporting:true}):routeTable(records));
    get('record-count').textContent='Showing '+records.length+' of '+all.length+' loaded '+(mode==='fares'?'saved fares.':'routes.');
    if(fares!==null){const summary=summarize(fares);get('history-summary').textContent='Loaded saved fare summary: '+summary.count+' estimates - '+money(summary.amount)+' estimated total - '+distance(summary.distance)+' represented. Not lifetime totals.';}
}
async function load() {
    if(!user||loading||deleting)return;loading=true;get('refresh-records').disabled=true;closeDetails(false);
    fares=null;routes=null;faresError=null;routesError=null;get('action-status').hidden=true;render();
    const results=await Promise.allSettled([loadFares(user),loadRoutes(user)]);
    if(results[0].status==='fulfilled'){fares=results[0].value;uncertainDeletes.clear();}else faresError=results[0].reason;
    if(results[1].status==='fulfilled')routes=results[1].value;else routesError=results[1].reason;
    loading=false;get('refresh-records').disabled=false;render();
}
for(const id of ['history-search','history-discount','history-sort'])get(id).addEventListener(id==='history-search'?'input':'change',()=>{closeDetails(false);render();});
for(const [id,value] of [['view-fares','fares'],['view-routes','routes']])get(id).addEventListener('click',()=>{
    mode=value;closeDetails(false);get('view-fares').setAttribute('aria-pressed',String(mode==='fares'));get('view-routes').setAttribute('aria-pressed',String(mode==='routes'));
    get('discount-filter-field').hidden=mode==='routes';get('history-discount').disabled=mode==='routes';render();
});
get('refresh-records').addEventListener('click',load);
function startDetails(title,trigger) {
    const version=++detailVersion;detailNavigation.open(trigger);details.hidden=false;map?.clear();get('historical-map-panel').hidden=true;
    get('detail-title').textContent=title;get('detail-values').replaceChildren();get('detail-status').hidden=true;
    return version;
}
function addDetails(entries) {
    const dl=el('dl',undefined,'profile-details historical-values');
    for(const [label,value] of entries){const row=el('div');row.append(el('dt',label));const dd=el('dd');dd.append(value?.nodeType?value:el('span',value));row.append(dd);dl.append(row);}
    get('detail-values').append(dl);
}
async function showStored(record,version) {
    const route=historicalRoute(record);
    if(!route){get('detail-values').append(el('p',record ? 'Stored GeoJSON is unavailable or invalid for this record. No route will be regenerated.' : 'The associated route is not in the loaded route history (at most 100 records), or route history is unavailable. No route will be regenerated.','loaded-note'));return;}
    get('historical-map-panel').hidden=false;
    if(!mapPromise)mapPromise=createRouteMap(get('route-map'),get('map-status'),{historical:true});
    const instance=await mapPromise;map=instance;if(version!==detailVersion)return;
    map.show(route);requestAnimationFrame(()=>{if(version===detailVersion)map.resize();});
}
function revealDetails(version) {
    if(version!==detailVersion)return;
    detailNavigation.reveal();requestAnimationFrame(()=>{if(version===detailVersion)map?.resize();});
}
async function viewFare(record,trigger) {
    if(!fares?.some(item=>item.id===record.id))return;
    const version=startDetails('Saved Fare #'+record.id,trigger);setStatus(get('detail-status'),'Loading historical fare values...','loading');
    try{
        const data=await apiRequest('/api/fares/'+encodeURIComponent(record.id),{authenticated:true});
        const [fare]=ownedRecords([data?.fare],user.id);if(fare.id!==record.id)throw new Error('The returned fare did not match the selected record.');
        if(version!==detailVersion)return;get('detail-status').hidden=true;
        addDetails([['Origin',fare.origin_name],['Destination',fare.destination_name],['Distance',distance(fare.distance_km)],
            ['Applied fare category',categories[fare.discount_type]||'Not recorded'],['Saved at',dateNode(fare.created_at)],
            ...historicalAmounts(fare).map(([label,value])=>[label,value===null?'Not recorded':money(value)]),
            ['Minimum fare applied',[true,1,'1'].includes(fare.minimum_fare_applied)?'Yes':[false,0,'0'].includes(fare.minimum_fare_applied)?'No':'Not recorded']]);
        get('detail-values').append(el('p','Historical values only. Discount rate and minimum-fare amount were not stored in this record. Current settings are not used.','loaded-note'));
        get('detail-values').append(reportLink(fare.id));
        const route=routes?.find(item=>Number(item.id)===Number(fare.route_id));await showStored(route,version);
    }catch(error){if(version===detailVersion)setStatus(get('detail-status'),recordError(error));}
    finally{revealDetails(version);}
}
async function viewRoute(record,trigger) {
    const version=startDetails('Stored Route #'+record.id,trigger);
    const seconds=numeric(record.duration_seconds);
    addDetails([['Origin',record.origin_name],['Destination',record.destination_name],['Distance',distance(record.distance_km)],
        ['Stored duration',seconds===null?'Not recorded':seconds.toLocaleString('en-PH')+' seconds'],['Saved at',dateNode(record.created_at)]]);
    get('detail-values').append(el('p','Route records remain after associated fare estimates are deleted. This is a stored road-driving estimate, not evidence of a completed trip.','loaded-note'));
    await showStored(record,version);revealDetails(version);
}
function askDelete(record) {
    if(deleting||!fares?.some(item=>item.id===record.id))return;
    if(uncertainDeletes.has(record.id)){setStatus(get('action-status'),'The previous deletion outcome is uncertain. Use Refresh records before trying again.');return;}
    pendingDelete=record;get('delete-description').textContent='Delete Fare #'+record.id+' from '+record.origin_name+' to '+record.destination_name+' ('+money(record.total_fare)+')? Existing reports keep their historical fare details.';
    get('delete-status').hidden=true;confirmButton.disabled=false;dialog.showModal();
}
cancelButton.addEventListener('click',()=>dialog.close());
dialog.addEventListener('cancel',event=>{if(deleting)event.preventDefault();});
dialog.addEventListener('close',()=>{if(!deleting)pendingDelete=null;});
confirmButton.addEventListener('click',async()=>{
    if(deleting||!pendingDelete)return;deleting=true;confirmButton.disabled=true;cancelButton.disabled=true;const record=pendingDelete;
    setStatus(get('delete-status'),'Deleting the saved fare...','loading');
    try{
        const data=await apiRequest('/api/fares/'+encodeURIComponent(record.id),{method:'DELETE',authenticated:true});
        if(Number(data?.fare_id)!==record.id)throw new Error('The deletion outcome could not be confirmed. Refresh records before trying again.');
        deleting=false;dialog.close();notifyRecordsChanged();await load();
        setStatus(get('action-status'),'Fare #'+record.id+' deleted. Its route history was retained. '+(faresError||routesError?'Some records could not be refreshed; use Refresh records to retry.':'Loaded records and summaries have been refreshed.'),'success');
    }catch(error){
        if(!error.status||error.status>=500)uncertainDeletes.add(record.id);
        setStatus(get('delete-status'),recordError(error)+(error.status?'':' Deletion may have completed; close this dialog and refresh records before trying again.'));
        // Refresh first after errors rather than repeating an uncertain write.
        confirmButton.disabled=true;
    }finally{deleting=false;cancelButton.disabled=false;}
});
(async()=>{
    try{
        user=await requirePassenger();if(!user)return;
        get('account-status').hidden=true;get('history-content').hidden=false;watchRecordsChanged(load);await load();
        const id=new URLSearchParams(location.search).get('fare');
        if(id){const record=fares?.find(item=>String(item.id)===id);if(record)await viewFare(record);
            else setStatus(get('action-status'),'The requested fare is not in your loaded records. Each list is limited to 100 records. No other account or record was requested.');}
    }catch(error){setStatus(get('account-status'),recordError(error));get('account-status').append(button('Retry verification',()=>location.reload()));}
})();
