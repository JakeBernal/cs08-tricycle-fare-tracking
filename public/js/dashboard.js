// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { requirePassenger, loadFares, summarize, loadedScope, selectRecords, recordError } from './passenger-data.js';
import { renderSummary, fareTable, profile, watchRecordsChanged } from './passenger-ui.js';
import { setStatus } from './auth.js';
import { initializePassengerEligibility } from './eligibility.js';
const status = document.getElementById('account-status');
const recordsStatus = document.getElementById('records-status');
const recent = document.getElementById('recent-fares');
const refresh = document.getElementById('refresh-records');
let user, loading = false;
async function load() {
    if (!user || loading) return; loading = true; refresh.disabled = true;
    setStatus(recordsStatus,'Loading your saved fare records...','loading'); recent.replaceChildren();
    document.querySelectorAll('[data-stat]').forEach(node=>{node.textContent='\u2014';});
    try {
        const records = await loadFares(user);
        renderSummary(records,summarize); recent.append(fareTable(selectRecords(records).slice(0,5),{recent:true}));
        document.getElementById('summary-scope').textContent = loadedScope(records.length);
        setStatus(recordsStatus,records.length ? 'Showing your '+Math.min(5,records.length)+' most recent loaded estimates.' : 'No saved estimates yet. Use Calculate Fare to create your first estimate.','success');
    } catch(error) { setStatus(recordsStatus,recordError(error)); document.getElementById('summary-scope').textContent='Summary unavailable. Refresh records to try again.'; }
    finally { loading = false; refresh.disabled = false; }
}
refresh.addEventListener('click',load);
(async()=>{
    try {
        user = await requirePassenger(); if (!user) return;
        document.getElementById('welcome').textContent='Welcome, '+user.name+'.';
        document.getElementById('profile-name').textContent=user.name; profile(user,document.getElementById('profile-details'));
        document.getElementById('account-content').hidden=false; status.hidden=true;
        initializePassengerEligibility();
        watchRecordsChanged(load); await load();
    } catch(error) { setStatus(status,recordError(error)); const retry=document.createElement('button'); retry.type='button';retry.className='button';retry.textContent='Retry verification';retry.addEventListener('click',()=>location.reload());status.append(document.createElement('br'),retry); }
})();
