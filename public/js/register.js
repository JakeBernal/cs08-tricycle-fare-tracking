import { apiRequest } from './api.js';
import { initializePasswords, setStatus } from './auth.js';
initializePasswords();
const form = document.getElementById('register-form');
const status = document.getElementById('form-status');
const category = form.elements.passenger_category, categoryHelp = document.getElementById('category-help');
let verificationConfig;
function categoryInstructions() {
    categoryHelp.textContent = (category.value==='regular'?'Your account activates immediately. No supporting document is required.':(verificationConfig?.requirements[category.value] || '') + ' Your account has limited access until a designated reviewer approves your application. This demonstration accepts only operator-provided synthetic documents; do not upload real identification.');
}
category.addEventListener('change', categoryInstructions);
apiRequest('/api/eligibility/config').then(config => {
    verificationConfig = config; category.disabled = !config.enabled;
    const synthetic=config.registration?.syntheticOnly===true;
    document.getElementById('synthetic-registration').hidden=!synthetic;
    form.elements.synthetic_acknowledgement.required=synthetic;
    if(synthetic){form.elements.name.placeholder='Synthetic Passenger';form.elements.email.placeholder='Operator-approved staging email';}
    if(config.registration?.enabled===false){form.querySelector('[type="submit"]').disabled=true;setStatus(status,'New registrations are temporarily closed. Please try again later.');}
    categoryInstructions(); if (!config.enabled) categoryHelp.textContent = config.message + ' Register as Regular; you can apply later when verification is enabled.';
}).catch(() => { categoryHelp.textContent = 'Category verification is unavailable. Regular registration remains available.'; });
form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim().toLowerCase();
    const password = form.elements.password.value;
    const passenger_category = category.disabled ? 'regular' : category.value;
    let message, field;
    if (!name || name.length > 100 || /[\x00-\x1f\x7f]/.test(name)) { message = 'Enter your name using up to 100 characters without control characters.'; field = 'name'; }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) { message = 'Enter a valid email address of up to 150 characters.'; field = 'email'; }
    else if (password.length < 8 || new TextEncoder().encode(password).length > 72) { message = 'Password must have at least 8 characters and no more than 72 UTF-8 bytes.'; field = 'password'; }
    else if (password !== form.elements['confirm-password'].value) { message = 'The passwords do not match.'; field = 'confirm-password'; }
    if (message) { setStatus(status, message); form.elements[field].focus(); return; }
    const button = form.querySelector('[type="submit"]'); if (button.disabled) return;
    button.disabled = true; button.textContent = 'Creating account...'; form.setAttribute('aria-busy', 'true'); setStatus(status, 'Creating your passenger account...', 'loading');
    try {
        const result=await apiRequest('/api/auth/register', { method: 'POST', body: { name, email, password, passenger_category, synthetic_acknowledgement:form.elements.synthetic_acknowledgement.checked } });
        form.reset(); setStatus(status, 'Account created. Taking you to login...', 'success'); window.location.replace('/login.html?registered=1'+(result.activation?.status==='pending_verification'?'&verification=required':''));
    } catch (error) { setStatus(status, error.message); status.focus(); button.disabled = false; button.textContent = 'Create passenger account'; }
    finally { form.removeAttribute('aria-busy'); }
});
