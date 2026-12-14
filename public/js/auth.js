import { apiRequest, SESSION_KEY } from './api.js';
export function readSession() {
    try {
        const session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
        return session && typeof session.token === 'string' && session.token && validUser(session.user) ? session : null;
    } catch { return null; }
}
function validUser(user) {
    return user && Number.isSafeInteger(user.id) && user.id > 0 && typeof user.name === 'string' && typeof user.email === 'string' && ['passenger', 'admin'].includes(user.role);
}
export function saveSession(token, user) {
    if (typeof token !== 'string' || !token || !validUser(user)) throw new Error('The server returned incomplete account information. Please try again.');
    try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, activation:user.activation } }));
    } catch { throw new Error('Allow session storage in your browser to log in.'); }
}
export function clearSession() { try { sessionStorage.removeItem(SESSION_KEY); } catch { /* Nothing persisted. */ } }
export function logout() { clearSession(); window.location.replace('/login.html?reason=logout'); }
export function landingPage(role) { return role === 'admin' ? '/admin.html' : '/dashboard.html'; }
export async function verifySession() {
    const session = readSession();
    if (!session) { clearSession(); window.location.replace('/login.html'); return null; }
    const { user } = await apiRequest('/api/users/' + encodeURIComponent(session.user.id), { authenticated: true });
    if (!validUser(user)) throw new Error('Unable to verify your account information. Please log in again.');
    saveSession(session.token, user);
    return user;
}
export function setStatus(element, message, state = 'error') {
    element.textContent = message; element.dataset.state = state; element.hidden = false;
}
export function initializePasswords() {
    document.querySelectorAll('[data-password]').forEach(button => {
        button.addEventListener('click', () => {
            const input = document.getElementById(button.dataset.password);
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            button.textContent = show ? 'Hide' : 'Show';
            button.setAttribute('aria-pressed', String(show));
            button.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + (input.id === 'confirm-password' ? 'confirm password' : 'password'));
        });
    });
}
export async function initializeAccount(role) {
    const status = document.getElementById('account-status');
    try {
        const user = await verifySession();
        if (!user) return;
        if (user.role !== role) { window.location.replace(landingPage(user.role)); return; }
        document.getElementById('welcome').textContent = 'Welcome, ' + user.name + '.';
        for (const key of ['name', 'email', 'role']) document.getElementById('account-' + key).textContent = key === 'role' ? (user.role === 'admin' ? 'Administrator' : 'Passenger') : user[key];
        document.getElementById('account-content').hidden = false;
        setStatus(status, 'Session verified. You are signed in.', 'success');
        window.dispatchEvent(new Event('session-updated'));
    } catch (error) {
        setStatus(status, error.message);
        const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'button'; retry.textContent = 'Retry verification';
        retry.addEventListener('click', () => window.location.reload());
        status.append(document.createElement('br'), retry);
    }
}
