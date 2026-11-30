/**
 * Accessibility enhancer.
 *
 * The app re-renders whole views with innerHTML, so instead of touching every
 * template this watches the DOM (debounced) and applies, idempotently:
 *  - accessible names for icon/emoji-only buttons
 *  - navigation landmark + aria-current on the active tab, decorative SVG hidden
 *  - dialog semantics, focus move-in, focus trap, Escape to close, focus restore
 *  - live-region semantics for toasts
 *  - skip-to-content link and a focusable <main>
 * Never throws; safe to call more than once.
 */

const LABELS = {
    friendsBtn: 'Friends',
    notificationsBtn: 'Notifications',
    logoutBtn: 'Log out',
    fabLogBtn: 'Log putts',
    homeLogBtn: 'Log putts',
    bulkLogBack: 'Back',
    bwTimerToggle: 'Start or pause timer',
    closeBulkLogWizard: 'Close',
    tournamentUndo: 'Undo last putt',
    'btn-edit-session': 'Edit session',
    'btn-delete-session': 'Delete session',
    'btn-edit-routine': 'Edit routine',
    'btn-delete-routine': 'Delete routine',
    'btn-edit-game': 'Edit game',
    'btn-delete-game': 'Delete game'
};

const DIALOG_SELECTOR = '.bulk-wizard-overlay, .modal-overlay, .modal, [class$="-overlay"], [class*="-overlay "], [role="dialog"]';
const CLOSE_SELECTOR = '#closeBulkLogWizard, .bw-close-btn, .modal-close, .close-btn, button[id*="close" i], button[class*="close" i], [aria-label="Close"]';
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let scheduled = false;
let lastFocusBeforeDialog = null;
let activeDialog = null;

