/**
 * "What's New" viewer, opened from the version button in the player profile (footer).
 *
 * RELEASES is player-facing release notes, newest first. Add an entry here each release
 * (CHANGELOG.md keeps the technical detail). The badge shows a dot until the current
 * version has been opened once on this device.
 */
import { escapeHtml } from './dialogs.js';

export const RELEASES = [
    {
        version: '10.11.1',
        title: 'iPhone app progress',
        items: [
            'Behind-the-scenes work on the iPhone version of Putting Improver.'
        ]
    },
    {
        version: '10.11.0',
        title: 'Getting ready for iPhone',
        items: [
            'Putting Improver is being prepared for iPhone and iPad.',
            'Signing in with Google in the Android app is fixed in the next app update.'
        ]
    },
    {
        version: '10.10.3',
        title: 'Clearer error messages',
        items: [
            'When something goes wrong, such as signing in or creating an account, the message now says what happened instead of just "Error".'
        ]
    },
    {
        version: '10.10.2',
        title: 'Profile fixes on desktop',
        items: [
            'On a computer, your player profile now fills its window edge to edge, and Sign out, Save and the version button stay visible at the bottom while the middle scrolls.'
        ]
    },
    {
        version: '10.10.1',
        title: 'Profile fixes on phones',
        items: [
            'Your player profile no longer hides your photo and name behind the orange header, and it now fills the width of the screen.',
            'The Android app is updated for Android 16.'
        ]
    },
    {
        version: '10.10.0',
        title: 'Reminders in the Android app',
        items: [
            'The Android app can now send the 7 pm streak reminder and the 9 am daily challenge reminder. Turn them on under Profile > Location (needs the updated app from Google Play).'
        ]
    },
    {
        version: '10.9.0',
        title: 'What\'s New and friendlier pop-ups',
        items: [
            'Open your profile and tap the version number (next to Sign out) to see what changed in each update.',
            'Rating a routine, picking a gender at sign-up and setting a profile picture URL now use the app\'s own pop-ups instead of the browser\'s plain boxes, which some phones and in-app browsers blocked.',
            'Reminders are tested end to end: turn them on under Profile > Location.'
        ]
    },
    {
        version: '10.8.0',
        title: 'A new line every day',
        items: [
            'The Home headline changes every day, with 230 motivational and disc golf lines.',
            'The app now reloads itself when a new version is ready, so no more hard refreshes. It waits if you\'re scoring or typing.'
        ]
    },
    {
        version: '10.7.3',
        title: 'Buttons that do something',
        items: [
            'Delete, reject, quit, leave and reset buttons now use the app\'s own confirmation pop-up, so they work everywhere.',
            'Fixed interactive games not recording weather.'
        ]
    },
    {
        version: '10.7.2',
        title: 'Friends fixed',
        items: [
            'Accepted friend requests now actually show up in both friends lists.',
            'Removing a friend removes the friendship completely, so you can add them again later.'
        ]
    },
    {
        version: '10.7.0',
        title: 'Reminders, safety and speed',
        items: [
            'Optional reminders: a streak reminder at 7 pm and a daily challenge reminder at 9 am (Profile > Location).',
            'Tighter security rules protect your stats from people you haven\'t friended.',
            'Sessions logged offline now sync reliably, one at a time.',
            'Better support for screen readers and keyboard navigation.'
        ]
    },
    {
        version: '10.6.8',
        title: 'Badges that work',
        items: [
            'Four badges that could never be earned (Triple Perfect, Accuracy Climb, Daily Hundred, Birthday Putts) now work.',
            'Backdated sessions no longer earn time-of-day badges.',
            'Badge descriptions now match what they actually check.'
        ]
    },
    {
        version: '10.6.0',
        title: 'A fresh look',
        items: [
            'New navigation, a cleaner Home screen and a quick scorer with big Make and Miss buttons.',
            'Desert-inspired colors with a dark mode.'
        ]
    }
];

const SEEN_KEY = 'pi_whatsnew_seen';

function safeGet() { try { return localStorage.getItem(SEEN_KEY); } catch (_) { return null; } }
function safeSet(v) { try { localStorage.setItem(SEEN_KEY, v); } catch (_) { /* private mode */ } }

/** True when the running version hasn't been opened in the viewer on this device. */
export function hasUnseenReleaseNotes(currentVersion) {
    return safeGet() !== String(currentVersion);
}

/** Small dot on the profile's version button while there is something unread. */
export function updateBadgeDot(currentVersion) {
    const badge = document.getElementById('profileVersionBtn');
    if (!badge) return;
    badge.classList.toggle('has-news', hasUnseenReleaseNotes(currentVersion));
}

/**
 * Open the viewer. Resolves when it is closed.
 * @param {string} currentVersion running version, e.g. '10.9.0'
 */
export function showWhatsNew(currentVersion) {
    if (document.getElementById('whats-new-modal')) return Promise.resolve();
    safeSet(String(currentVersion));
    updateBadgeDot(currentVersion);

    return new Promise((resolve) => {
        const previouslyFocused = document.activeElement;
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay pi-dialog-overlay';
        overlay.id = 'whats-new-modal';
        overlay.innerHTML = `
            <div class="modal-container pi-dialog pi-whatsnew" role="dialog" aria-modal="true" aria-labelledby="whatsNewTitle" tabindex="-1">
                <div class="pi-whatsnew-head">
                    <h2 class="pi-confirm-title" id="whatsNewTitle">What's New</h2>
                    <button type="button" class="pi-whatsnew-close" id="whatsNewClose" aria-label="Close">×</button>
                </div>
                <div class="pi-whatsnew-body">
                    ${RELEASES.map(r => `
                        <section class="pi-whatsnew-release">
                            <h3><span class="pi-whatsnew-ver">v${escapeHtml(r.version)}</span> ${escapeHtml(r.title)}
                                ${r.version === String(currentVersion) ? '<span class="pi-whatsnew-tag">You\'re here</span>' : ''}</h3>
                            <ul>${r.items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul>
                        </section>`).join('')}
                </div>
                <div class="pi-confirm-footer">
                    <button type="button" class="btn btn-primary" id="whatsNewDone">Got it</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);

        let done = false;
        const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
        function close() {
            if (done) return;
            done = true;
            document.removeEventListener('keydown', onKey, true);
            overlay.remove();
            try { previouslyFocused?.focus?.(); } catch (_) { /* element may be gone */ }
            resolve();
        }
        document.addEventListener('keydown', onKey, true);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
        overlay.querySelector('#whatsNewClose').addEventListener('click', close);
        overlay.querySelector('#whatsNewDone').addEventListener('click', close);
        overlay.querySelector('#whatsNewDone').focus();
    });
}
