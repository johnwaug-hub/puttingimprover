/**
 * Web push reminders (Firebase Cloud Messaging).
 *
 * Opt-in only. A device registers a token under users/{uid}/devices/{token}; the
 * hourly Cloud Function `sendReminders` reads those docs and sends the streak
 * and daily-challenge reminders. Works in browsers, the installed PWA and (with the
 * @capacitor/push-notifications plugin built into the APK) the Android app.
 */
import { VAPID_KEY } from '../config/firebase.js';

const TOKEN_KEY = 'pi_push_token';
const DEFAULT_PREFS = { streak: true, daily: true };
const CHANNEL_ID = 'reminders'; // Android notification channel; the server names it in each message

function uid() {
    return window.firebase?.auth?.().currentUser?.uid || null;
}

function deviceRef(token) {
    return window.firebase.firestore().collection('users').doc(uid()).collection('devices').doc(token);
}

/**
 * Android app wrapper: the website runs inside Capacitor, which has no service-worker
 * push, so the native @capacitor/push-notifications plugin supplies an FCM token instead.
 * The plugin is reached through Capacitor's plugin proxy, so it is only present once the
 * installed APK was built with it (older APKs report "unsupported" and nothing breaks).
 */
function nativePlugin() {
    try {
        const cap = window.Capacitor;
        if (!cap?.isNativePlatform?.() || cap.getPlatform?.() !== 'android') return null;
        if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('PushNotifications')) return null;
        return cap.Plugins?.PushNotifications || null;
    } catch (e) { return null; }
}

// 'granted' | 'denied' | 'default' (Notification API vocabulary), cached because callers read it synchronously.
let nativePerm = 'default';
const toWebPerm = (p) => p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'default';

async function refreshNativePerm() {
    const PN = nativePlugin();
    if (!PN) return nativePerm;
    try { nativePerm = toWebPerm((await PN.checkPermissions()).receive); } catch (e) { /* keep last */ }
    return nativePerm;
}
refreshNativePerm();

/** Ask the plugin to register and wait for the FCM token (or give up). */
function getNativeToken(PN, timeoutMs = 15000) {
    return new Promise((resolve) => {
        let settled = false;
        const handles = [];
        const finish = (token) => {
            if (settled) return;
            settled = true;
            handles.forEach(h => { try { h.then(x => x.remove()); } catch (e) { /* ignore */ } });
            resolve(token);
        };
        handles.push(PN.addListener('registration', (t) => finish(t?.value || null)));
        handles.push(PN.addListener('registrationError', () => finish(null)));
        setTimeout(() => finish(null), timeoutMs);
        PN.register().catch(() => finish(null));
    });
}

export const pushManager = {
    /** True when this device can receive reminders (web push with a VAPID key, or the Android app with the push plugin). */
    isSupported() {
        try {
            if (window.Capacitor?.isNativePlatform?.()) return !!nativePlugin();
            if (!VAPID_KEY) return false;
            if (!('Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window)) return false;
            if (typeof window.firebase?.messaging !== 'function') return false;
            const sdk = window.firebase.messaging;
            return typeof sdk.isSupported === 'function' ? !!sdk.isSupported() : true;
        } catch (e) { return false; }
    },

    permission() {
        if (nativePlugin()) return nativePerm;
        return 'Notification' in window ? Notification.permission : 'unsupported';
    },

    /** Reminders are on for this device when permission is granted and a token is stored. */
    isEnabled() {
        return this.permission() === 'granted' && !!localStorage.getItem(TOKEN_KEY);
    },

    /**
     * Android app only: re-check the permission and refresh the stored token. FCM can rotate
     * a token; the old one then stops working, so the new one has to replace it. Call after sign-in.
     */
    async syncNative() {
        const PN = nativePlugin();
        const old = localStorage.getItem(TOKEN_KEY);
        if (!PN || !old || !uid()) return;
        if (await refreshNativePerm() !== 'granted') return;
        const token = await getNativeToken(PN);
        if (!token || token === old) return;
        try {
            const prefs = await this.getPrefs();
            await this._saveDevice(token, prefs);
            await deviceRef(old).delete().catch(() => undefined);
            localStorage.setItem(TOKEN_KEY, token);
        } catch (e) { /* try again next launch */ }
    },

    async _saveDevice(token, prefs) {
        const native = !!nativePlugin();
        await deviceRef(token).set({
            token,
            enabled: true,
            prefs: { ...DEFAULT_PREFS, ...prefs },
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
            platform: native ? 'android-app' : String(navigator.userAgent || '').slice(0, 160),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        }, { merge: true });
    },

    /** Android app: permission, FCM token, channel. */
    async _enableNative(PN, prefs) {
        let perm = await refreshNativePerm();
        if (perm !== 'granted') {
            try { nativePerm = toWebPerm((await PN.requestPermissions()).receive); } catch (e) { nativePerm = 'default'; }
            perm = nativePerm;
        }
        if (perm !== 'granted') return { ok: false, reason: perm === 'denied' ? 'denied' : 'dismissed' };

        try {
            await PN.createChannel({ id: CHANNEL_ID, name: 'Practice reminders', description: 'Streak and daily challenge reminders', importance: 4, visibility: 1 });
        } catch (e) { /* channel is optional; FCM falls back to the default one */ }

        const token = await getNativeToken(PN);
        if (!token) return { ok: false, reason: 'no-token' };
        await this._saveDevice(token, prefs);
        localStorage.setItem(TOKEN_KEY, token);
        return { ok: true };
    },

    /** Ask permission, get a token, and register this device. */
    async enable(prefs = DEFAULT_PREFS) {
        if (!this.isSupported()) return { ok: false, reason: 'unsupported' };
        if (!uid()) return { ok: false, reason: 'signed-out' };
        const PN = nativePlugin();
        if (PN) return this._enableNative(PN, prefs);
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return { ok: false, reason: perm === 'denied' ? 'denied' : 'dismissed' };

        const registration = await navigator.serviceWorker.ready;
        const token = await window.firebase.messaging().getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
        if (!token) return { ok: false, reason: 'no-token' };

        await this._saveDevice(token, prefs);
        localStorage.setItem(TOKEN_KEY, token);
        return { ok: true };
    },

    /** Stop reminders on this device. */
    async disable() {
        const token = localStorage.getItem(TOKEN_KEY);
        const PN = nativePlugin();
        try {
            if (token && uid()) await deviceRef(token).delete();
        } catch (e) { /* best effort */ }
        try {
            if (PN) await PN.unregister();
            else if (typeof window.firebase?.messaging === 'function') await window.firebase.messaging().deleteToken();
        } catch (e) { /* best effort */ }
        localStorage.removeItem(TOKEN_KEY);
        return { ok: true };
    },

    /** Current preferences for this device. */
    async getPrefs() {
        const token = localStorage.getItem(TOKEN_KEY);
        if (!token || !uid()) return { ...DEFAULT_PREFS };
        try {
            const snap = await deviceRef(token).get();
            return { ...DEFAULT_PREFS, ...(snap.exists ? snap.data().prefs : {}) };
        } catch (e) { return { ...DEFAULT_PREFS }; }
    },

    async setPrefs(prefs) {
        const token = localStorage.getItem(TOKEN_KEY);
        if (!token || !uid()) return;
        await deviceRef(token).set({ prefs, updatedAt: new Date().toISOString() }, { merge: true });
    }
};
