// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { apiRequest } from './api.js';
import { rateRows, ratesError } from './rates-data.js';
const status = document.getElementById('rates-status');
const values = document.getElementById('active-rates');
const refresh = document.getElementById('refresh-rates');
let pending = false;
async function loadRates() {
    if (pending) return;
    pending = true; refresh.disabled = true; values.hidden = true;
    values.replaceChildren(); status.textContent = 'Loading active fare settings...';
    values.setAttribute('aria-busy', 'true');
    try {
        const rows = rateRows(await apiRequest('/api/settings/fares'));
        for (const [label, value] of rows) {
            const row = document.createElement('div');
            const term = document.createElement('dt'), detail = document.createElement('dd');
            term.textContent = label; detail.textContent = value;
            row.append(term, detail); values.append(row);
        }
        values.hidden = false;
        status.textContent = 'Active settings loaded. DEMO fares for academic purposes only.';
    } catch (error) { status.textContent = ratesError(error); }
    finally { pending = false; refresh.disabled = false; values.setAttribute('aria-busy', 'false'); }
}
refresh.addEventListener('click', loadRates);
loadRates();
