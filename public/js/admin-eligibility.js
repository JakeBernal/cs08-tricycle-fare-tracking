// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { apiRequest } from './api.js';
import { setStatus } from './auth.js';
import { el, button, dateNode } from './passenger-ui.js';
import { categoryLabels,documentLabels, phtInstant, renderApplication, renderDocuments, documentPreview } from './eligibility-ui.js';
import { adminTable,badge } from './admin-portal.js';
export function initializeAdminEligibility() {
    const get = id => document.getElementById(id), status = get('review-status'), form = get('review-decision');
    const preview = documentPreview(get('review-preview'));
    const nav = button('Passenger Verification', () => {});
    nav.dataset.adminSection = 'verification'; nav.setAttribute('aria-controls','admin-verification'); nav.setAttribute('aria-pressed','false');
    document.querySelector('.admin-section-nav').insertBefore(nav,document.querySelector('[data-admin-section="fares"]'));
    let page = 1, list, detail, busy = false, version = 0;
    const request = (path, options = {}) => apiRequest('/api/admin/eligibility' + path, {authenticated:true,...options});
    function decisionFields() {
        const approved = form.elements.decision.value === 'approved';
        get('review-validity').hidden = !approved;
        get('review-checklist').hidden=!approved;
        form.elements.valid_from.required = approved; form.elements.valid_until.required = approved; form.elements.reason.required = !approved;
    }
    function clear() {
        version++; detail = null; preview.clear(); get('review-detail').hidden = true; get('review-detail-values').replaceChildren(); get('review-documents').replaceChildren(); form.hidden = true;
    }
    function controls(disabled) {
        for (const node of get('admin-verification').querySelectorAll('button,input,select,textarea')) if (!node.matches('[data-close-preview]')) node.disabled = disabled;
        get('review-prev').disabled = disabled || page <= 1; get('review-next').disabled = disabled || !list || page * list.page_size >= list.total;
        get('admin-verification').setAttribute('aria-busy',String(disabled));
    }
    async function show(id) {
        clear(); const current = version;
        setStatus(status,'Loading application and decision history...','loading');
        const result = await request('/applications/' + id);
        if (current !== version) return;
        detail = result; const app = detail.application;
        get('review-detail-title').textContent = 'Application #' + app.id + ' · ' + app.passenger.name + ' (#' + app.passenger.id + ')';
        renderApplication(get('review-detail-values'),detail); renderDocuments(get('review-documents'),detail.documents,preview);
        if(app.previous_application_id)get('review-detail-values').append(button('Open previous application #'+app.previous_application_id,()=>show(app.previous_application_id).catch(error=>setStatus(status,error.message))));
        form.reset();
        for (const option of form.elements.decision.options) option.disabled = app.status === 'approved' ? option.value !== 'revoked' : option.value === 'revoked';
        form.elements.decision.value = app.status === 'approved' ? 'revoked' : 'approved';
        form.hidden = !['submitted','approved'].includes(app.status); decisionFields();
        get('review-detail').hidden = false; get('review-detail-title').focus(); status.hidden = true;
    }
    async function refresh() {
        if (busy) return;
        busy = true; clear(); controls(true); get('review-content').hidden = true;
        setStatus(status,'Checking designated reviewer access...','loading');
        try {
            const config = await apiRequest('/api/eligibility/config');
            if (!config.enabled) { setStatus(status,config.message,'loading'); return; }
            const query = new URLSearchParams({page:String(page),q:get('review-search').value,category:get('review-category').value,status:get('review-state').value});
            list = await request('/applications?' + query);
            const counts = get('review-counts'); counts.replaceChildren();
            for (const [key,label] of [['submitted','Pending'],['approved','Approved decisions'],['rejected','Rejected']]) counts.append(el('p',label + ': ' + (list.counts[key] || 0)));
            counts.append(el('p','Counts cover all categories and exclude your own applications. Approved decisions may have expired.','loaded-note'));
            const queue = get('review-queue'); queue.replaceChildren();
            queue.append(adminTable(['Application','Applicant','Email','Category','Document type','Submitted (PHT)','Status','Action'],list.applications,app=>['#'+app.id,app.passenger.name,app.passenger.email||'Not recorded',categoryLabels[app.category],app.document_types?.map(type=>documentLabels[type]||'Not recorded').join(', ')||'Not recorded',app.submitted_at?dateNode(app.submitted_at):'Not submitted',badge(app.status),button('Review application',()=>show(app.id).catch(error=>{clear();setStatus(status,error.message);}))],'No applications match these filters.'));
            get('review-page').textContent = 'Page ' + page + ' · ' + list.total + ' matching applications';
            get('review-content').hidden = false; status.hidden = true;
        } catch (error) {
            clear(); get('review-queue').replaceChildren();
            setStatus(status,error.status === 403 ? 'Your account is not currently a designated eligibility reviewer. Other administrator features remain available.' : error.message);
        } finally { busy = false; controls(false); }
    }
    form.elements.decision.addEventListener('change',decisionFields);
    form.addEventListener('submit', async event => {
        event.preventDefault(); if (busy || !detail) return;
        const app = detail.application, decision = form.elements.decision.value, reason = form.elements.reason.value.trim();
        let valid_from, valid_until;
        try {
            if (decision === 'approved') {
                if([...get('review-checklist').querySelectorAll('input')].some(input=>!input.checked))throw new Error('Complete the manual review checklist before approval.');
                valid_from = phtInstant(form.elements.valid_from.value); valid_until = phtInstant(form.elements.valid_until.value);
            }
            else if (reason.length<10) throw new Error('Explain the rejection or revocation using at least 10 characters.');
        } catch (error) { setStatus(status,error.message); return; }
        if (!window.confirm('Confirm ' + decision + ' decision for application #' + app.id + '?')) return;
        busy = true; controls(true); preview.clear();
        setStatus(status,'Recording the decision...','loading');
        try {
            await request('/applications/' + app.id + (decision === 'revoked' ? '/revoke' : '/decision'), {method:'POST',expectedRevision:app.revision,body:{decision,reason:reason || undefined,valid_from,valid_until}});
            busy = false; await refresh(); await show(app.id); setStatus(status,'Decision recorded. Previous history is retained.','success');
        } catch (error) {
            clear(); setStatus(status,error.message + ' Reload the queue before trying again.');
            if (error.status === 403) get('review-content').hidden = true;
        } finally { busy = false; controls(false); }
    });
    get('review-filters').addEventListener('submit', event => { event.preventDefault(); page = 1; refresh(); });
    get('refresh-review').addEventListener('click',refresh);
    for (const [id,delta] of [['review-prev',-1],['review-next',1]]) get(id).addEventListener('click', () => { if (!busy) { page += delta; refresh(); } });
    return { refresh, clear };
}
