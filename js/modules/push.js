/**
 * Web push reminders (Firebase Cloud Messaging).
 *
 * Opt-in only. A device registers a token under users/{uid}/devices/{token}; the
 * hourly Cloud Function `sendReminders` reads those docs and sends the streak
 * and daily-challenge reminders. Works in browsers and the installed PWA. The
 * Android app wrapper needs the native push plugin before it can use this.
 */
import { VAPID_KEY } from '../config/firebase.js';

const TOKEN_KEY = 'pi_push_token';
const DEFAULT_PREFS = { streak: true, daily: true };

function uid() {
    return window.firebase?.auth?.().currentUser?.uid || null;
}

function deviceRef(token) {
    return window.firebase.firestore().collection('users').doc(uid()).collection('devices').doc(token);
}

export const pushManager = {
    /** True when this browser can receive reminders and a VAPID key has been configured. */
    isSupported() {
        try {
            if (!VAPID_KEY) return false;
            if (window.Capacitor?.isNativePlatform?.()) return false;
            if (!('Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window)) return false;
            if (typeof window.firebase?.messaging !== 'function') return false;
            const sdk = window.firebase.messaging;
            return typeof sdk.isSupported === 'function' ? !!sdk.isSupported() : true;
        } catch (e) { return false; }
    },

    permission() {
        return 'Notification' in window ? Notification.permission : 'unsupported';
    },

    /** Reminders are on for this device when permission is granted and a token is stored. */
    isEnabled() {
        return this.permission() === 'granted' && !!localStorage.getItem(TOKEN_KEY);
    },

    /** Ask permission, get a token, and register this device. */
    async enable(prefs = DEFAULT_PREFS) {
        if (!this.isSupported()) return { ok: false, reason: 'unsupported' };
        if (!uid()) return { ok: false, reason: 'signed-out' };
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return { ok: false, reason: perm === 'denied' ? 'denied' : 'dismissed' };

        const registration = await navigator.serviceWorker.ready;
        const token = await window.firebase.messaging().getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
        if (!token) return { ok: false, reason: 'no-token' };

        await deviceRef(token).set({
            token,
            enabled: true,
            prefs: { ...DEFAULT_PREFS, ...prefs },
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
            platform: String(navigator.userAgent || '').slice(0, 160),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        }, { merge: true });
        localStorage.setItem(TOKEN_KEY, token);
        return { ok: true };
    },

    /** Stop reminders on this device. */
    async disable() {
        const token = localStorage.getItem(TOKEN_KEY);
        try {
            if (token && uid()) await deviceRef(token).delete();
            if (typeof window.firebase?.messaging === 'function') await window.firebase.messaging().deleteToken();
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
