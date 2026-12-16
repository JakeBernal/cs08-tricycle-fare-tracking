import { readSession, logout, landingPage } from './auth.js';
const toggle = document.querySelector('.menu-toggle');
const nav = document.getElementById('main-nav');
function closeMenu() { nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Open navigation'); }
toggle.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(expanded)); toggle.setAttribute('aria-label', expanded ? 'Close navigation' : 'Open navigation'); nav.classList.toggle('is-open', expanded);
});
nav.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && nav.classList.contains('is-open')) { closeMenu(); toggle.focus(); } });
window.matchMedia('(min-width: 801px)').addEventListener('change', closeMenu);
function updateNavigation() {
    const session = readSession();
    const container = document.querySelector('.nav-auth');
    nav.querySelector('[data-passenger-history]')?.remove();
    nav.querySelector('[data-passenger-reports]')?.remove();
    const about = nav.querySelector('a[href="/about.html"]');

    if (session?.user.role === 'passenger') {
        const history = document.createElement('a');
        history.href = '/history.html'; history.textContent = 'History';
        history.dataset.page = 'history'; history.dataset.passengerHistory = '';
        nav.insertBefore(history, about || container);
        if (session.user.activation?.status !== 'pending_verification') {
            const reports = document.createElement('a');
            reports.href = '/reports.html'; reports.textContent = 'My Reports';
            reports.dataset.page = 'reports'; reports.dataset.passengerReports = '';
            nav.insertBefore(reports, about || container);
        }
    }
    document.querySelectorAll('[data-history-shortcut]').forEach(link => {
        link.href = session ? (session.user.role === 'admin' ? '/admin.html' : '/history.html') : '/login.html';
        link.textContent = session ? (session.user.role === 'admin' ? 'View system records' : 'View history') : 'Log in to view history';
    });
    if (session) {
        const link = document.createElement('a'); link.href = landingPage(session.user.role); link.className = 'button button-outline'; link.textContent = session.user.role === 'admin' ? 'Admin dashboard' : 'My account';
        if (['dashboard', 'admin'].includes(document.body.dataset.page)) link.setAttribute('aria-current', 'page');
        const button = document.createElement('button'); button.type = 'button'; button.className = 'button'; button.textContent = 'Log out'; button.addEventListener('click', logout);
        container.replaceChildren(link, button);
    }
    document.querySelectorAll('[data-page]').forEach(link => { if (link.tagName === 'A' && link.dataset.page === document.body.dataset.page) link.setAttribute('aria-current', 'page'); });
}
updateNavigation();
window.addEventListener('session-updated', updateNavigation);
// Recheck restored protected pages so back navigation cannot reveal a logged-out profile.
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