const visible = (el) => !!(el && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed') && getComputedStyle(el).visibility !== 'hidden');
const hasName = (el) => !!((el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || '').trim() || (el.textContent || '').replace(/[\s​]/g, '').match(/[A-Za-z0-9]/) || (el.getAttribute('title') || '').trim());

function labelButtons(root) {
    root.querySelectorAll('button, [role="button"], a[href]').forEach((el) => {
        if (el.getAttribute('aria-label')) return;
        const key = el.id && LABELS[el.id] ? el.id : Object.keys(LABELS).find(k => el.classList.contains(k));
        if (key) { el.setAttribute('aria-label', LABELS[key]); return; }
        if (hasName(el)) {
            // Emoji-only button that has a title: use it as the name
            const text = (el.textContent || '').trim();
            if (text && !/[A-Za-z0-9]/.test(text) && el.getAttribute('title')) el.setAttribute('aria-label', el.getAttribute('title'));
            return;
        }
        const cls = String(el.className || '');
        if (/close/i.test(cls + el.id)) el.setAttribute('aria-label', 'Close');
        else if (/back/i.test(cls + el.id)) el.setAttribute('aria-label', 'Back');
    });
    // Inputs with only a placeholder
    root.querySelectorAll('input:not([type="hidden"]):not([aria-label]), textarea:not([aria-label]), select:not([aria-label])').forEach((el) => {
        if ((el.labels && el.labels.length) || el.getAttribute('aria-labelledby')) return;
        const ph = el.getAttribute('placeholder') || el.getAttribute('title');
        if (ph) el.setAttribute('aria-label', ph);
    });
    root.querySelectorAll('img:not([alt])').forEach(img => img.setAttribute('alt', ''));
}

function enhanceNav() {
    const nav = document.getElementById('main-tabs');
    if (!nav) return;
    if (!nav.getAttribute('role')) nav.setAttribute('role', 'navigation');
    if (!nav.getAttribute('aria-label')) nav.setAttribute('aria-label', 'Main');
    nav.querySelectorAll('.tab').forEach((tab) => {
        if (tab.classList.contains('active')) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
        tab.querySelectorAll('svg').forEach(s => s.setAttribute('aria-hidden', 'true'));
    });
    // Segmented controls behave like tab buttons; expose which one is selected
    document.querySelectorAll('.seg-btn').forEach(b => b.setAttribute('aria-pressed', b.classList.contains('active') ? 'true' : 'false'));
    document.querySelectorAll('.fab-log svg, .home-log-btn svg').forEach(s => s.setAttribute('aria-hidden', 'true'));
}

function enhanceLiveRegions() {
    document.querySelectorAll('.toast-container, #toast-container, .toast').forEach((el) => {
        if (!el.getAttribute('role')) el.setAttribute('role', 'status');
        if (!el.getAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
    });
}

function ensureSkipLink() {
    const main = document.querySelector('main');
    if (!main) return;
    if (!main.id) main.id = 'main-content';
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    if (!document.querySelector('.skip-link')) {
        const a = document.createElement('a');
        a.className = 'skip-link';
        a.href = '#' + main.id;
        a.textContent = 'Skip to content';
        a.addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
        document.body.insertBefore(a, document.body.firstChild);
    }
}

// Only treat an element as a modal if it is positioned over the page and covers most of the
// viewport - a class name alone ("...-overlay") must never trap focus in a small widget.
function isModalLike(el) {
    if (el.getAttribute('role') === 'dialog') return true;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
    if (cs.pointerEvents === 'none') return false;
    const r = el.getBoundingClientRect();
    return r.width >= window.innerWidth * 0.8 && r.height >= window.innerHeight * 0.6;
}

function topDialog() {
    const candidates = [...document.querySelectorAll(DIALOG_SELECTOR)].filter(visible).filter(isModalLike)
        .filter(el => !el.parentElement || !el.parentElement.closest(DIALOG_SELECTOR));
    return candidates.length ? candidates[candidates.length - 1] : null;
}

function enhanceDialogs() {
    const dlg = topDialog();
    if (dlg && dlg !== activeDialog) {
        if (!dlg.getAttribute('role')) dlg.setAttribute('role', 'dialog');
        dlg.setAttribute('aria-modal', 'true');
        if (!dlg.getAttribute('aria-label') && !dlg.getAttribute('aria-labelledby')) {
            const h = dlg.querySelector('h1, h2, h3, [class*="title"]');
            dlg.setAttribute('aria-label', (h && h.textContent.trim().slice(0, 80)) || 'Dialog');
        }
        lastFocusBeforeDialog = document.activeElement && document.activeElement !== document.body ? document.activeElement : lastFocusBeforeDialog;
        activeDialog = dlg;
        if (!dlg.contains(document.activeElement)) {
            const first = dlg.querySelector(FOCUSABLE);
            if (first) first.focus({ preventScroll: true });
            else { dlg.setAttribute('tabindex', '-1'); dlg.focus({ preventScroll: true }); }
        }
    } else if (!dlg && activeDialog) {
        activeDialog = null;
        const back = lastFocusBeforeDialog;
        lastFocusBeforeDialog = null;
        if (back && document.contains(back)) back.focus({ preventScroll: true });
    }
}

function run() {
    scheduled = false;
    try {
        labelButtons(document);
        enhanceNav();
        enhanceLiveRegions();
        ensureSkipLink();
        enhanceDialogs();
    } catch (e) { /* never break the app */ }
}

function schedule() {
    if (scheduled) return;
    scheduled = true;
    (window.requestAnimationFrame || setTimeout)(run);
}

function onKeydown(e) {
    const dlg = topDialog();
    if (!dlg) return;
    if (e.key === 'Escape') {
        const close = dlg.querySelector(CLOSE_SELECTOR);
        if (close) { e.preventDefault(); close.click(); }
        return;
    }
    if (e.key === 'Tab') {
        const items = [...dlg.querySelectorAll(FOCUSABLE)].filter(visible);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (!dlg.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
}

export function initAccessibility() {
    if (window.__piA11y) return;
    window.__piA11y = true;
    try {
        new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
        document.addEventListener('keydown', onKeydown);
        schedule();
    } catch (e) { /* ignore */ }
}
