// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import { apiRequest } from './api.js';
import { setStatus } from './auth.js';
import { el, button, dateNode } from './passenger-ui.js';
import { activationSummary, categoryLabels, documentLabels, documentPreview, phtInstant, renderApplication, renderDocuments } from './eligibility-ui.js';
import { adminTable, badge } from './admin-portal.js';

const decisionVerbs = { approved: 'Approve', rejected: 'Reject', revoked: 'Revoke' };
const countChips = [['submitted', 'Pending review', 'pending'], ['approved', 'Approved', 'approved'], ['rejected', 'Rejected', 'rejected']];
// Current Philippine time as a datetime-local value; the server stores UTC.
const phtFieldValue = (ms = Date.now()) => new Date(ms + 8 * 3600000).toISOString().slice(0, 16);

// Pure review-form validation so the rules can be regression tested without a DOM.
export function decisionValidation({ decision, reason = '', validFrom = '', validUntil = '', checked = 0, total = 0, now = Date.now() }) {
    if (decision !== 'approved') return String(reason).trim().length < 10 ? 'Explain the rejection or revocation using at least 10 characters.' : '';
    if (total > checked) {
        const remaining = total - checked;
        return 'Complete the ' + (remaining === 1 ? 'remaining checklist item' : 'remaining ' + remaining + ' checklist items') + ' before approval.';
    }
    if (!validFrom || !validUntil) return 'Enter the verified valid-from and valid-until dates in Philippine time.';
    let start, end;
    try { start = Date.parse(phtInstant(validFrom)); end = Date.parse(phtInstant(validUntil)); }
    catch (error) { return error.message; }
    if (!(start < end)) return 'The valid-until time must be after the valid-from time.';
    if (start > now) return 'The valid-from time must be the current time or earlier.';
    if (end <= now) return 'The valid-until time must be in the future.';
    return '';
}

