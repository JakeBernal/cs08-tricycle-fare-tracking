// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { money } from './fare-view.js';
import { categories, philippineTime, timestamp, numeric } from './passenger-data.js';
export function el(tag, text, className) {
    const node = document.createElement(tag); if (text !== undefined) node.textContent = text;
    if (className) node.className = className; return node;
}
export function link(text, href, className = 'button button-light') {
    const node = el('a',text,className); node.href = href; return node;
}
export function button(text, action, className = 'button button-light') {
    const node = el('button',text,className); node.type = 'button'; node.addEventListener('click',action); return node;
}
export function dateNode(value) {
    const node = el('time',philippineTime(value)); if (timestamp(value) !== null) node.dateTime = new Date(timestamp(value)).toISOString(); return node;
}
export function distance(value) { return numeric(value) === null ? 'Not recorded' : Number(value).toLocaleString('en-PH',{maximumFractionDigits:3}) + ' km'; }
export function renderSummary(records, summarize, container = document) {
    const stats = summarize(records);
    container.querySelector('[data-stat="count"]').textContent = stats.count;
    container.querySelector('[data-stat="amount"]').textContent = money(stats.amount);
    container.querySelector('[data-stat="distance"]').textContent = distance(stats.distance);
}
export function reportLink(id) {
    return link('Report a Fare Issue','/reports.html?fare='+encodeURIComponent(id));
}
export function fareTable(records, { recent = false, onView, onDelete, ownerName, reporting = false } = {}) {
    if (!records.length) return el('p','No saved fares to show. Calculate and save an estimate to get started.','empty-state');
    const table = el('table',undefined,'records-table');
    const caption = el('caption',recent?'Recent saved fare estimates':'Loaded saved fare estimates','sr-only'); table.append(caption);
    const headings = recent ? ['Route','Category','Estimate','Action'] : ['ID','Route','Distance','Category','Estimate','Date (PHT)','Actions'];
    if(ownerName)headings.splice(recent?1:2,0,'Account');
    const head = el('thead'), hr = el('tr'); for (const text of headings) { const th = el('th',text); th.scope = 'col'; hr.append(th); } head.append(hr); table.append(head);
    const body = el('tbody');
    for (const record of records) {
        const row = el('tr');
        function cell(label, child) { const td = el('td'); td.dataset.label = label; td.append(child); row.append(td); return td; }
        if (!recent) cell('ID',el('span',record.id));
        const route = el('div',undefined,'record-route'); route.append(el('strong',record.origin_name),el('span','\u2192 '+record.destination_name));
        if (recent) { const meta = el('small'); meta.append(dateNode(record.created_at),el('span',' - '+distance(record.distance_km))); route.append(meta); }
        cell('Route',route);
        if(ownerName)cell('Account',el('span',ownerName(record)));
        if (!recent) cell('Distance',el('span',distance(record.distance_km)));
        cell('Category',el('span',categories[record.discount_type] || 'Not recorded'));
        cell('Estimate',el('strong',money(record.total_fare),'record-amount'));
        if (!recent) cell('Date (PHT)',dateNode(record.created_at));
        const actions = el('div',undefined,'record-actions');
        actions.append(onView ? button('View',event=>onView(record,event.currentTarget)) : link('View','/history.html?fare='+encodeURIComponent(record.id)));
        if (reporting) actions.append(reportLink(record.id));
        if (onDelete) actions.append(button('Delete',()=>onDelete(record),'button button-danger'));
        cell(recent?'Action':'Actions',actions); body.append(row);
    }
    table.append(body); return table;
}
export function profile(user, target) {
    const dl = el('dl',undefined,'profile-details');
    for (const [label,value] of [['Name',user.name],['Email',user.email],['Role','Passenger'],['Member since',philippineTime(user.created_at)]]) {
        const row=el('div'); row.append(el('dt',label),el('dd',value)); dl.append(row);
    }
    target.replaceChildren(dl);
}
export function notifyRecordsChanged() {
    // No personal record data is persisted or broadcast.
    try { localStorage.setItem('trike.recordsChanged',String(Date.now())); } catch { /* Same-page refresh still works. */ }
}
export function watchRecordsChanged(refresh) {
    let changed = false;
    window.addEventListener('storage',event=>{if(event.key==='trike.recordsChanged'){changed=true;if(!document.hidden){changed=false;refresh();}}});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&changed){changed=false;refresh();}});
}
