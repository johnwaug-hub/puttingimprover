// Unit tests for the reminders device registration, web and Android-app paths.
//   node --test tests/unit/push.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.window = globalThis;
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'test-agent' }, configurable: true });

// Fake Firestore: users/{uid}/devices/{token}
const docs = new Map();
globalThis.firebase = {
    auth: () => ({ currentUser: { uid: 'u1' } }),
    firestore: () => ({ collection: () => ({ doc: () => ({ collection: () => ({ doc: (id) => ({
        set: async (d) => { docs.set(id, { ...(docs.get(id) || {}), ...d }); },
        delete: async () => { docs.delete(id); },
        get: async () => ({ exists: docs.has(id), data: () => docs.get(id) })
    }) }) }) }) })
};

// Fake native plugin
function fakePlugin({ perm = 'prompt', grant = 'granted', tokens = ['tok-A'] } = {}) {
    const listeners = {}; const calls = [];
    let state = perm;
    const PN = {
        calls,
        checkPermissions: async () => ({ receive: state }),
        requestPermissions: async () => { calls.push('requestPermissions'); state = grant; return { receive: state }; },
        createChannel: async (c) => { calls.push('createChannel:' + c.id); },
        addListener: (ev, cb) => { listeners[ev] = cb; return Promise.resolve({ remove: () => { delete listeners[ev]; } }); },
        register: async () => { calls.push('register'); setTimeout(() => tokens.length ? listeners.registration?.({ value: tokens.shift() }) : listeners.registrationError?.({ error: 'x' }), 0); },
        unregister: async () => { calls.push('unregister'); }
    };
    globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true, Plugins: { PushNotifications: PN } };
    return PN;
}

const { pushManager } = await import('../../js/modules/push.js');
const reset = () => { docs.clear(); delete store.pi_push_token; };

test('native: unsupported when the APK has no push plugin', () => {
    globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => false };
    assert.equal(pushManager.isSupported(), false);
});

test('native: iOS app stays unsupported (no APNs setup)', () => {
    globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: () => true, Plugins: { PushNotifications: {} } };
    assert.equal(pushManager.isSupported(), false);
});

test('native: enable asks permission, creates the channel, saves the FCM token', async () => {
    reset(); const PN = fakePlugin();
    assert.equal(pushManager.isSupported(), true);
    const r = await pushManager.enable({ streak: true, daily: false });
    assert.deepEqual(r, { ok: true });
    assert.ok(PN.calls.includes('requestPermissions') && PN.calls.includes('createChannel:reminders') && PN.calls.includes('register'));
    assert.equal(store.pi_push_token, 'tok-A');
    assert.equal(docs.get('tok-A').platform, 'android-app');
    assert.deepEqual(docs.get('tok-A').prefs, { streak: true, daily: false });
    assert.equal(pushManager.isEnabled(), true);
});

test('native: denied permission saves nothing', async () => {
    reset(); fakePlugin({ grant: 'denied' });
    const r = await pushManager.enable();
    assert.deepEqual(r, { ok: false, reason: 'denied' });
    assert.equal(docs.size, 0); assert.equal(store.pi_push_token, undefined);
    assert.equal(pushManager.isEnabled(), false);
});

test('native: registration error reports no-token', async () => {
    reset(); fakePlugin({ perm: 'granted', tokens: [] });
    const r = await pushManager.enable();
    assert.deepEqual(r, { ok: false, reason: 'no-token' });
    assert.equal(docs.size, 0);
});

test('native: a rotated token replaces the old one and keeps prefs', async () => {
    reset(); fakePlugin({ perm: 'granted', tokens: ['tok-1'] });
    await pushManager.enable({ streak: false, daily: true });
    fakePlugin({ perm: 'granted', tokens: ['tok-2'] });
    await pushManager.syncNative();
    assert.equal(store.pi_push_token, 'tok-2');
    assert.ok(!docs.has('tok-1') && docs.has('tok-2'));
    assert.deepEqual(docs.get('tok-2').prefs, { streak: false, daily: true });
});

test('native: syncNative with the same token changes nothing', async () => {
    reset(); fakePlugin({ perm: 'granted', tokens: ['same'] });
    await pushManager.enable();
    fakePlugin({ perm: 'granted', tokens: ['same'] });
    await pushManager.syncNative();
    assert.equal(docs.size, 1); assert.equal(store.pi_push_token, 'same');
});

test('native: disable deletes the device doc, unregisters, clears the token', async () => {
    reset(); const PN = fakePlugin({ perm: 'granted', tokens: ['gone'] });
    await pushManager.enable();
    await pushManager.disable();
    assert.equal(docs.size, 0); assert.equal(store.pi_push_token, undefined);
    assert.ok(PN.calls.includes('unregister'));
    assert.equal(pushManager.isEnabled(), false);
});

test('web: enable still registers a browser token (platform is the user agent)', async () => {
    reset(); delete globalThis.Capacitor;
    globalThis.Notification = { permission: 'default', requestPermission: async () => { globalThis.Notification.permission = 'granted'; return 'granted'; } };
    Object.defineProperty(globalThis.navigator, 'serviceWorker', { value: { ready: Promise.resolve({}) }, configurable: true });
    globalThis.PushManager = function () {};
    const messaging = () => ({ getToken: async () => 'web-tok', deleteToken: async () => true });
    messaging.isSupported = () => true;
    globalThis.firebase.messaging = messaging;
    assert.equal(pushManager.isSupported(), true);
    assert.deepEqual(await pushManager.enable(), { ok: true });
    assert.equal(docs.get('web-tok').platform, 'test-agent');
    assert.equal(pushManager.isEnabled(), true);
    await pushManager.disable();
    assert.equal(docs.size, 0); assert.equal(pushManager.isEnabled(), false);
});
