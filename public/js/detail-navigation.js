// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
export function createDetailNavigation(panel) {
    let origin = null, row = null, position = null;
    function close(restore = true) {
        row?.classList.remove('is-selected-record');
        origin?.setAttribute('aria-expanded', 'false');
        if (restore && position) {
            origin?.isConnected && origin.focus({ preventScroll: true });
            window.scrollTo({ ...position, behavior: 'instant' });
        }
        origin = null; row = null; position = null;
    }
    return {
        open(trigger) {
            close(false);
            origin = trigger || null;
            position = { left: window.scrollX, top: window.scrollY };
            row = origin?.closest('tr') || null;
            row?.classList.add('is-selected-record');
            origin?.setAttribute('aria-expanded', 'true');
            origin?.setAttribute('aria-controls', panel.id);
        },
        reveal() {
            panel.focus({ preventScroll: true });
            panel.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        },
        close
    };
}
