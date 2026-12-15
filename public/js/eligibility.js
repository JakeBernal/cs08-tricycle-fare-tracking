// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { setStatus } from './auth.js';
import { el, button } from './passenger-ui.js';
import { categoryLabels, statusLabels, validityEnd, validateUpload, values, renderApplication, renderDocuments, documentPreview, verificationRequest, withdrawalConfirmation } from './eligibility-ui.js';
import { sampleDocuments } from './demo-documents.js';
export function initializePassengerEligibility() {
    const get = id => document.getElementById(id), status = get('verification-status');
    const create = get('eligibility-create'), upload = get('eligibility-upload'), preview = documentPreview(get('eligibility-preview'));
    const withdrawal=withdrawalConfirmation(get('withdrawal-dialog'));
    let config, summary, detail, page = 1, selectedId, busy = false, version = 0, categoryInitialized = false, samples;
    let choicesContext;
    function documentChoices(category){
        const context=String(detail?.application?.id||'new')+':'+category;
        const types=get('eligibility-document-type'),previous=types.value;
        types.replaceChildren();for(const [value,label]of Object.entries(config.documentTypes?.[category]||{})){const option=el('option',label);option.value=value;types.append(option);}
        if(context===choicesContext&&config.documentTypes?.[category]?.[previous])types.value=previous;
        choicesContext=context;samples?.refresh();
    }
    function instructions() {
        const category = create.elements.category.value;
        get('eligibility-requirements').textContent = config.requirements[category];
        get('enrollment-field').hidden = category !== 'student'; create.elements.enrollment_end.required = category === 'student';
        documentChoices(detail?.application?.category||category);
        get('upload-limits').textContent = `Fictional JPEG/PNG samples only; ${Math.floor(config.limits.maxBytes / 1024)} KiB maximum, ${config.limits.maxWidth} × ${config.limits.maxHeight} pixels, ${config.limits.maxPixels.toLocaleString()} total pixels, ${config.limits.maxFiles} files per application. Use the library below or an original approved image, unchanged. No real identity or medical documents.` + (config.retentionDays ? ` Private previews are available for ${config.retentionDays} days after upload.` : '');
    }
    function controls(disabled) {
        for (const node of get('discount-verification').querySelectorAll('button,input,select')) if (!node.matches('[data-close-preview]')) node.disabled = disabled;
        get('discount-verification').setAttribute('aria-busy', String(disabled));
    }
    async function mutate(action, message) {
        if (busy) return; busy = true; controls(true); setStatus(status,'Saving verification changes...','loading'); preview.clear();
        try { await action(); await load(); setStatus(status,message,'success'); }
        catch (error) { if (error.status === 409) await load().catch(() => {}); setStatus(status,error.message + (error.status === 409 ? ' The latest application has been reloaded.' : '')); }
        finally { busy = false; controls(false); await pagingState(); }
    }
    let lastList;
    async function pagingState() {
        get('eligibility-prev').disabled = busy || page <= 1;
        get('eligibility-next').disabled = busy || !lastList || page * lastList.page_size >= lastList.total;
    }
    async function show(id, focus = false) {
        const current = ++version; preview.clear(); detail = null; upload.hidden = true; get('eligibility-actions').replaceChildren();
        get('eligibility-detail').hidden = true;
        const loaded = await verificationRequest('/applications/' + id);
        if (current !== version) return;
        detail = loaded; selectedId = id;
        const app = detail.application, draft = app.status === 'draft' && summary.current_application_id === app.id;
        documentChoices(app.category);
        const target = get('eligibility-detail-values'); target.replaceChildren(); renderApplication(target, detail);
        get('eligibility-detail-title').textContent = 'Application #' + app.id;
        const docs = get('eligibility-documents'); docs.replaceChildren();
        renderDocuments(docs, detail.documents, preview, draft ? documentId => {
            if (!window.confirm('Remove this synthetic evidence from the draft?')) return;
            mutate(() => verificationRequest('/applications/' + app.id + '/documents/' + documentId, { method:'DELETE', expectedRevision:app.revision }), 'Draft evidence removed.');
        } : null);
        upload.hidden = !draft || !config.uploadsAvailable;
        if (draft && !config.uploadsAvailable) docs.append(el('p','Private synthetic storage is not configured. Uploads are unavailable.'));
        if (draft) get('eligibility-actions').append(button('Submit for review', () => mutate(() => verificationRequest('/applications/' + app.id + '/submit', { method:'POST', expectedRevision:app.revision }), 'Application submitted for review.')));
        if (['draft','submitted'].includes(app.status)) get('eligibility-actions').append(button('Withdraw application', () => {
            if(busy)return;
            withdrawal.open(()=>mutate(() => verificationRequest('/applications/' + app.id + '/withdraw', { method:'POST', expectedRevision:app.revision }), 'Application withdrawn. Your account and previous verification history remain unchanged.'));
        }, 'button button-danger'));
        get('eligibility-detail').hidden = false;
        if (focus) get('eligibility-detail-title').focus();
        if (busy) controls(true);
    }
    async function load() {
        config ||= await verificationRequest('/config');
        if (!config.enabled) { get('verification-content').hidden = true; setStatus(status,config.message,'loading'); return; }
        if(!samples&&config.sampleDocuments?.length)samples=sampleDocuments(config,{container:get('eligibility-samples'),fileInput:get('eligibility-file'),typeInput:get('eligibility-document-type'),getCategory:()=>detail?.application?.category||create.elements.category.value,getContext:()=>String(detail?.application?.id||'new')+':'+(detail?.application?.category||create.elements.category.value)});
        const [loadedSummary, list] = await Promise.all([verificationRequest('/me'),verificationRequest('/applications?page=' + page)]);
        summary = loadedSummary; lastList = list;
        window.dispatchEvent(new CustomEvent('activation-updated',{detail:summary.activation}));
        if (!categoryInitialized) { create.elements.category.value = summary.declared_category === 'regular' ? 'student' : summary.declared_category; categoryInitialized = true; }
        const target = get('verification-summary'); target.replaceChildren();
        values(target,[['Account access',summary.activation?.status==='pending_verification'?'Pending verification — limited access':'Active'],['Declared category',categoryLabels[summary.declared_category]],['Current effective eligibility', categoryLabels[summary.effective.category] + ' · ' + statusLabels[summary.effective.status]]]);
        instructions();
        const current = list.applications.find(app => app.id === summary.current_application_id);
        create.querySelector('[type="submit"]').textContent = current && ['rejected','revoked','withdrawn'].includes(current.status) ? 'Create a new application to resubmit' : 'Create application';
        create.hidden = current ? ['draft','submitted'].includes(current.status) : false;
        if (!current && summary.current_application_id) {
            const data = await verificationRequest('/applications/' + summary.current_application_id);
            create.hidden = ['draft','submitted'].includes(data.application.status);
        }
        const history = get('eligibility-history'); history.replaceChildren();
        for (const app of list.applications) {
            const row = el('article', undefined, 'eligibility-history-row'); row.append(el('p','#' + app.id + ' · ' + categoryLabels[app.category] + ' · ' + statusLabels[app.status]),
                button('View application #' + app.id, () => show(app.id, true).catch(error => setStatus(status,error.message)))); history.append(row);
        }
        if (!list.applications.length) history.append(el('p','No applications yet. You can apply for a discounted category above.','empty-state'));
        get('eligibility-page').textContent = 'Page ' + page + ' · ' + list.total + ' applications';
        get('verification-content').hidden = false;
        if (selectedId || summary.current_application_id) await show(selectedId || summary.current_application_id);
        else get('eligibility-detail').hidden = true;
        status.hidden = true; await pagingState();
    }
    create.elements.category.addEventListener('change', () => { if (config) instructions(); });
    create.addEventListener('submit', event => {
        event.preventDefault(); const category = create.elements.category.value;
        let enrollment_ends_at;
        try { if(category==='student'){validityEnd(create.elements.enrollment_end.value);enrollment_ends_at=create.elements.enrollment_end.value;}else enrollment_ends_at=null; }
        catch (error) { setStatus(status,error.message); return; }
        mutate(async () => { const result = await verificationRequest('/applications',{ method:'POST',body:{category,enrollment_ends_at} }); selectedId = result.application.id; page = 1; }, 'Draft created. Upload synthetic evidence before submitting.');
    });
    upload.addEventListener('submit', event => {
        event.preventDefault(); if (!detail) return;
        const file = get('eligibility-file').files[0]; let expiresAt;
        try { validateUpload(file,config,get('synthetic-confirm').checked); expiresAt = get('document-expiry').value ? validityEnd(get('document-expiry').value) : undefined; }
        catch (error) { setStatus(status,error.message); return; }
        mutate(async () => { await verificationRequest('/applications/' + detail.application.id + '/documents',{ method:'POST', expectedRevision:detail.application.revision,
            documentUpload:{file,synthetic:true,expiresAt,documentType:get('eligibility-document-type').value},timeoutMs:30000 }); upload.reset(); }, 'Synthetic evidence uploaded.');
    });
    get('refresh-verification').addEventListener('click', () => { if (!busy) load().catch(error => setStatus(status,error.message)); });
    for (const [id,delta] of [['eligibility-prev',-1],['eligibility-next',1]]) get(id).addEventListener('click', () => { if (!busy) { page += delta; load().catch(error => setStatus(status,error.message)); } });
    load().catch(error => setStatus(status,error.message));
}