export function initializeAdminEligibility() {
    const get = id => document.getElementById(id);
    const status = get('review-status'), form = get('review-decision'), access = get('review-access'), result = get('review-result');
    const preview = documentPreview(get('review-preview'));
    let page = 1, list = null, detail = null, busy = false, version = 0, attempted = false;
    const request = (path, options = {}) => apiRequest('/api/admin/eligibility' + path, { authenticated: true, ...options });
    const checklist = () => [...get('review-checklist').querySelectorAll('input[type="checkbox"]')];

    function accessNotice(title, message, next = '') {
        get('review-access-title').textContent = title;
        get('review-access-message').textContent = message;
        get('review-access-next').textContent = next;
        get('review-access-next').hidden = !next;
        access.hidden = false;
        get('review-content').hidden = true;
        status.hidden = true;
    }
    function clearResult() { result.hidden = true; result.replaceChildren(); }
    function clear() {
        version++; detail = null; attempted = false; preview.clear();
        get('review-detail').hidden = true;
        get('review-detail-values').replaceChildren();
        get('review-documents').replaceChildren();
        get('review-form-error').hidden = true;
        clearResult(); form.hidden = true;
    }
    function decisionProblem() {
        if (!detail || form.hidden) return '';
        return decisionValidation({
            decision: form.elements.decision.value,
            reason: form.elements.reason.value,
            validFrom: form.elements.valid_from.value,
            validUntil: form.elements.valid_until.value,
            checked: checklist().filter(input => input.checked).length,
            total: checklist().length
        });
    }
    function sync() {
        const approved = form.elements.decision.value === 'approved';
        get('review-validity').hidden = !approved;
        get('review-checklist').hidden = !approved;
        form.elements.reason.required = !approved;
        form.elements.valid_from.required = approved;
        form.elements.valid_until.required = approved;
        if (approved && !form.elements.valid_from.value) form.elements.valid_from.value = phtFieldValue();
        const problem = decisionProblem(), warning = get('review-form-error');
        warning.textContent = attempted ? problem : '';
        warning.hidden = !attempted || !problem;
        get('review-submit').disabled = busy || !detail || form.hidden || Boolean(problem);
        // Inline field markers appear only once the reviewer has used a field,
        // so the form never opens covered in errors.
        const mark = (node, invalid) => { if (invalid) node.setAttribute('aria-invalid', 'true'); else node.removeAttribute('aria-invalid'); };
        mark(form.elements.reason, attempted && !approved && form.elements.reason.value.trim().length > 0 && form.elements.reason.value.trim().length < 10);
        for (const node of [form.elements.valid_from, form.elements.valid_until]) mark(node, attempted && approved && !node.value);
        const until = form.elements.valid_until;
        try { if (approved) until.min = phtFieldValue(Date.parse(phtInstant(form.elements.valid_from.value)) + 60000); else until.removeAttribute('min'); }
        catch { until.removeAttribute('min'); }
        return problem;
    }
    function controls(disabled) {
        for (const node of get('admin-verification').querySelectorAll('button,input,select,textarea')) if (!node.matches('[data-close-preview]')) node.disabled = disabled;
        get('review-prev').disabled = disabled || page <= 1;
        get('review-next').disabled = disabled || !list || page * list.page_size >= list.total;
        get('review-detail-close').disabled = false;
        get('admin-verification').setAttribute('aria-busy', String(disabled));
        if (!disabled) sync();
    }
    function renderCounts() {
        const counts = get('review-counts'); counts.replaceChildren();
        for (const [key, label, tone] of countChips) counts.append(el('span', label + ': ' + (list.counts?.[key] || 0), 'review-chip review-chip-' + tone));
        counts.append(el('span', 'Counts cover every category and exclude your own applications. Approved counts can include expired approvals.', 'loaded-note'));
    }
    function applicantCell(app) {
        const cell = el('div', undefined, 'queue-applicant');
        cell.append(el('strong', app.passenger.name), el('span', app.passenger.email || 'Not recorded'));
        return cell;
    }
    function renderQueue() {
        const queue = get('review-queue'); queue.replaceChildren();
        queue.append(adminTable(['Application', 'Applicant', 'Category', 'Document type', 'Submitted (PHT)', 'Status', 'Action'], list.applications, app => [
            '#' + app.id, applicantCell(app), categoryLabels[app.category],
            app.document_types?.map(type => documentLabels[type] || 'Not recorded').join(', ') || 'Not recorded',
            app.submitted_at ? dateNode(app.submitted_at) : 'Not submitted', badge(app.status),
            button('Review application', () => show(app.id).catch(error => { clear(); setStatus(status, error.message); }))
        ], 'No applications match these filters.'));
        const first = list.total === 0 ? 0 : (list.page - 1) * list.page_size + 1;
        const last = Math.min(list.total, list.page * list.page_size);
        get('review-count-note').textContent = list.total === 0 ? 'No applications match these filters.' : 'Showing ' + first + '–' + last + ' of ' + list.total + ' matching applications.';
        get('review-page').textContent = 'Page ' + list.page + ' of ' + Math.max(1, Math.ceil(list.total / list.page_size));
    }
    async function show(id) {
        clear();
        const current = version;
        setStatus(status, 'Loading application and decision history...', 'loading');
        const loaded = await request('/applications/' + id);
        if (current !== version) return;
        detail = loaded;
        const app = detail.application;
        get('review-detail-title').textContent = 'Application #' + app.id + ' · ' + app.passenger.name + ' (#' + app.passenger.id + ')';
        renderApplication(get('review-detail-values'), detail);
        renderDocuments(get('review-documents'), detail.documents, preview);
        if (app.previous_application_id) get('review-detail-values').append(button('Open previous application #' + app.previous_application_id, () => show(app.previous_application_id).catch(error => setStatus(status, error.message))));
        form.reset();
        for (const option of form.elements.decision.options) option.disabled = app.status === 'approved' ? option.value !== 'revoked' : option.value === 'revoked';
        form.elements.decision.value = app.status === 'approved' ? 'revoked' : 'approved';
        if (form.elements.decision.value === 'approved') form.elements.valid_from.value = phtFieldValue();
        form.hidden = !['submitted', 'approved'].includes(app.status);
        get('review-detail').hidden = false;
        get('review-detail-title').focus();
        status.hidden = true;
        sync();
    }
    async function refresh() {
        if (busy) return;
        busy = true; clear(); controls(true); access.hidden = true; get('review-content').hidden = true;
        setStatus(status, 'Checking designated reviewer access...', 'loading');
        try {
            const config = await apiRequest('/api/eligibility/config');
            if (!config.enabled) { setStatus(status, config.message, 'loading'); return; }
            const query = new URLSearchParams({ page: String(page), q: get('review-search').value, category: get('review-category').value, status: get('review-state').value });
            list = await request('/applications?' + query);
            renderCounts(); renderQueue();
            get('review-content').hidden = false;
            status.hidden = true;
        } catch (error) {
            clear(); get('review-queue').replaceChildren(); get('review-count-note').textContent = '';
            if (error.status === 403) accessNotice('Reviewer access required', 'Your account is signed in but is not a designated eligibility reviewer, so the verification queue and private evidence stay hidden.', 'Ask the operator to designate this administrator as a reviewer, then choose Refresh queue. Every other administrator section keeps working.');
            else if (error.status === 503) accessNotice('Verification is unavailable', error.message, 'Try Refresh queue in a moment. If it continues, check the staging service and its database migration state.');
            else setStatus(status, error.message, 'error');
        } finally { busy = false; controls(false); }
    }
    form.elements.decision.addEventListener('change', sync);
    form.addEventListener('input', sync);
    // Leaving a field is the least noisy moment to reveal its inline message.
    for (const name of ['reason', 'valid_from', 'valid_until']) form.elements[name].addEventListener('blur', () => { attempted = true; sync(); });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy || !detail) return;
        attempted = true;
        if (sync()) return;
        const app = detail.application, decision = form.elements.decision.value, reason = form.elements.reason.value.trim();
        const validFrom = decision === 'approved' ? phtInstant(form.elements.valid_from.value) : undefined;
        const validUntil = decision === 'approved' ? phtInstant(form.elements.valid_until.value) : undefined;
        if (!window.confirm(decisionVerbs[decision] + ' application #' + app.id + ' — ' + app.passenger.name + ' · ' + categoryLabels[app.category] + '?')) return;
        busy = true; controls(true); preview.clear(); clearResult();
        setStatus(status, 'Recording the decision...', 'loading');
        try {
            const saved = await request('/applications/' + app.id + (decision === 'revoked' ? '/revoke' : '/decision'), { method: 'POST', expectedRevision: app.revision, body: { decision, reason: reason || undefined, valid_from: validFrom, valid_until: validUntil } });
            busy = false;
            await refresh();
            await show(app.id);
            result.replaceChildren(el('strong', 'Application #' + app.id + ' recorded as ' + ((saved?.application?.status) || decision) + '.'), el('span', ' Passenger account access: ' + activationSummary(detail?.activation) + ' An already signed-in passenger must refresh or sign in again.'));
            result.hidden = false;
            setStatus(status, 'Decision recorded. Previous history is retained.', 'success');
        } catch (error) {
            // Keep the application and the form so the reviewer can correct and retry.
            setStatus(status, error.message + ' The queue is unchanged unless a new status is shown; choose Refresh queue to recheck.', 'error');
            attempted = true; sync();
        } finally { busy = false; controls(false); }
    });
    get('review-detail-close').addEventListener('click', clear);
    get('review-filters').addEventListener('submit', event => { event.preventDefault(); page = 1; refresh(); });
    get('refresh-review').addEventListener('click', refresh);
    for (const [id, delta] of [['review-prev', -1], ['review-next', 1]]) get(id).addEventListener('click', () => { if (!busy) { page += delta; refresh(); } });
    return { refresh, clear };
}
