import { apiRequest } from './api.js';
import { initializePasswords, setStatus } from './auth.js';
initializePasswords();
const form = document.getElementById('register-form');
const status = document.getElementById('form-status');
form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim().toLowerCase();
    const password = form.elements.password.value;
    let message, field;
    if (!name || name.length > 100) { message = 'Enter your name using up to 100 characters.'; field = 'name'; }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) { message = 'Enter a valid email address of up to 150 characters.'; field = 'email'; }
    else if (password.length < 8 || new TextEncoder().encode(password).length > 72) { message = 'Password must have at least 8 characters and no more than 72 UTF-8 bytes.'; field = 'password'; }
    else if (password !== form.elements['confirm-password'].value) { message = 'The passwords do not match.'; field = 'confirm-password'; }
    if (message) { setStatus(status, message); form.elements[field].focus(); return; }
    const button = form.querySelector('[type="submit"]'); if (button.disabled) return;
    button.disabled = true; button.textContent = 'Creating account...'; form.setAttribute('aria-busy', 'true'); setStatus(status, 'Creating your passenger account...', 'loading');
    try {
        await apiRequest('/api/auth/register', { method: 'POST', body: { name, email, password } });
        form.reset(); setStatus(status, 'Account created. Taking you to login...', 'success'); window.location.replace('/login.html?registered=1');
    } catch (error) { setStatus(status, error.message); status.focus(); button.disabled = false; button.textContent = 'Create passenger account'; }
    finally { form.removeAttribute('aria-busy'); }
});
