// Finds (or creates) the App Store provisioning profile for the app, using the
// App Store Connect API, and installs it for xcodebuild. Run by the iOS TestFlight workflow.
//
// Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH (.p8), BUNDLE_ID, CERT_SERIAL (hex)
// Writes to $GITHUB_OUTPUT: profile_name, profile_uuid
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, BUNDLE_ID, CERT_SERIAL, GITHUB_OUTPUT } = process.env;
for (const [k, v] of Object.entries({ ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, BUNDLE_ID, CERT_SERIAL })) {
    if (!v) { console.error(`Missing env ${k}`); process.exit(1); }
}

const b64url = (b) => Buffer.from(b).toString('base64url');
function token() {
    const now = Math.floor(Date.now() / 1000);
    const head = b64url(JSON.stringify({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' }));
    const body = b64url(JSON.stringify({ iss: ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' }));
    const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), {
        key: fs.readFileSync(ASC_KEY_PATH, 'utf8'), dsaEncoding: 'ieee-p1363'
    });
    return `${head}.${body}.${b64url(sig)}`;
}

async function api(method, url, body) {
    const res = await fetch(`https://api.appstoreconnect.apple.com${url}`, {
        method,
        headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${text.slice(0, 800)}`);
    return text ? JSON.parse(text) : {};
}

const norm = (s) => String(s).replace(/^0x/i, '').replace(/^0+/, '').toUpperCase();

// 1. Bundle ID record
const bundles = await api('GET', `/v1/bundleIds?filter[identifier]=${encodeURIComponent(BUNDLE_ID)}&limit=200`);
const bundle = bundles.data.find(b => b.attributes.identifier === BUNDLE_ID);
if (!bundle) throw new Error(`Bundle ID ${BUNDLE_ID} is not registered in Certificates, Identifiers & Profiles.`);

// 2. Our distribution certificate (matched by serial number)
const certs = await api('GET', `/v1/certificates?filter[certificateType]=DISTRIBUTION,IOS_DISTRIBUTION&limit=200`);
const cert = certs.data.find(c => norm(c.attributes.serialNumber) === norm(CERT_SERIAL));
if (!cert) throw new Error(`No Apple Distribution certificate with serial ${CERT_SERIAL} on this team. Check the DIST_CERT_P12 secret.`);
console.log(`Certificate: ${cert.attributes.name} (expires ${cert.attributes.expirationDate})`);

// 3. Reuse an active App Store profile for this bundle + certificate, or create one
const name = `Putting Improver App Store CI ${cert.attributes.serialNumber.slice(-6)}`;
const profiles = await api('GET', `/v1/bundleIds/${bundle.id}/profiles?limit=200`);
let profile = null;
for (const p of profiles.data) {
    const a = p.attributes;
    if (a.profileType !== 'IOS_APP_STORE' || a.profileState !== 'ACTIVE') continue;
    const pc = await api('GET', `/v1/profiles/${p.id}/certificates?limit=200`);
    if (pc.data.some(c => c.id === cert.id)) { profile = p; break; }
}
if (!profile) {
    console.log('Creating App Store provisioning profile');
    const created = await api('POST', '/v1/profiles', {
        data: {
            type: 'profiles',
            attributes: { name: `${name} ${new Date().toISOString().slice(0, 10)}`, profileType: 'IOS_APP_STORE' },
            relationships: {
                bundleId: { data: { type: 'bundleIds', id: bundle.id } },
                certificates: { data: [{ type: 'certificates', id: cert.id }] }
            }
        }
    });
    profile = created.data;
}
const { name: profileName, uuid, profileContent, expirationDate } = profile.attributes;
console.log(`Profile: ${profileName} (${uuid}, expires ${expirationDate})`);

// 4. Install where Xcode 16+/26 and older tools look
const buf = Buffer.from(profileContent, 'base64');
for (const dir of [
    path.join(os.homedir(), 'Library/Developer/Xcode/UserData/Provisioning Profiles'),
    path.join(os.homedir(), 'Library/MobileDevice/Provisioning Profiles')
]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${uuid}.mobileprovision`), buf);
}
if (GITHUB_OUTPUT) fs.appendFileSync(GITHUB_OUTPUT, `profile_name=${profileName}\nprofile_uuid=${uuid}\n`);
