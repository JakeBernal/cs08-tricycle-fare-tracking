import { apiRequest } from './api.js';
import { initializePasswords, saveSession, landingPage, setStatus } from './auth.js';
initializePasswords();
const form = document.getElementById('login-form');
const status = document.getElementById('form-status');
const params = new URLSearchParams(window.location.search);
if (params.get('registered') === '1') setStatus(status, params.get('verification')==='required'?'Account created with limited access. Log in and complete Discount Verification. Full account access requires reviewer approval.':'Account created and active. Log in with your email and password.', 'success');
else if (params.get('reason') === 'expired') setStatus(status, 'Your session has expired. Please log in again.');
else if (params.get('reason') === 'logout') setStatus(status, 'You have been logged out.', 'success');
form.addEventListener('submit', async event => {
    event.preventDefault();
    const email = form.elements.email.value.trim().toLowerCase();
    const password = form.elements.password.value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) { setStatus(status, 'Enter a valid email address of up to 150 characters.'); form.elements.email.focus(); return; }
    if (new TextEncoder().encode(password).length > 72) { setStatus(status, 'Password must not exceed 72 UTF-8 bytes.'); form.elements.password.focus(); return; }
    const button = form.querySelector('[type="submit"]'); if (button.disabled) return;
    button.disabled = true; button.textContent = 'Logging in...'; form.setAttribute('aria-busy', 'true'); setStatus(status, 'Checking your details...', 'loading');
    try {
        const data = await apiRequest('/api/auth/login', { method: 'POST', body: { email, password } });
        saveSession(data.token, data.user); form.reset(); setStatus(status, 'Login successful. Opening your account...', 'success'); window.location.replace(landingPage(data.user.role) + (params.get('registered') === '1' && data.user.role === 'passenger' ? '#discount-verification' : ''));
    } catch (error) { setStatus(status, error.message); status.focus(); button.disabled = false; button.textContent = 'Log in'; }
    finally { form.removeAttribute('aria-busy'); }
});
