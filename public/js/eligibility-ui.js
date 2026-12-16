// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import { apiRequest, ApiError } from './api.js';
import { readSession, clearSession } from './auth.js';
import { el, button, dateNode } from './passenger-ui.js';
export const categoryLabels = { regular: 'Regular', student: 'Student', senior: 'Senior citizen', pwd: 'PWD' };
export const documentLabels={school_id:'School ID',school_registration:'School Registration Form',pwd_id:'PWD ID',birth_certificate:'PSA Birth Certificate',senior_id:'Senior Citizen ID',government_dob_id:'Government ID showing date of birth'};
export const statusLabels = { draft:'Draft', submitted:'Pending review', approved:'Approved', rejected:'Rejected — correct evidence and resubmit', withdrawn:'Withdrawn', revoked:'Revoked', superseded:'Superseded', expired:'Expired', unverified:'Unverified', not_yet_valid:'Not yet valid' };
export const activationReasonLabels = { not_yet_valid: 'the recorded validity starts in the future', expired: 'the recorded validity has ended', unverified: 'no current approval is recorded', revoked: 'the approval was revoked', superseded: 'the approval was replaced' };
export function activationSummary(activation) {
    if (activation?.status !== 'pending_verification') return 'Active — full passenger features and any approved discount are available.';
    const reason = activationReasonLabels[activation.reason];
    return 'Pending verification — limited access' + (reason ? ' (' + reason + ')' : '') + '.';
}
export function validityEnd(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('Choose a valid date.');
    const start = Date.parse(date + 'T00:00:00+08:00');
    if (!Number.isFinite(start) || new Date(start + 8 * 3600000).toISOString().slice(0, 10) !== date) throw new Error('Choose a valid date.');
    return new Date(start + 86400000).toISOString();
}
export function phtInstant(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || '')) throw new Error('Enter verified validity dates in Philippine time.');
    const ms = Date.parse(value + ':00+08:00');
    if (!Number.isFinite(ms) || new Date(ms + 8 * 3600000).toISOString().slice(0, 16) !== value) throw new Error('Enter a valid date and time.');
    return new Date(ms).toISOString();
}
export function validateUpload(file, config, synthetic) {
    if (!synthetic) throw new Error('Confirm that this is a generated synthetic image without real personal information.');
    if (!file || !['image/jpeg','image/png'].includes(file.type) || !file.size) throw new Error('Choose one JPEG or PNG image.');
    if (file.size > config.limits.maxBytes) throw new Error('The image exceeds the configured file-size limit.');
}
export function values(target, rows) {
    const dl = el('dl', undefined, 'profile-details');
    for (const [label,value] of rows) {
        const row = el('div'), dd = el('dd'); dd.append(value?.nodeType ? value : el('span', value ?? 'Not recorded'));
        row.append(el('dt', label), dd); dl.append(row);
    }
    target.append(dl);
}
function detailBlock(target, heading, rows) {
    if (!rows.length) return;
    const section = el('section', undefined, 'review-block');
    section.append(el('h4', heading));
    values(section, rows);
    target.append(section);
}
export function renderApplication(target, detail) {
    const app = detail.application;
    // Grouped blocks keep the applicant, decision and validity window readable
    // without adding another page or hiding any existing history.
    detailBlock(target, 'Applicant', [...(app.passenger?[['Applicant',app.passenger.name],['Email',app.passenger.email||'Not recorded']]:[]),['Application', '#' + app.id], ['Category',categoryLabels[app.category]]]);
    if(detail.activation)detailBlock(target, 'Account access', [['Passenger account access',activationSummary(detail.activation)]]);
    detailBlock(target, 'Decision', [['Recorded status',statusLabels[app.status]], ['Current validity',statusLabels[app.effective_status || app.status]],
        ['Submitted', app.submitted_at ? dateNode(app.submitted_at) : 'Not submitted'], ['Decision date', app.decided_at ? dateNode(app.decided_at) : 'Not decided'],
        ['Decision / correction reason',app.decision_reason || 'None'], ['Previous application',app.previous_application_id ? '#' + app.previous_application_id : 'None']]);
    detailBlock(target, 'Validity window (PHT)', [['Valid from',app.valid_from ? dateNode(app.valid_from) : 'Not approved'], ['Valid until (exclusive)',app.valid_until ? dateNode(app.valid_until) : 'Not approved'],
        ...(app.category==='student'?[['Stated enrollment end (exclusive)',app.enrollment_ends_at ? dateNode(app.enrollment_ends_at) : 'Not recorded']]:[])]);
    const history = el('details'), summary = el('summary','Application history'); history.append(summary);
    for (const event of detail.events) {
        const line = el('p'); line.append(dateNode(event.created_at), el('span', ' — ' + event.event_type.replaceAll('_',' ') + (event.reason ? ': ' + event.reason : ''))); history.append(line);
    }
    if (!detail.events.length) history.append(el('p','No application events recorded.'));
    target.append(history);
}
export function withdrawalConfirmation(dialog) {
    const keep=dialog.querySelector('[data-keep-application]'),confirm=dialog.querySelector('[data-confirm-withdrawal]');
    let pending;
    keep.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{pending=null;});
    confirm.addEventListener('click',()=>{
        if(!dialog.open||!pending)return;
        const action=pending;pending=null;dialog.close();action();
    });
    return {open(action){if(dialog.open)return;pending=action;dialog.showModal();keep.focus();}};
}
export function documentPreview(dialog, contentPath = id => '/api/eligibility/documents/' + encodeURIComponent(id) + '/content') {
    const image = dialog.querySelector('img'), caption = dialog.querySelector('[data-preview-caption]');
    let objectUrl, version = 0;
    let scale=1;
    // A dialog cannot itself enter fullscreen. Keep its controls with the image.
    const content = dialog.querySelector('.preview-content');
    function clear() {
        version++;
        if (content && document.fullscreenElement === content) document.exitFullscreen().catch(() => {});
        if (dialog.open) dialog.close();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = null; image.removeAttribute('src'); scale = 1;
        if (image.style) image.style.width = '100%';
    }
    const controls=dialog.querySelector('[data-preview-controls]');
    if(typeof controls?.querySelectorAll==='function')for(const control of controls.querySelectorAll('[data-zoom]'))control.addEventListener('click',async()=>{
        if(control.dataset.zoom==='fullscreen'){
            try {
                if (document.fullscreenElement === content) await document.exitFullscreen();
                else await content.requestFullscreen();
            } catch { caption.textContent = 'Fullscreen is unavailable. Use the zoom controls to inspect the image.'; }
            return;
        }
        scale=control.dataset.zoom==='fit'?1:Math.min(3,Math.max(.5,scale+(control.dataset.zoom==='in'?.25:-.25)));image.style.width=scale*100+'%';
    });
    dialog.querySelector('[data-close-preview]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (dialog.open) dialog.close(); clear(); } });
    window.addEventListener('pagehide', clear);
    return { clear, async open(id) {
        clear(); const current = version;
        caption.textContent = 'Loading private synthetic evidence...'; if (!dialog.open) dialog.showModal();
        try {
            const token = readSession()?.token;
            if (!token) throw new ApiError('Log in to view your document.', 401);
            const response = await fetch(contentPath(id), {
                headers: { Authorization: 'Bearer ' + token }, cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(15000)
            });
            if (response.status === 401) { clearSession(); window.location.replace('/login.html?reason=expired'); }
            if (!response.ok) { const data = await response.json(); throw new ApiError(data.message || 'Document access denied.', response.status); }
            const blob = await response.blob();
            if (!['image/png','image/jpeg'].includes(blob.type)) throw new Error('Unexpected document response.');
            if (current !== version || !dialog.open) return;
            objectUrl = URL.createObjectURL(blob); image.src = objectUrl; caption.textContent = 'Private synthetic evidence. Close this preview when finished.';
        } catch (error) { if (current === version) caption.textContent = error.message; }
    } };
}
export function renderDocuments(target, documents, preview, onRemove) {
    const list = el('ul', undefined, 'eligibility-documents');
    for (const doc of documents) {
        const item = el('li'); item.append(el('span', (documentLabels[doc.document_type]||'Document type not recorded')+' · Evidence #' + doc.id + ' · ' + doc.mime_type + ' · ' + Math.ceil(doc.byte_size / 1024) + ' KiB '),
            button('Preview evidence #' + doc.id, () => preview.open(doc.id)));
        if (onRemove) item.append(button('Remove evidence #' + doc.id, () => onRemove(doc.id), 'button button-danger'));
        list.append(item);
    }
    target.append(list);
    if (!documents.length) target.append(el('p','No evidence uploaded. Submit only generated synthetic JPEG/PNG images.','empty-state'));
}
export const verificationRequest = (path, options = {}) => apiRequest('/api/eligibility' + path, { authenticated:true, ...options });
