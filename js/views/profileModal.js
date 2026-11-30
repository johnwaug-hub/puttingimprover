/**
 * (c) 2024-2027 Lock Jaw Disc Golf / John Waugaman. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL - Unauthorized copying, modification,
 * distribution, or use is strictly prohibited. Protected under DMCA.
 */
/**
 * Profile modal (render, open/close, save, picture).
 *
 * These are App methods, split out of app.js unchanged and mixed into App.prototype
 * (see the Object.assign call after the class in app.js), so `this` is the App instance.
 */
import { achievementManager } from '../modules/achievements.js';
import { analyticsManager } from '../modules/analytics.js';
import { authManager } from '../modules/auth.js';
import { backgroundManager } from '../modules/backgrounds.js';
import { showInputModal } from '../modules/dialogs.js';
import { hasUnseenReleaseNotes } from '../modules/whatsNew.js';
import { pushManager } from '../modules/push.js';
import { putterRatingManager } from '../modules/putterRating.js';
import { storageManager } from '../modules/storage.js';
import { userManager } from '../modules/user.js';

export const profileModalMethods = {

    /**
     * Render profile modal
     */
    renderProfileModal() {
        console.log('🔓 renderProfileModal called');
        try {
            const user = this.state.selectedUserProfile;
            if (!user) {
                console.warn('🔓 No user profile selected, returning empty');
                return '';
            }
            console.log('🔓 Rendering profile for:', user.displayName);

            const currentUser = userManager.getCurrentUser();
            const isOwnProfile = currentUser && (user.id === currentUser.id);

            // Format birthday
            const birthday = user.birthday ? new Date(user.birthday).toLocaleDateString() : 'Not set';

            // XP / level calculation
            const seasonXp = user.seasonXp || 0;
            const xpPerLevel = 500;
            const maxLevel = 15;
            const currentLevel = Math.min(Math.floor(seasonXp / xpPerLevel) + 1, maxLevel);
            const xpIntoLevel = seasonXp % xpPerLevel;
            const xpPct = Math.min((xpIntoLevel / xpPerLevel) * 100, 100).toFixed(1);

            // Member since
            const memberSince = new Date(user.createdAt || Date.now()).toLocaleDateString();

            // Linked accounts (own profile only)
            let linkedHtml = '';
            if (isOwnProfile) {
                const linkedProviders = authManager.getLinkedProviders();
                const hasPassword = linkedProviders.includes('password');
                const hasGoogle  = linkedProviders.includes('google.com');
                const hasApple   = linkedProviders.includes('apple.com');
                linkedHtml = `
                    <p class="profile-panel-section-title">Linked accounts</p>
                    <div class="linked-accounts-list">
                        <div class="linked-account-row">
                            <div class="linked-account-info">
                                <span class="linked-account-icon">🔑</span>
                                <div>
                                    <div class="linked-account-name">Email &amp; Password</div>
                                    <div class="linked-account-status">${hasPassword ? '✅ Linked' : '—'}</div>
                                </div>
                            </div>
                        </div>
                        <div class="linked-account-row">
                            <div class="linked-account-info">
                                <span class="linked-account-icon">🌐</span>
                                <div>
                                    <div class="linked-account-name">Google</div>
                                    <div class="linked-account-status">${hasGoogle ? '✅ Linked' : 'Not linked'}</div>
                                </div>
                            </div>
                            ${hasGoogle
                                ? (linkedProviders.length > 1 ? `<button type="button" class="btn btn-danger btn-small" id="unlinkGoogleBtn">Unlink</button>` : '')
                                : `<button type="button" class="btn btn-secondary btn-small" id="linkGoogleBtn">Link Google</button>`}
                        </div>
                        <div class="linked-account-row">
                            <div class="linked-account-info">
                                <span class="linked-account-icon">🍎</span>
                                <div>
                                    <div class="linked-account-name">Apple</div>
                                    <div class="linked-account-status">${hasApple ? '✅ Linked' : 'Not linked'}</div>
                                </div>
                            </div>
                            ${hasApple
                                ? (linkedProviders.length > 1 ? `<button type="button" class="btn btn-danger btn-small" id="unlinkAppleBtn">Unlink</button>` : '')
                                : `<button type="button" class="btn btn-secondary btn-small" id="linkAppleBtn">Link Apple</button>`}
                        </div>
                    </div>`;
            }

            // State abbreviation list (shared)
            const stateOptions = ['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC'];
            const stateNames = {'AL':'Alabama','AK':'Alaska','AZ':'Arizona','AR':'Arkansas','CA':'California','CO':'Colorado','CT':'Connecticut','DE':'Delaware','FL':'Florida','GA':'Georgia','HI':'Hawaii','ID':'Idaho','IL':'Illinois','IN':'Indiana','IA':'Iowa','KS':'Kansas','KY':'Kentucky','LA':'Louisiana','ME':'Maine','MD':'Maryland','MA':'Massachusetts','MI':'Michigan','MN':'Minnesota','MS':'Mississippi','MO':'Missouri','MT':'Montana','NE':'Nebraska','NV':'Nevada','NH':'New Hampshire','NJ':'New Jersey','NM':'New Mexico','NY':'New York','NC':'North Carolina','ND':'North Dakota','OH':'Ohio','OK':'Oklahoma','OR':'Oregon','PA':'Pennsylvania','RI':'Rhode Island','SC':'South Carolina','SD':'South Dakota','TN':'Tennessee','TX':'Texas','UT':'Utah','VT':'Vermont','VA':'Virginia','WA':'Washington','WV':'West Virginia','WI':'Wisconsin','WY':'Wyoming','DC':'Washington DC'};
            const stateOptionsHtml = stateOptions.map(abbr => `<option value="${abbr}" ${user.location?.state === abbr ? 'selected' : ''}>${stateNames[abbr]} (${abbr})</option>`).join('');

            return `
            <div class="modal-overlay" id="profileModal">
                <div class="modal profile-modal">

                    <!-- ── Gradient Header ── -->
                    <div class="profile-modal-header">
                        <div class="profile-header-bg"></div>
                        <div class="profile-header-pattern"></div>
                        <div class="profile-header-content">
                            <span class="profile-header-title">Player Profile</span>
                            <button type="button" class="profile-close-btn" id="closeProfileModal">✕</button>
                        </div>
                    </div>

                    <div class="modal-body">

                        <!-- ── Hero row — avatar overlaps header ── -->
                        <div class="profile-hero">
                            <div class="profile-hero-avatar">
                                ${user.profilePictureURL
                                    ? `<img src="${user.profilePictureURL}" alt="${user.displayName}">`
                                    : `<div class="profile-hero-placeholder">${(user.displayName || 'U')[0].toUpperCase()}</div>`}
                            </div>
                            <div class="profile-hero-info">
                                <div class="profile-hero-name">${user.displayName || 'Unknown'}</div>
                                <div class="profile-hero-sub">Level ${currentLevel} · Member since ${memberSince}</div>
                            </div>
                            ${isOwnProfile ? `<div class="profile-hero-photo-btn"><button type="button" id="changeProfilePicBtn">📷 Photo</button></div>` : ''}
                        </div>

                        <!-- ── XP Bar (own profile) ── -->
                        ${isOwnProfile ? `
                        <div class="profile-xp-section">
                            <div class="profile-xp-header">
                                <span class="profile-xp-label">Season XP — Level ${currentLevel}</span>
                                <span class="profile-xp-value">${xpIntoLevel} / ${xpPerLevel} XP</span>
                            </div>
                            <div class="profile-xp-track">
                                <div class="profile-xp-fill" style="width:${xpPct}%"></div>
                            </div>
                        </div>` : ''}

                        <!-- ── Tabs ── -->
                        <div class="profile-tabs">
                            <button class="profile-tab active" data-profile-tab="info">Info</button>
                            ${isOwnProfile ? `<button class="profile-tab" data-profile-tab="goals">Goals</button>` : ''}
                            ${isOwnProfile ? `<button class="profile-tab" data-profile-tab="location">Location</button>` : ''}
                            ${isOwnProfile ? `<button class="profile-tab" data-profile-tab="privacy">Privacy</button>` : ''}
                            <button class="profile-tab" data-profile-tab="stats">Stats</button>
                            ${isOwnProfile ? `<button class="profile-tab" data-profile-tab="friends">Friends</button>` : ''}
                        </div>

                        <!-- ══════════════════════════════════════
                             TAB PANELS
                        ══════════════════════════════════════ -->

                        <!-- INFO panel -->
                        <div class="profile-panel" data-panel="info">
                            <div class="profile-field">
                                <label>Display Name</label>
                                ${isOwnProfile
                                    ? `<input type="text" id="profileDisplayName" value="${user.displayName || ''}" class="profile-input">`
                                    : `<div class="profile-value">${user.displayName || 'Unknown'}</div>`}
                            </div>
                            <div class="profile-field">
                                <label>Gender</label>
                                ${isOwnProfile
                                    ? `<select id="profileGender" class="profile-input">
                                        <option value="male" ${user.gender === 'male' ? 'selected' : ''}>Male</option>
                                        <option value="female" ${user.gender === 'female' ? 'selected' : ''}>Female</option>
                                       </select>`
                                    : `<div class="profile-value">${user.gender === 'male' ? '♂️ Male' : '♀️ Female'}</div>`}
                            </div>
                            <div class="profile-field">
                                <label>Birthday</label>
                                ${isOwnProfile
                                    ? `<input type="date" id="profileBirthday" value="${user.birthday || ''}" class="profile-input">`
                                    : `<div class="profile-value">${birthday}</div>`}
                            </div>
                            <p class="profile-panel-section-title">Favorite discs</p>
                            <div class="profile-field">
                                <label>Putter</label>
                                ${isOwnProfile
                                    ? `<input type="text" id="profilePutter" value="${user.favoritePutter || ''}" placeholder="e.g., Aviar, Luna, Berg" class="profile-input">`
                                    : `<div class="profile-value">${user.favoritePutter || 'Not set'}</div>`}
                            </div>
                            <div class="profile-field">
                                <label>Midrange</label>
                                ${isOwnProfile
                                    ? `<input type="text" id="profileMidrange" value="${user.favoriteMidrange || ''}" placeholder="e.g., Buzzz, Roc, Mako3" class="profile-input">`
                                    : `<div class="profile-value">${user.favoriteMidrange || 'Not set'}</div>`}
                            </div>
                            <div class="profile-field">
                                <label>Driver</label>
                                ${isOwnProfile
                                    ? `<input type="text" id="profileDriver" value="${user.favoriteDriver || ''}" placeholder="e.g., Destroyer, Teebird, Wraith" class="profile-input">`
                                    : `<div class="profile-value">${user.favoriteDriver || 'Not set'}</div>`}
                            </div>
                        </div>

                        <!-- GOALS panel (own only) -->
                        ${isOwnProfile ? `
                        <div class="profile-panel" data-panel="goals" style="display:none">
                            <p class="profile-panel-section-title">Weekly practice targets</p>
                            <div class="goal-item">
                                <label>Putts Goal</label>
                                <input type="number" id="goalPutts" value="${user.goals?.putts || 0}" min="0" max="10000" class="profile-input">
                                <div class="goal-progress-bar"><div class="goal-progress-fill" style="width:${user.goals?.putts ? Math.min((user.weeklyPutts||0)/user.goals.putts*100,100) : 0}%"></div></div>
                                <div class="goal-progress-text">${user.weeklyPutts||0} / ${user.goals?.putts||0} this week</div>
                            </div>
                            <div class="goal-item">
                                <label>Sessions Goal</label>
                                <input type="number" id="goalSessions" value="${user.goals?.sessions || 0}" min="0" max="100" class="profile-input">
                                <div class="goal-progress-bar"><div class="goal-progress-fill" style="width:${user.goals?.sessions ? Math.min((user.weeklySessions||0)/user.goals.sessions*100,100) : 0}%"></div></div>
                                <div class="goal-progress-text">${user.weeklySessions||0} / ${user.goals?.sessions||0} this week</div>
                            </div>
                            <div class="goal-item">
                                <label>Routines Goal</label>
                                <input type="number" id="goalRoutines" value="${user.goals?.routines || 0}" min="0" max="50" class="profile-input">
                                <div class="goal-progress-bar"><div class="goal-progress-fill" style="width:${user.goals?.routines ? Math.min((user.weeklyRoutines||0)/user.goals.routines*100,100) : 0}%"></div></div>
                                <div class="goal-progress-text">${user.weeklyRoutines||0} / ${user.goals?.routines||0} this week</div>
                            </div>
                            <div class="goal-item">
                                <label>Games Goal</label>
                                <input type="number" id="goalGames" value="${user.goals?.games || 0}" min="0" max="50" class="profile-input">
                                <div class="goal-progress-bar"><div class="goal-progress-fill" style="width:${user.goals?.games ? Math.min((user.weeklyGames||0)/user.goals.games*100,100) : 0}%"></div></div>
                                <div class="goal-progress-text">${user.weeklyGames||0} / ${user.goals?.games||0} this week</div>
                            </div>
                        </div>` : ''}

                        <!-- LOCATION panel (own only) -->
                        ${isOwnProfile ? `
                        <div class="profile-panel" data-panel="location" style="display:none">
                            <div class="profile-field">
                                <label>ZIP Code</label>
                                <input type="text" id="profileZipCode" value="${user.location?.zipCode || ''}" placeholder="e.g., 85719" class="profile-input" maxlength="10">
                                <p class="profile-hint">Used to fetch weather data for your sessions</p>
                            </div>
                            <div class="profile-field">
                                <label>City</label>
                                <input type="text" id="profileCity" value="${user.location?.city || ''}" placeholder="e.g., Tucson" class="profile-input">
                            </div>
                            <div class="profile-field">
                                <label>State</label>
                                <select id="profileState" class="profile-input">
                                    <option value="">Select State</option>
                                    ${stateOptionsHtml}
                                </select>
                            </div>
                            <div class="profile-field">
                                <label class="checkbox-label">
                                    <input type="checkbox" id="profileWeatherEnabled" ${user.weatherEnabled ? 'checked' : ''} class="profile-checkbox">
                                    <span>Track weather data with sessions</span>
                                </label>
                                <p class="profile-hint">Records temperature, conditions, and wind for each practice session</p>
                            </div>
                            <div class="profile-field">
                                <label>Timezone</label>
                                <select id="profileTimezone" class="profile-input">
                                    <option value="">Auto-detect</option>
                                    <option value="America/New_York" ${user.timezone === 'America/New_York' ? 'selected' : ''}>Eastern (ET)</option>
                                    <option value="America/Chicago" ${user.timezone === 'America/Chicago' ? 'selected' : ''}>Central (CT)</option>
                                    <option value="America/Denver" ${user.timezone === 'America/Denver' ? 'selected' : ''}>Mountain (MT)</option>
                                    <option value="America/Phoenix" ${user.timezone === 'America/Phoenix' ? 'selected' : ''}>Arizona (no DST)</option>
                                    <option value="America/Los_Angeles" ${user.timezone === 'America/Los_Angeles' ? 'selected' : ''}>Pacific (PT)</option>
                                    <option value="America/Anchorage" ${user.timezone === 'America/Anchorage' ? 'selected' : ''}>Alaska (AKT)</option>
                                    <option value="Pacific/Honolulu" ${user.timezone === 'Pacific/Honolulu' ? 'selected' : ''}>Hawaii (HT)</option>
                                </select>
                                <p class="profile-hint">Used for challenge tracking and streak calculations</p>
                            </div>
                            ${pushManager.isSupported() ? `
                            <div class="profile-field" id="pushReminders">
                                <label>Reminders</label>
                                <button type="button" class="btn btn-secondary" id="profilePushToggle">${pushManager.isEnabled() ? 'Turn off reminders' : 'Turn on reminders'}</button>
                                <div id="pushPrefs" style="${pushManager.isEnabled() ? '' : 'display:none'}">
                                    <label class="checkbox-label">
                                        <input type="checkbox" id="pushPrefStreak" checked class="profile-checkbox">
                                        <span>Streak reminder (7 pm, only if you haven't practiced today)</span>
                                    </label>
                                    <label class="checkbox-label">
                                        <input type="checkbox" id="pushPrefDaily" checked class="profile-checkbox">
                                        <span>Daily challenge reminder (9 am)</span>
                                    </label>
                                </div>
                                <p class="profile-hint" id="pushHint">${pushManager.permission() === 'denied' ? 'Notifications are blocked for this site in your browser settings.' : 'Reminders are sent to this device only.'}</p>
                            </div>` : ''}
                        </div>` : ''}

                        <!-- PRIVACY panel (own only) -->
                        ${isOwnProfile ? `
                        <div class="profile-panel" data-panel="privacy" style="display:none">
                            <div class="profile-field">
                                <label class="checkbox-label">
                                    <input type="checkbox" id="profileHideFromLeaderboard" ${user.hideFromLeaderboard ? 'checked' : ''} class="profile-checkbox">
                                    <span>Hide me from leaderboard</span>
                                </label>
                                <p class="profile-hint">You won't appear on the public leaderboard</p>
                            </div>
                            <div class="profile-field">
                                <label class="checkbox-label">
                                    <input type="checkbox" id="profileOptOutSharedLogging" ${user.optOutSharedLogging ? 'checked' : ''} class="profile-checkbox">
                                    <span>Opt out of shared logging</span>
                                </label>
                                <p class="profile-hint">Others cannot log sessions on your behalf</p>
                            </div>
                            ${linkedHtml}
                            ${backgroundManager.renderPicker(user)}
                        </div>` : ''}

                        <!-- STATS panel -->
                        <div class="profile-panel" data-panel="stats" style="display:none">
                            <div class="profile-stats-grid-new">
                                <div class="profile-stat-card">
                                    <div class="profile-stat-card-value">${user.totalPoints || 0}</div>
                                    <div class="profile-stat-card-label">Points</div>
                                </div>
                                <div class="profile-stat-card">
                                    <div class="profile-stat-card-value">${user.totalSessions || 0}</div>
                                    <div class="profile-stat-card-label">Sessions</div>
                                </div>
                                <div class="profile-stat-card">
                                    <div class="profile-stat-card-value">${user.totalRoutines || 0}</div>
                                    <div class="profile-stat-card-label">Routines</div>
                                </div>
                                <div class="profile-stat-card">
                                    <div class="profile-stat-card-value">${user.totalGames || 0}</div>
                                    <div class="profile-stat-card-label">Games</div>
                                </div>
                                <div class="profile-stat-card">
                                    <div class="profile-stat-card-value">${user.totalMakes || 0}</div>
                                    <div class="profile-stat-card-label">Total Makes</div>
                                </div>
                                <div class="profile-stat-card">
                                    <div class="profile-stat-card-value">${user.totalPutts > 0 ? ((user.totalMakes / user.totalPutts) * 100).toFixed(1) : '0.0'}%</div>
                                    <div class="profile-stat-card-label">Accuracy</div>
                                </div>
                                ${(() => {
                                    if (user.putterRating == null) return '';
                                    const t = putterRatingManager.getTier(user.putterRating);
                                    return `<div class="profile-stat-card profile-stat-card-rating" style="border-color:${t.color}40;">
                                        <div class="profile-stat-card-value" style="color:${t.color};">${t.icon} ${user.putterRating}</div>
                                        <div class="profile-stat-card-label">Rating · ${t.name}</div>
                                    </div>`;
                                })()}
                            </div>
                            <div class="profile-member-since">Member since ${memberSince}</div>
                        </div>

                        <!-- FRIENDS panel (own only) -->
                        ${isOwnProfile ? `
                        <div class="profile-panel" data-panel="friends" style="display:none">
                            <p class="profile-hint" style="margin-bottom:4px">Add friends to easily log practice together</p>
                            <div class="friend-search">
                                <input type="text" id="friendSearchInput" placeholder="Search by name or email..." class="profile-input">
                                <button type="button" class="btn btn-primary btn-small" id="searchFriendBtn">🔍 Search</button>
                            </div>
                            <div id="friendSearchResults" class="friend-search-results"></div>
                            <div class="friends-list">${this.renderFriendsList(user)}</div>
                        </div>` : ''}

                    </div><!-- /modal-body -->

                    <!-- ── Footer ── -->
                    ${isOwnProfile ? `
                    <div class="profile-modal-footer">
                        <div class="profile-footer-left">
                            <button type="button" class="btn-sign-out" id="profileSignOutBtn">Sign out</button>
                            <button type="button" class="profile-version-btn${hasUnseenReleaseNotes(window.APP_VERSION) ? ' has-news' : ''}" id="profileVersionBtn"
                                    aria-label="Version ${window.APP_VERSION || ''}. See what's new" title="See what's new">v${window.APP_VERSION || ''}</button>
                        </div>
                        <div class="profile-footer-right">
                            <button type="button" class="btn-modal-export" id="exportDataBtn">📊 Export</button>
                            <button type="button" class="btn-modal-ghost" id="cancelProfileBtn">Cancel</button>
                            <button type="button" class="btn-modal-primary" id="saveProfileBtn">Save</button>
                        </div>
                    </div>` : ''}

                </div><!-- /profile-modal -->
            </div><!-- /modal-overlay -->
            `;
        } catch (error) {
            console.error('Error rendering profile modal:', error);
            return `
                <div class="modal-overlay" id="profileModal">
                    <div class="modal profile-modal">
                        <div class="modal-header">
                            <h3>⚠️ Error</h3>
                            <button type="button" class="close-modal-btn" id="closeProfileModal">✕</button>
                        </div>
                        <div class="modal-body" style="padding:1.5rem">
                            <p>There was an error loading the profile. Please try again.</p>
                            <button type="button" class="btn btn-primary" id="cancelProfileBtn" style="margin-top:1rem">Close</button>
                        </div>
                    </div>
                </div>
            `;
        }
    },


    /**
     * Open profile modal
     */
    async openProfileModal(userId) {
        console.log('🔓 openProfileModal called', { userId, isOpeningProfile: this.state.isOpeningProfile, showProfileModal: this.state.showProfileModal });
        
        // Prevent multiple profile opens
        if (this.state.isOpeningProfile) {
            console.warn('⚠️ Profile already opening, skipping...');
            return;
        }
        
        if (this.state.showProfileModal) {
            console.warn('⚠️ Profile modal already shown, skipping...');
            return;
        }
        
        this.state.isOpeningProfile = true;
        
        try {
            console.log('🔓 Fetching user data...');
            // Fetch user data
            const user = await storageManager.getUser(userId);
            if (!user) {
                console.error('❌ User not found:', userId);
                this.showCustomAlert('User not found', 'error');
                this.state.isOpeningProfile = false;
                return;
            }
            console.log('🔓 User data fetched:', user.displayName);

            const currentUser = userManager.getCurrentUser();
            const isOwnProfile = currentUser && (user.id === currentUser.id);

            this.state.selectedUserProfile = user;
            this.state.showProfileModal = true;
            console.log('🔓 About to render profile modal...');
            this.render();
            console.log('🔓 Render complete, attaching listeners...');

            // Clear any previous profile modal timeout
            if (this.profileModalTimeout) {
                clearTimeout(this.profileModalTimeout);
            }

            // Attach event listeners after render
            this.profileModalTimeout = setTimeout(() => {
                // Safety check - make sure modal is still open
                if (!this.state.showProfileModal) {
                    console.log('🔓 Profile modal closed before listeners attached');
                    return;
                }
                
                // Clone and replace buttons to prevent duplicate listeners
                const closeBtn = document.getElementById('closeProfileModal');
                if (closeBtn) {
                    const newCloseBtn = closeBtn.cloneNode(true);
                    closeBtn.parentNode.replaceChild(newCloseBtn, closeBtn);
                    newCloseBtn.addEventListener('click', () => this.closeProfileModal());
                }

                const cancelBtn = document.getElementById('cancelProfileBtn');
                if (cancelBtn) {
                    const newCancelBtn = cancelBtn.cloneNode(true);
                    cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);
                    newCancelBtn.addEventListener('click', () => this.closeProfileModal());
                }

                const saveBtn = document.getElementById('saveProfileBtn');
                if (saveBtn) {
                    const newSaveBtn = saveBtn.cloneNode(true);
                    saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
                    newSaveBtn.addEventListener('click', () => this.handleProfileSave());
                }

                // Export data button
                const exportDataBtn = document.getElementById('exportDataBtn');
                if (exportDataBtn) {
                    // Remove any existing listeners by cloning the button
                    const newExportBtn = exportDataBtn.cloneNode(true);
                    exportDataBtn.parentNode.replaceChild(newExportBtn, exportDataBtn);

                    newExportBtn.addEventListener('click', async () => {
                        try {
                            // Disable button to prevent double clicks
                            newExportBtn.disabled = true;
                            newExportBtn.textContent = '⏳ Exporting...';

                            const user = userManager.getCurrentUser();

                            // Gather all user data
                            const exportData = {
                                user: {
                                    id: user.id,
                                    displayName: user.displayName,
                                    email: user.email,
                                    totalPoints: user.totalPoints,
                                    totalSessions: user.totalSessions,
                                    totalRoutines: user.totalRoutines,
                                    totalGames: user.totalGames,
                                    totalMakes: user.totalMakes,
                                    totalPutts: user.totalPutts,
                                    achievements: user.achievements || [],
                                    createdAt: user.createdAt,
                                    weatherConditions: user.weatherConditions,
                                    weatherSessions: user.weatherSessions
                                },
                                sessions: userManager.sessions || [],
                                routines: this.state.recentRoutines || [],
                                games: this.state.recentGames || [],
                                exportedAt: new Date().toISOString()
                            };

                            // Create and download JSON file
                            const blob = new Blob([JSON.stringify(exportData, null, 2)], {
                                type: 'application/json'
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `putting-improver-data-${user.displayName}-${Date.now()}.json`;
                            a.style.display = 'none';
                            document.body.appendChild(a);
                            a.click();

                            // Clean up
                            setTimeout(() => {
                                document.body.removeChild(a);
                                URL.revokeObjectURL(url);
                            }, 100);

                            // Track export with analytics
                            analyticsManager.trackDataExport();

                            // Show success toast
                            this.showToast({
                                type: 'success',
                                title: 'Data Exported!',
                                message: 'Your practice data has been downloaded',
                                duration: 3000
                            });

                            // Track data downloads for achievements (data_enthusiast)
                            const newDownloadCount = (user.dataDownloads || 0) + 1;
                            user.dataDownloads = newDownloadCount;
                            
                            // Also track in communityStats for backwards compatibility
                            if (!user.communityStats) user.communityStats = {};
                            user.communityStats.dataExports = (user.communityStats.dataExports || 0) + 1;
                            
                            await storageManager.saveUser(user);
                            userManager.currentUser = user;
                            
                            console.log(`📊 Data downloaded ${newDownloadCount} times`);

                            // Check achievements (but don't render)
                            await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);

                            // Re-enable button with success indicator
                            newExportBtn.disabled = false;
                            newExportBtn.textContent = '✅ Exported!';
                            newExportBtn.style.backgroundColor = '#10b981';
                            newExportBtn.style.borderColor = '#10b981';

                            // Reset button after 2 seconds
                            setTimeout(() => {
                                newExportBtn.textContent = '📊 Export My Data';
                                newExportBtn.style.backgroundColor = '';
                                newExportBtn.style.borderColor = '';
                            }, 2000);

                            console.log('✅ Data exported successfully:', {
                                totalExports: user.communityStats.dataExports,
                                filename: `putting-improver-data-${user.displayName}-${Date.now()}.json`
                            });
                        } catch (error) {
                            console.error('Error exporting data:', error);
                            newExportBtn.disabled = false;
                            newExportBtn.textContent = '❌ Export Failed';
                            newExportBtn.style.backgroundColor = '#ef4444';
                            newExportBtn.style.borderColor = '#ef4444';

                            setTimeout(() => {
                                newExportBtn.textContent = '📊 Export My Data';
                                newExportBtn.style.backgroundColor = '';
                                newExportBtn.style.borderColor = '';
                            }, 2000);
                        }
                    });
                }

                // Link Google button
                const linkGoogleBtn = document.getElementById('linkGoogleBtn');
                if (linkGoogleBtn) {
                    linkGoogleBtn.addEventListener('click', async () => {
                        try {
                            linkGoogleBtn.disabled = true;
                            linkGoogleBtn.textContent = '⏳ Linking...';
                            await authManager.linkWithGoogle();
                            this.showToast({ type: 'success', title: '✅ Google Linked!', message: 'You can now sign in with Google.', duration: 3000 });
                            // Re-render profile to show updated state
                            await this.openProfileModal(this.state.selectedUserProfile?.id);
                        } catch (error) {
                            console.error('Link Google error:', error);
                            this.showToast({ type: 'error', title: 'Link Failed', message: error.message, duration: 4000 });
                            linkGoogleBtn.disabled = false;
                            linkGoogleBtn.textContent = 'Link Google';
                        }
                    });
                }

                // Link Apple button
                const linkAppleBtn = document.getElementById('linkAppleBtn');
                if (linkAppleBtn) {
                    linkAppleBtn.addEventListener('click', async () => {
                        try {
                            linkAppleBtn.disabled = true;
                            linkAppleBtn.textContent = '⏳ Linking...';
                            await authManager.linkWithApple();
                            this.showToast({ type: 'success', title: '✅ Apple Linked!', message: 'You can now sign in with Apple.', duration: 3000 });
                            await this.openProfileModal(this.state.selectedUserProfile?.id);
                        } catch (error) {
                            console.error('Link Apple error:', error);
                            this.showToast({ type: 'error', title: 'Link Failed', message: error.message, duration: 4000 });
                            linkAppleBtn.disabled = false;
                            linkAppleBtn.textContent = 'Link Apple';
                        }
                    });
                }

                // Unlink Google button
                const unlinkGoogleBtn = document.getElementById('unlinkGoogleBtn');
                if (unlinkGoogleBtn) {
                    unlinkGoogleBtn.addEventListener('click', async () => {
                        if (!(await this.confirmAction('Unlink your Google account? You will still be able to sign in with email/password.', { title: 'Unlink Google', confirmText: 'Unlink', type: 'warning' }))) return;
                        try {
                            unlinkGoogleBtn.disabled = true;
                            unlinkGoogleBtn.textContent = '⏳...';
                            await authManager.unlinkProvider('google.com');
                            this.showToast({ type: 'success', title: 'Google Unlinked', message: 'Google sign-in removed from your account.', duration: 3000 });
                            await this.openProfileModal(this.state.selectedUserProfile?.id);
                        } catch (error) {
                            console.error('Unlink Google error:', error);
                            this.showToast({ type: 'error', title: 'Unlink Failed', message: error.message, duration: 4000 });
                            unlinkGoogleBtn.disabled = false;
                            unlinkGoogleBtn.textContent = 'Unlink';
                        }
                    });
                }

                // Unlink Apple button
                const unlinkAppleBtn = document.getElementById('unlinkAppleBtn');
                if (unlinkAppleBtn) {
                    unlinkAppleBtn.addEventListener('click', async () => {
                        if (!(await this.confirmAction('Unlink your Apple account? You will still be able to sign in with email/password.', { title: 'Unlink Apple', confirmText: 'Unlink', type: 'warning' }))) return;
                        try {
                            unlinkAppleBtn.disabled = true;
                            unlinkAppleBtn.textContent = '⏳...';
                            await authManager.unlinkProvider('apple.com');
                            this.showToast({ type: 'success', title: 'Apple Unlinked', message: 'Apple sign-in removed from your account.', duration: 3000 });
                            await this.openProfileModal(this.state.selectedUserProfile?.id);
                        } catch (error) {
                            console.error('Unlink Apple error:', error);
                            this.showToast({ type: 'error', title: 'Unlink Failed', message: error.message, duration: 4000 });
                            unlinkAppleBtn.disabled = false;
                            unlinkAppleBtn.textContent = 'Unlink';
                        }
                    });
                }

                const changePhotoBtn = document.getElementById('changeProfilePicBtn');
                if (changePhotoBtn) {
                    changePhotoBtn.addEventListener('click', () => this.handleProfilePictureChange());
                }

                // Recalculate stats button
                const recalculateStatsBtn = document.getElementById('recalculateStatsBtn');
                if (recalculateStatsBtn) {
                    recalculateStatsBtn.addEventListener('click', () => this.handleRecalculateStats());
                }

                // Recalculate challenges button
                const recalculateChallengesBtn = document.getElementById('recalculateChallengesBtn');
                if (recalculateChallengesBtn) {
                    recalculateChallengesBtn.addEventListener('click', () => this.handleRecalculateChallenges());
                }

                // Recalculate daily challenge button
                const recalculateDailyChallengeBtn = document.getElementById('recalculateDailyChallengeBtn');
                if (recalculateDailyChallengeBtn) {
                    recalculateDailyChallengeBtn.addEventListener('click', () => this.handleRecalculateDailyChallenge());
                }

                // Recalculate Season XP button
                const recalculateSeasonXpBtn = document.getElementById('recalculateSeasonXpBtn');
                if (recalculateSeasonXpBtn) {
                    recalculateSeasonXpBtn.addEventListener('click', () => this.handleRecalculateSeasonXp());
                }

                // Friend search button
                const searchFriendBtn = document.getElementById('searchFriendBtn');
                if (searchFriendBtn) {
                    searchFriendBtn.addEventListener('click', () => this.handleFriendSearch());
                } else {
                }

                // Friend search on Enter key
                const friendSearchInput = document.getElementById('friendSearchInput');
                if (friendSearchInput) {
                    friendSearchInput.addEventListener('keypress', (e) => {
                        if (e.key === 'Enter') {
                            this.handleFriendSearch();
                        }
                    });
                } else {
                }

                // Remove friend buttons
                const removeFriendBtns = document.querySelectorAll('.remove-friend-btn[data-friend-id]');
                removeFriendBtns.forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const friendId = e.currentTarget.dataset.friendId;
                        this.handleRemoveFriend(friendId);
                    });
                });

                // Close on overlay click
                const overlay = document.getElementById('profileModal');
                if (overlay) {
                    overlay.addEventListener('click', (e) => {
                        if (e.target === overlay) {
                            this.closeProfileModal();
                        }
                    });
                }

                // ── Profile tab switching ──────────────────────────────────
                const profileTabs = document.querySelectorAll('.profile-tab');
                profileTabs.forEach(tab => {
                    tab.addEventListener('click', () => {
                        const targetPanel = tab.dataset.profileTab;
                        profileTabs.forEach(t => t.classList.remove('active'));
                        tab.classList.add('active');
                        document.querySelectorAll('.profile-panel').forEach(p => {
                            p.style.display = p.dataset.panel === targetPanel ? '' : 'none';
                        });
                    });
                });

                // ── Sign out button (profile footer) ──────────────────────
                const profileSignOutBtn = document.getElementById('profileSignOutBtn');
                if (profileSignOutBtn) {
                    profileSignOutBtn.addEventListener('click', () => {
                        this.closeProfileModal();
                        setTimeout(() => this.handleLogout(), 150);
                    });
                }
            }, 100);
            
            // Clear flag after a delay to allow event listeners to attach
            setTimeout(() => {
                this.state.isOpeningProfile = false;
            }, 200);
        } catch (error) {
            console.error('Error opening profile:', error);
            this.state.isOpeningProfile = false;
            this.showCustomAlert('Failed to load profile', 'error');
        }
    },


    /**
     * Close profile modal
     */
    closeProfileModal() {
        // Clear any pending timeout
        if (this.profileModalTimeout) {
            clearTimeout(this.profileModalTimeout);
            this.profileModalTimeout = null;
        }
        
        this.state.showProfileModal = false;
        this.state.selectedUserProfile = null;
        this.state.isOpeningProfile = false;
        this.render();
    },


    /**
     * Handle profile save
     */
    async handleProfileSave() {
        try {
            const user = this.state.selectedUserProfile;

            // Update user data
            user.displayName = document.getElementById('profileDisplayName').value;
            user.gender = document.getElementById('profileGender').value;
            user.birthday = document.getElementById('profileBirthday').value;
            user.favoritePutter = document.getElementById('profilePutter').value;
            user.favoriteMidrange = document.getElementById('profileMidrange').value;
            user.favoriteDriver = document.getElementById('profileDriver').value;
            user.hideFromLeaderboard = document.getElementById('profileHideFromLeaderboard').checked;
            user.optOutSharedLogging = document.getElementById('profileOptOutSharedLogging')?.checked || false;

            // Update location data
            const zipCode = document.getElementById('profileZipCode')?.value;
            const city = document.getElementById('profileCity')?.value;
            const state = document.getElementById('profileState')?.value;

            if (!user.location) {
                user.location = {};
            }
            user.location.zipCode = zipCode || null;
            user.location.city = city || null;
            user.location.state = state || null;
            user.location.country = 'us'; // Default to US

            // Update weather enabled setting
            user.weatherEnabled = document.getElementById('profileWeatherEnabled')?.checked || false;

            // Persist background preference (already saved live on pick, but sync to user object for Firestore)
            try {
                const bgPrefRaw = localStorage.getItem('bg_pref');
                if (bgPrefRaw) {
                    user.backgroundPreference = JSON.parse(bgPrefRaw);
                }
            } catch(e) {}

            // Update timezone (fall back to browser-detected timezone)
            const selectedTimezone = document.getElementById('profileTimezone')?.value;
            user.timezone = selectedTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Phoenix';

            // Update goals
            user.goals = {
                putts: parseInt(document.getElementById('goalPutts')?.value || 0),
                sessions: parseInt(document.getElementById('goalSessions')?.value || 0),
                routines: parseInt(document.getElementById('goalRoutines')?.value || 0),
                games: parseInt(document.getElementById('goalGames')?.value || 0)
            };

            // Save to database
            await storageManager.saveUser(user);

            // Update current user if it's own profile
            const currentUser = userManager.getCurrentUser();
            if (currentUser && user.id === currentUser.id) {
                Object.assign(currentUser, user);
                
                // Check for profile-related achievements (disc_collector, profile_complete)
                const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
                if (newAchievements && newAchievements.length > 0) {
                    console.log('🏆 Profile achievements unlocked:', newAchievements);
                }
            }

            // Reload leaderboard to reflect changes
            await this.loadLeaderboard();

            this.showCustomAlert('Profile updated successfully!', 'success');
            this.closeProfileModal();
        } catch (error) {
            console.error('Error saving profile:', error);
            this.showCustomAlert('Failed to save profile: ' + error.message, 'error');
        }
    },


    /**
     * Handle profile picture change
     */
    async handleProfilePictureChange() {
        const url = await showInputModal({
            title: 'Profile picture',
            message: 'Paste the web address of an image.',
            label: 'Image URL',
            placeholder: 'https://example.com/photo.jpg',
            inputType: 'url',
            confirmText: 'Use this picture',
            icon: '🖼️',
            validate: (v) => !v ? 'Enter an image address.'
                : /^https:\/\/\S+$/i.test(v) ? '' : 'The address must start with https://'
        });
        if (url) {
            this.state.selectedUserProfile.profilePictureURL = url;
            this.render();
        }
    },
};
