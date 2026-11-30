/**
 * Client error reporter.
 *
 * Captures uncaught errors and unhandled promise rejections and writes a small,
 * rate-limited report to the `error_logs` Firestore collection (create-only for
 * signed-in users; nobody can read it from the client - view it in the Firebase
 * console). Never throws and never blocks the app.
 */
const MAX_REPORTS_PER_SESSION = 15;
const MAX_QUEUE_BEFORE_SIGN_IN = 10;

// Noise that isn't actionable: browser quirks, extensions, sign-in popup warnings.
const IGNORE = [
    /ResizeObserver loop/i,
    /Cross-Origin-Opener-Policy/i,
    /Script error\.?$/i,
    /chrome-extension:|moz-extension:/i,
    /Failed to update a ServiceWorker/i,
    /auth\/(popup-closed-by-user|cancelled-popup-request|invalid-credential|wrong-password|user-not-found|too-many-requests)/i,
    /Network ?Error|Failed to fetch|Load failed|NetworkError when attempting/i
];

const seen = new Set();
let sent = 0;
let queued = [];

function appVersion() {
    try { return typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''; } catch (e) { return ''; }
}

function currentUid() {
    try { return window.firebase?.auth?.().currentUser?.uid || null; } catch (e) { return null; }
}

async function send(report) {
    try {
        const uid = currentUid();
        if (!uid || !window.firebase?.firestore) return false;
        await window.firebase.firestore().collection('error_logs').add({ ...report, uid });
        sent++;
        return true;
    } catch (e) {
        return false; // reporting must never cause its own errors
    }
}

async function flushQueue() {
    const items = queued;
    queued = [];
    for (const r of items) {
        if (sent >= MAX_REPORTS_PER_SESSION) break;
        if (!(await send(r))) { queued.push(r); break; }
    }
}

export function reportError(err, kind = 'error', source = '') {
    try {
        const message = String((err && (err.message || err.reason?.message)) || err || 'unknown').slice(0, 500);
        if (IGNORE.some(rx => rx.test(message) || rx.test(source))) return;
        const stack = String((err && err.stack) || '').slice(0, 1500);
        const key = message + '|' + stack.slice(0, 120);
        if (seen.has(key) || sent >= MAX_REPORTS_PER_SESSION) return;
        seen.add(key);

        const report = {
            message,
            stack,
            source: String(source || '').slice(0, 300),
            url: String(location.pathname + location.hash).slice(0, 200),
            version: appVersion(),
            ua: String(navigator.userAgent || '').slice(0, 200),
            ts: new Date().toISOString(),
            kind
        };

        if (!currentUid()) {
            if (queued.length < MAX_QUEUE_BEFORE_SIGN_IN) queued.push(report);
            return;
        }
        send(report);
    } catch (e) { /* swallow */ }
}

export function initErrorReporter() {
    if (window.__piErrorReporter) return;
    window.__piErrorReporter = true;

    window.addEventListener('error', (e) => {
        const src = e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : '';
        reportError(e.error || e.message, 'error', src);
    });
    window.addEventListener('unhandledrejection', (e) => {
        reportError(e.reason || 'Unhandled rejection', 'promise', '');
    });

    // Send anything captured before sign-in once a user is available.
    try {
        window.firebase?.auth?.().onAuthStateChanged((u) => { if (u && queued.length) flushQueue(); });
    } catch (e) { /* firebase not ready yet - queue stays until next report */ }
}
