// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { apiRequest } from './api.js';
import { readSession, verifySession, setStatus } from './auth.js';
import { createRouteMap } from './map.js';
import { notifyRecordsChanged, button, link, reportLink } from './passenger-ui.js';
import { initializeLocationAutocomplete } from './location-autocomplete.js';
import { validateCalculation, displayValues, changedValues, inputSnapshot, validateInput, calculationError } from './fare-view.js';
const form = document.getElementById('calculator-form');
const status = document.getElementById('calculation-status');
const saveStatus = document.getElementById('save-status');
const saveButton = document.getElementById('save-fare');
const reporting = document.getElementById('report-fare');
const calculateButton = document.getElementById('calculate');
const resetButton = document.getElementById('reset');
const differences = document.getElementById('saved-differences');
const routeDescription = document.getElementById('route-description');
const context = document.getElementById('fare-context');
const categoryLabels = { none:'Regular', student:'Student', senior:'Senior citizen', pwd:'PWD' };
const attempts = new Map();
let preview = null, submitted = null, busy = false, saving = false, revision = 0;
let routeMap = { clear() {}, show() {} };
function fingerprint(input) { return JSON.stringify([readSession()?.user.id ?? 'guest', input.origin.toLowerCase(), input.destination.toLowerCase(), input.discount_type]); }
function syncControls() {
    calculateButton.disabled = busy; resetButton.disabled = saving;
    for (const control of form.querySelectorAll('input,select')) control.disabled = saving;
    // Signed-in categories are selected by the server. The selector is only a
    // hypothetical guest estimate, never an entitlement control.
    const signedIn = Boolean(readSession());
    document.getElementById('discount-field').hidden = signedIn;
    form.elements.discount_type.disabled = saving || signedIn;
    document.getElementById('discount-help').textContent = signedIn
        ? 'Your current approved passenger discount is applied automatically. Accounts awaiting approval can preview the regular fare; saving requires activation.'
        : 'Guest category selections are hypothetical DEMO estimates. Saving uses only your current approved account eligibility.';
    saveButton.disabled = busy || !preview || attempts.has(fingerprint(submitted));
    const attempt = submitted && attempts.get(fingerprint(submitted));
    saveButton.textContent = saving ? 'Saving...' : attempt === 'saved' ? 'Saved' : attempt === 'uncertain' ? 'Save unconfirmed' : 'Save Fare';
    form.setAttribute('aria-busy', String(busy));
}
function clearResult() {
    reporting.replaceChildren();
    preview = null; submitted = null; routeMap.clear();
    document.querySelectorAll('.fare-breakdown dd').forEach(element => { element.textContent = '\u2014'; });
    context.textContent = 'Calculate a route to see current fare details.'; routeDescription.hidden = true;
    differences.replaceChildren(); differences.hidden = true; saveStatus.hidden = true;
    syncControls();
}
function render(data, saved = false) {
    reporting.replaceChildren();
    const user=readSession()?.user;
    if(!user)reporting.append(link('Report a Fare Issue','/login.html'),' Log in as a passenger and save the fare to submit a report.');
    else if(user.role==='passenger'){
        if(user.activation?.status==='pending_verification')reporting.append(link('Complete verification to save and report','/dashboard.html#discount-verification'));
        else if(saved)reporting.append(reportLink(data.fare_id));
        else reporting.append(button('Report a Fare Issue',()=>{
            if(busy)return;
            setStatus(saveStatus,'A report needs a saved fare. Choose Save Fare first, or select an existing estimate in History.','loading');
            saveStatus.append(document.createElement('br'),link('Choose saved fare','/history.html'));
            (saveButton.disabled?saveStatus:saveButton).focus();
        }));
    }
    const values = displayValues(data);
    for (const [key, value] of Object.entries(values)) document.getElementById('fare-' + key).textContent = value;
    const source = data.discount_source === 'verified_passenger' ? 'Verified passenger discount' : data.discount_source === 'guest_estimate' ? 'Guest estimate only - eligibility not verified' : 'Regular fare';
    context.textContent = (saved ? 'Saved fare' : 'DEMO preview') + ' - ' + categoryLabels[data.fare.discount_type] + ' - ' + source;
    routeDescription.textContent = 'A: ' + data.route.origin.name + ' \u2192 B: ' + data.route.destination.name;
    routeDescription.hidden = false; routeMap.show(data.route);
}
function invalidate() {
    revision++; clearResult(); setStatus(status, busy ? 'Inputs changed. The pending result will be discarded.' : 'Inputs changed. Calculate again to update your route and fare.', 'loading');
}
form.addEventListener('input', invalidate);
form.addEventListener('change', () => { if (preview) invalidate(); });
form.addEventListener('reset', () => {
    revision++; clearResult(); routeMap.clear(true); status.hidden = true;
});
form.addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const input = inputSnapshot(form); if (readSession()) input.discount_type = 'none';
    const error = validateInput(input);
    if (error) { clearResult(); setStatus(status, error); status.focus(); return; }
    const current = ++revision; clearResult(); busy = true; syncControls(); calculateButton.textContent = 'Calculating...';
    setStatus(status, 'Finding locations and calculating the road route. This may take a moment...', 'loading');
    try {
        const user = readSession() ? await verifySession() : null;
        const authenticated = Boolean(user && user.activation?.status !== 'pending_verification');
        const data = validateCalculation(await apiRequest('/api/routes/calculate', { method: 'POST', body: input, authenticated, timeoutMs: 60000 }));
        if (current !== revision) return;
        preview = data; submitted = input; render(data);
        setStatus(status, 'Route and DEMO fare calculated. Check the matched locations on the map.', 'success');
        document.getElementById('save-help').textContent = readSession() ? 'Saving recalculates the route and fare on the server. Values may change.' : 'Log in to save this fare. Saving recalculates the estimate.';
    } catch (error) { if (current === revision) { clearResult(); setStatus(status, calculationError(error)); } }
    finally { busy = false; calculateButton.textContent = 'Calculate Fare'; syncControls(); }
});
saveButton.addEventListener('click', async () => {
    if (busy || !preview || !submitted) return;
    if (!readSession()) { window.location.assign('/login.html'); return; }
    const key = fingerprint(submitted); if (attempts.has(key)) return;
    attempts.set(key, 'pending'); busy = true; saving = true; syncControls();
    const before = preview;
    setStatus(saveStatus, 'Recalculating and saving your fare...', 'loading');
    try {
        const data = await apiRequest('/api/fares', { method: 'POST', body: submitted, authenticated: true, timeoutMs: 60000, idempotencyKey: crypto.randomUUID() });
        // A successful write must never be retried because rendering failed.
        attempts.set(key, 'saved'); validateCalculation(data, true);
        render(data, true); preview = data;
        const changes = changedValues(before, data);
        differences.replaceChildren(); differences.hidden = false;
        const summary = document.createElement('p');
        summary.textContent = changes.length ? 'The server refreshed these values when saving (preview \u2192 saved):' : 'The saved fare amounts match your preview.';
        differences.append(summary);
        for (const change of changes) {
            const line = document.createElement('p'); line.textContent = change.key.replaceAll('_',' ') + ': ' + change.before + ' \u2192 ' + change.after; differences.append(line);
        }
        if (before.fare_setting_id !== data.fare_setting_id) {
            const line = document.createElement('p'); line.textContent = 'The active fare settings changed during saving.'; differences.append(line);
        }
        if (JSON.stringify(before.route) !== JSON.stringify(data.route)) {
            const line = document.createElement('p'); line.textContent = 'The saved route has been refreshed. The map and matched locations now show the saved response.'; differences.append(line);
        }
        setStatus(saveStatus, 'Fare #' + data.fare_id + ' saved successfully. The breakdown shows the actual saved result.', 'success');
        notifyRecordsChanged();
        if (readSession()?.user.role === 'passenger') {
            const historyLink = document.createElement('a'); historyLink.className = 'button button-light saved-history-link';
            historyLink.href = '/history.html?fare=' + encodeURIComponent(data.fare_id); historyLink.textContent = 'View History';
            saveStatus.append(document.createElement('br'), historyLink);
        }
    } catch (error) {
        if (attempts.get(key) === 'saved') {
            setStatus(saveStatus, 'The server saved this fare, but its details could not be displayed. Do not save it again.');
        } else if ([400,401,403,404,422,429,502,503,504].includes(error.status)) {
            attempts.delete(key); setStatus(saveStatus, calculationError(error));
            if (error.status === 403) {
                const link = document.createElement('a'); link.href='/dashboard.html#discount-verification'; link.textContent='Open Passenger Verification';
                saveStatus.append(document.createElement('br'),link);
            }
        } else {
            attempts.set(key, 'uncertain'); setStatus(saveStatus, 'We could not confirm whether this fare was saved. Check your fare history before trying again. Saving this trip is paused on this page to prevent a duplicate.');
        }
    } finally { busy = false; saving = false; syncControls(); }
});
createRouteMap(document.getElementById('route-map'), document.getElementById('map-status')).then(map => {
    routeMap = map; if (preview) routeMap.show(preview.route);
});
async function loadSettings() {
    const element = document.getElementById('settings-status');
    try {
        const { settings } = await apiRequest('/api/settings/fares');
        if (!Number.isSafeInteger(settings?.id)) throw new Error('Active fare settings could not be confirmed.');
        element.textContent = 'Active DEMO fare settings available. Calculations use the current server settings.';
    } catch (error) { element.textContent = error.message + ' Calculate Fare will check the current settings again.'; }
}
loadSettings(); syncControls();
initializeLocationAutocomplete(form);
