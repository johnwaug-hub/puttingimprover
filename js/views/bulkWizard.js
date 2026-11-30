/**
 * (c) 2024-2027 Lock Jaw Disc Golf / John Waugaman. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL - Unauthorized copying, modification,
 * distribution, or use is strictly prohibited. Protected under DMCA.
 */
/**
 * Multiplayer / bulk logging wizard (group sessions, routines and games) and its timer.
 *
 * These are App methods, split out of app.js unchanged and mixed into App.prototype
 * (see the Object.assign call after the class in app.js), so `this` is the App instance.
 */
import { PUTTING_GAMES, SUGGESTED_ROUTINES } from '../config/constants.js';
import { achievementManager } from '../modules/achievements.js';
import { calculateGamePoints } from '../utils/calculations.js';
import { challengeManager } from '../modules/challenges.js';
import { getLocalDateString } from '../utils/appHelpers.js';
import { insightsManager } from '../modules/insights.js';
import { offlineQueueManager } from '../modules/offlineQueue.js';
import { realTimeManager } from '../modules/realtime.js';
import { removeSpinner, showSpinner } from '../modules/phase2-utils.js';
import { storageManager } from '../modules/storage.js';
import { userManager } from '../modules/user.js';

export const bulkWizardMethods = {

    /**
     * Render Bulk Log Wizard
     */
    renderBulkLogWizard() {
        const step = this.state.bulkLogStep;

        return `
            <div class="bulk-wizard-overlay" id="bulkLogWizard">
                <div class="bulk-wizard-container">
                    ${step === 1 ? this.renderBulkLogSetup() : ''}
                    ${step === 3 ? `
                        <div class="bulk-wizard-score-header">
                            <button type="button" class="bulk-wizard-back-btn" id="bulkLogBack">← Back</button>
                            <button type="button" class="bw-timer-btn ${this.state.bulkTimerRunning ? 'running' : ''}" id="bwTimerToggle">
                                ⏱️ ${Math.floor((this.state.bulkTimerSeconds || 0) / 60)}:${((this.state.bulkTimerSeconds || 0) % 60).toString().padStart(2, '0')}
                            </button>
                            <button type="button" class="bulk-wizard-close-btn" id="closeBulkLogWizard">✕</button>
                        </div>
                        <div class="bulk-wizard-score-body">
                            ${this.renderBulkLogWizardStep()}
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    },


    /**
     * Update only the bulk log wizard UI without full re-render
     * Used for game score updates to avoid flickering and scroll reset
     */
    updateBulkLogWizardUI() {
        const step = this.state.bulkLogStep;

        if (step === 1) {
            // Setup page - re-render entire container
            const container = document.querySelector('#bulkLogWizard .bulk-wizard-container');
            if (container) {
                container.innerHTML = this.renderBulkLogSetup();
                this.scheduleWizardListeners();
            } else {
                this.render();
            }
        } else {
            // Scoring page - update body only
            const wizardBody = document.querySelector('#bulkLogWizard .bulk-wizard-score-body');
            if (wizardBody) {
                const scrollTop = wizardBody.scrollTop;
                wizardBody.innerHTML = this.renderBulkLogWizardStep();
                requestAnimationFrame(() => {
                    wizardBody.scrollTop = scrollTop;
                    this.scheduleWizardListeners();
                });
            } else {
                this.render();
            }
        }
    },


    /**
     * Render wizard progress indicator
     */
    renderBulkLogWizardProgress() {
        const step = this.state.bulkLogStep;
        const steps = [
            { num: 1, label: 'Players' },
            { num: 2, label: 'Activity' },
            { num: 3, label: 'Score' }
        ];

        return `
            <div class="wizard-progress">
                ${steps.map((s, idx) => `
                    <div class="wizard-step ${step === s.num ? 'active' : ''} ${step > s.num ? 'completed' : ''}">
                        <div class="step-number">${step > s.num ? '✓' : s.num}</div>
                        <div class="step-label">${s.label}</div>
                    </div>
                    ${idx < steps.length - 1 ? '<div class="wizard-line"></div>' : ''}
                `).join('')}
            </div>
        `;
    },


    /**
     * Render current wizard step
     */
    renderBulkLogWizardStep() {
        switch (this.state.bulkLogStep) {
            case 1: return this.renderBulkLogSetup();
            case 3: return this.renderBulkLogStep3Score();
            default: return '';
        }
    },


    /**
     * Step 1: Choose Player(s)
     */
    renderBulkLogSetup() {
        const currentUser = userManager.getCurrentUser();
        const currentUserId = currentUser?.id || '';
        const selectedPlayers = this.state.bulkLogPlayers || [];
        const friends = this.state.friends || [];
        const activeActivity = this.state.bulkLogActivity || 'session';
        const customRoutines = this.state.customRoutines || [];
        const communityRoutines = this.state.communityRoutines || [];
        const customGames = this.state.customGames || [];
        const communityGames = this.state.communityGames || [];

        // Build friends + self list
        const currentUserFromLeaderboard = this.state.leaderboard.find(p => p.id === currentUserId);
        let friendsWithSelf = [];
        if (currentUserFromLeaderboard) {
            friendsWithSelf = [currentUserFromLeaderboard, ...friends.filter(f => f.id !== currentUserId)];
        } else if (currentUser) {
            friendsWithSelf = [{
                id: currentUserId,
                displayName: currentUser.displayName || 'Me',
                photoURL: currentUser.photoURL || currentUser.profilePictureURL,
                totalPoints: currentUser.totalPoints || 0
            }, ...friends.filter(f => f.id !== currentUserId)];
        }

        // Determine if can proceed
        let canProceed = selectedPlayers.length > 0;
        if (activeActivity === 'game' || activeActivity === 'custom-game') {
            canProceed = canProceed && !!(this.state.bulkLogSessionDetails.game || this.state.bulkSelectedGame);
        } else if (activeActivity === 'routine' || activeActivity === 'custom-routine') {
            canProceed = canProceed && !!(this.state.bulkLogSessionDetails.routine || this.state.bulkSelectedRoutine);
        }

        const gameIcons = {'around_the_world':'🌍','horse':'🐴','ladder_challenge':'🪜','par_game':'⛳','perfect_10':'🎯','points_poker':'🃏','putt_100_by_10':'💯','putt_100_by_5':'💯','putt_100_by_2':'💯','joes_monday_night':'🌙'};

        return `
            <div class="bw-setup">
                <!-- Header -->
                <div class="bw-setup-header">
                    <div class="bw-setup-header-left">
                        <span class="bw-header-icon">📋</span>
                        <span class="bw-header-title">Multiplayer Log</span>
                    </div>
                    <button type="button" class="bw-close-btn" id="closeBulkLogWizard">✕</button>
                </div>

                <div class="bw-setup-scroll">
                    <!-- Player Chips -->
                    <div class="bw-section">
                        <div class="bw-section-label">WHO'S PLAYING</div>
                        <div class="bw-chip-row">
                            ${friendsWithSelf.map(p => {
                                const isSelf = p.id === currentUserId;
                                const selected = selectedPlayers.includes(p.id);
                                return `
                                    <button type="button" class="bw-chip ${selected ? 'bw-chip-selected' : ''}"
                                            data-bw-player-id="${p.id}" ${isSelf ? 'data-bw-self="true"' : ''}>
                                        <img src="${p.photoURL || 'default-avatar.png'}" class="bw-chip-avatar" alt="">
                                        <span class="bw-chip-name">${isSelf ? 'You' : p.displayName}</span>
                                        ${selected ? '<span class="bw-chip-check">✓</span>' : ''}
                                    </button>
                                `;
                            }).join('')}
                        </div>
                        <div class="bw-player-count">${selectedPlayers.length} player${selectedPlayers.length !== 1 ? 's' : ''} selected</div>
                        ${friends.length === 0 ? '<div class="bw-hint">💡 Add friends from Community tab to log together</div>' : ''}
                    </div>

                    <!-- Activity Cards -->
                    <div class="bw-section">
                        <div class="bw-section-label">ACTIVITY</div>
                        <div class="bw-activity-row">
                            <button type="button" class="bw-activity-card ${activeActivity === 'session' ? 'bw-activity-active' : ''}" data-bw-activity="session">
                                <span class="bw-activity-icon">🎯</span>
                                <span class="bw-activity-label">Practice</span>
                                <span class="bw-activity-desc">Log makes & attempts</span>
                            </button>
                            <button type="button" class="bw-activity-card ${activeActivity?.includes('game') ? 'bw-activity-active' : ''}" data-bw-activity="game">
                                <span class="bw-activity-icon">🎮</span>
                                <span class="bw-activity-label">Game</span>
                                <span class="bw-activity-desc">Play a putting game</span>
                            </button>
                            <button type="button" class="bw-activity-card ${activeActivity?.includes('routine') ? 'bw-activity-active' : ''}" data-bw-activity="routine">
                                <span class="bw-activity-icon">📋</span>
                                <span class="bw-activity-label">Routine</span>
                                <span class="bw-activity-desc">Run a drill routine</span>
                            </button>
                        </div>
                    </div>

                    <!-- Game Picker (inline) -->
                    ${activeActivity?.includes('game') ? `
                        <div class="bw-section">
                            <div class="bw-section-label">CHOOSE GAME</div>
                            <div class="bw-picker-grid">
                                ${PUTTING_GAMES.map(game => `
                                    <button type="button" class="bw-picker-item ${this.state.bulkLogSessionDetails.game === game.id ? 'bw-picker-active' : ''}"
                                            data-bw-game-id="${game.id}" data-bw-game-source="builtin">
                                        <span class="bw-picker-icon">${gameIcons[game.id] || '🎮'}</span>
                                        <span class="bw-picker-name">${game.name}</span>
                                        <span class="bw-picker-diff">${game.difficulty}</span>
                                    </button>
                                `).join('')}
                                ${customGames.map(game => `
                                    <button type="button" class="bw-picker-item ${this.state.bulkSelectedGame?.id === game.id ? 'bw-picker-active' : ''}"
                                            data-bw-game-id="${game.id}" data-bw-game-source="custom">
                                        <span class="bw-picker-icon">✏️</span>
                                        <span class="bw-picker-name">${game.name}</span>
                                        <span class="bw-picker-diff">${game.difficulty || ''}</span>
                                    </button>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}

                    <!-- Routine Picker (inline) -->
                    ${activeActivity?.includes('routine') ? `
                        <div class="bw-section">
                            <div class="bw-section-label">CHOOSE ROUTINE</div>
                            <div class="bw-routine-list">
                                ${SUGGESTED_ROUTINES.map(routine => `
                                    <button type="button" class="bw-routine-item ${this.state.bulkLogSessionDetails.routine === routine.id ? 'bw-routine-active' : ''}"
                                            data-bw-routine-id="${routine.id}" data-bw-routine-source="builtin">
                                        <div class="bw-routine-top">
                                            <span class="bw-routine-name">${routine.name}</span>
                                            <span class="bw-routine-diff" style="background:${routine.level === 'Beginner' ? '#10b981' : routine.level === 'Intermediate' ? '#f59e0b' : '#ef4444'}">${routine.level}</span>
                                        </div>
                                        <span class="bw-routine-meta">${routine.drills.length} drills · ~${routine.duration} min</span>
                                    </button>
                                `).join('')}
                                ${customRoutines.map(routine => `
                                    <button type="button" class="bw-routine-item ${this.state.bulkSelectedRoutine?.id === routine.id ? 'bw-routine-active' : ''}"
                                            data-bw-routine-id="${routine.id}" data-bw-routine-source="custom">
                                        <div class="bw-routine-top">
                                            <span class="bw-routine-name">${routine.name}</span>
                                            <span class="bw-routine-diff" style="background:${(routine.difficulty || 'Medium') === 'Beginner' ? '#10b981' : (routine.difficulty || 'Medium') === 'Intermediate' ? '#f59e0b' : '#ef4444'}">${routine.difficulty || 'Medium'}</span>
                                        </div>
                                        <span class="bw-routine-meta">${routine.drills?.length || 0} drills · ✏️ My Routine</span>
                                    </button>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}
                </div>

                <!-- Bottom CTA -->
                <div class="bw-bottom-bar">
                    <button type="button" class="bw-cta-btn" id="bulkLogNext" ${!canProceed ? 'disabled' : ''}>
                        Start Scoring →
                    </button>
                </div>
            </div>
        `;
    },


    /**
     * Step 2: Choose Activity Type (LEGACY - no longer rendered, kept for reference)
     */
    renderBulkLogStep2Activity() {
        const activeTab = this.state.bulkActivityTab || 'session';
        const customRoutines = this.state.customRoutines || [];
        const communityRoutines = this.state.communityRoutines || [];
        const customGames = this.state.customGames || [];
        const communityGames = this.state.communityGames || [];

        // Determine if a selection has been made for the active tab
        let hasSelection = false;
        if (activeTab === 'session') {
            hasSelection = true; // Session always ready
        } else if (activeTab === 'routine') {
            hasSelection = !!(this.state.bulkLogSessionDetails.routine || this.state.bulkSelectedRoutine);
        } else if (activeTab === 'game') {
            hasSelection = !!(this.state.bulkLogSessionDetails.game || this.state.bulkSelectedGame);
        }

        return `
            <div class="wizard-step-content">
                <div class="bulk-activity-tabs">
                    <button class="bulk-activity-tab ${activeTab === 'session' ? 'active' : ''}" data-bulk-tab="session">🎯 Session</button>
                    <button class="bulk-activity-tab ${activeTab === 'routine' ? 'active' : ''}" data-bulk-tab="routine">📋 Routine</button>
                    <button class="bulk-activity-tab ${activeTab === 'game' ? 'active' : ''}" data-bulk-tab="game">🎮 Game</button>
                </div>

                ${activeTab === 'session' ? `
                    <div class="bulk-tab-content">
                        <div class="session-quick-info">
                            <p>Log distance, makes, and attempts for each player.</p>
                        </div>
                    </div>
                ` : ''}

                ${activeTab === 'routine' ? `
                    <div class="bulk-tab-content">
                        <div class="routine-selection-list">
                            ${SUGGESTED_ROUTINES.map(routine => `
                                <div class="routine-selection-item ${this.state.bulkLogSessionDetails.routine === routine.id && this.state.bulkLogActivity === 'routine' ? 'selected' : ''}"
                                     data-routine-id="${routine.id}" data-routine-source="builtin">
                                    <div class="routine-header">
                                        <h5>${routine.name}</h5>
                                        <span class="difficulty-badge ${routine.level.toLowerCase()}">${routine.level}</span>
                                    </div>
                                    <p class="routine-desc">${routine.description}</p>
                                    <div class="routine-meta">
                                        ${routine.drills.length} drills • ~${routine.duration} min
                                        <span class="source-badge builtin">📋 Built-in</span>
                                    </div>
                                </div>
                            `).join('')}
                            ${customRoutines.map(routine => `
                                <div class="routine-selection-item ${this.state.bulkSelectedRoutine?.id === routine.id && this.state.bulkLogActivity === 'custom-routine' ? 'selected' : ''}"
                                     data-routine-id="${routine.id}" data-routine-source="custom">
                                    <div class="routine-header">
                                        <h5>${routine.name}</h5>
                                        <span class="difficulty-badge ${(routine.difficulty || 'medium').toLowerCase()}">${routine.difficulty || 'Medium'}</span>
                                    </div>
                                    <p class="routine-desc">${routine.description || ''}</p>
                                    <div class="routine-meta">
                                        ${routine.drills?.length || 0} drills
                                        <span class="source-badge custom">✏️ My Routine</span>
                                    </div>
                                </div>
                            `).join('')}
                            ${communityRoutines.map(routine => `
                                <div class="routine-selection-item ${this.state.bulkSelectedRoutine?.id === routine.id && this.state.bulkLogActivity === 'community-routine' ? 'selected' : ''}"
                                     data-routine-id="${routine.id}" data-routine-source="community">
                                    <div class="routine-header">
                                        <h5>${routine.name}</h5>
                                        <span class="difficulty-badge ${(routine.difficulty || 'medium').toLowerCase()}">${routine.difficulty || 'Medium'}</span>
                                    </div>
                                    <p class="routine-desc">${routine.description || ''}</p>
                                    <div class="routine-meta">
                                        ${routine.drills?.length || 0} drills • By ${routine.createdByName || 'Community'}
                                        <span class="source-badge community">🌍 Community</span>
                                    </div>
                                </div>
                            `).join('')}
                            ${customRoutines.length === 0 && communityRoutines.length === 0 && SUGGESTED_ROUTINES.length === 0 ? '<div class="empty-state"><p>No routines available</p></div>' : ''}
                        </div>
                    </div>
                ` : ''}

                ${activeTab === 'game' ? `
                    <div class="bulk-tab-content">
                        <div class="game-selection-list">
                            ${PUTTING_GAMES.map(game => {
                                const gameIcons = {'around_the_world':'🌍','horse':'🐴','ladder_challenge':'🪜','par_game':'⛳','perfect_10':'🎯','points_poker':'🃏','putt_100_by_10':'💯','putt_100_by_5':'💯','putt_100_by_2':'💯','joes_monday_night':'🌙'};
                                return `
                                <div class="game-selection-item ${this.state.bulkLogSessionDetails.game === game.id && this.state.bulkLogActivity === 'game' ? 'selected' : ''}"
                                     data-game-id="${game.id}" data-game-source="builtin">
                                    <div class="game-header">
                                        <span class="game-icon">${gameIcons[game.id] || '🎮'}</span>
                                        <h5>${game.name}</h5>
                                    </div>
                                    <p class="game-desc">${game.description}</p>
                                    <div class="game-meta">
                                        <span class="game-difficulty">${game.difficulty}</span>
                                        <span class="game-duration">${game.duration}</span>
                                        <span class="source-badge builtin">🎮 Built-in</span>
                                    </div>
                                </div>
                            `;}).join('')}
                            ${customGames.map(game => `
                                <div class="game-selection-item ${this.state.bulkSelectedGame?.id === game.id && this.state.bulkLogActivity === 'custom-game' ? 'selected' : ''}"
                                     data-game-id="${game.id}" data-game-source="custom">
                                    <div class="game-header">
                                        <span class="game-icon">✏️</span>
                                        <h5>${game.name}</h5>
                                    </div>
                                    <p class="game-desc">${game.description || ''}</p>
                                    <div class="game-meta">
                                        <span class="game-difficulty">${game.difficulty || ''}</span>
                                        <span class="source-badge custom">✏️ My Game</span>
                                    </div>
                                </div>
                            `).join('')}
                            ${communityGames.map(game => `
                                <div class="game-selection-item ${this.state.bulkSelectedGame?.id === game.id && this.state.bulkLogActivity === 'community-game' ? 'selected' : ''}"
                                     data-game-id="${game.id}" data-game-source="community">
                                    <div class="game-header">
                                        <span class="game-icon">🌐</span>
                                        <h5>${game.name}</h5>
                                    </div>
                                    <p class="game-desc">${game.description || ''}</p>
                                    <div class="game-meta">
                                        <span class="game-difficulty">${game.difficulty || ''}</span>
                                        <span>By ${game.createdByName || 'Community'}</span>
                                        <span class="source-badge community">🌐 Community</span>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    <button type="button" class="btn btn-primary" id="bulkLogNext"
                            ${!hasSelection ? 'disabled' : ''}>
                        Next: Enter Scores →
                    </button>
                </div>
            </div>
        `;
    },


    /**
     * Step 3: Score Entry (was steps 3+4 in old flow)
     */
    renderBulkLogStep3Score() {
        const activity = this.state.bulkLogActivity;
        if (activity === 'session') {
            return this.renderBulkLogStep3Session();
        } else if (activity === 'routine' || activity === 'custom-routine' || activity === 'community-routine') {
            return this.renderBulkLogStep4RoutineScore();
        } else if (activity === 'game' || activity === 'custom-game' || activity === 'community-game') {
            return this.renderBulkLogStep4GameScore();
        }
        return '<div class="wizard-step-content"><p>Please go back and select an activity.</p></div>';
    },


    renderBulkLogStep3Session() {
        const currentUserId = userManager.getCurrentUser()?.id || '';
        const players = this.state.bulkLogPlayers.map(id =>
            this.state.leaderboard.find(p => p.id === id)
        ).filter(p => p);

        const dist = parseInt(this.state.bulkLogSessionDetails.distance) || 20;
        const activePlayerId = this.state.bulkActivePlayer || this.state.bulkLogPlayers[0];
        const hasScores = players.some(p => {
            const s = this.state.bulkPlayerScores?.[p.id];
            return s && s.attempts > 0;
        });

        // Initialize scores if needed
        if (!this.state.bulkPlayerScores) {
            this.state.bulkPlayerScores = {};
            players.forEach(p => { this.state.bulkPlayerScores[p.id] = { makes: 0, attempts: 0 }; });
        }

        return `
            <!-- Distance Slider -->
            <div class="bw-slider-strip" id="bwSliderStrip">
                ${this.renderDistanceSlider(dist, 'bulkSlider')}
                <input type="hidden" id="bulkSessionDistance" value="${dist}">
            </div>

            <!-- Scoreboard -->
            <div class="bw-scoreboard">
                <div class="bw-score-header-row">
                    <div class="bw-score-player-col"></div>
                    <div class="bw-score-col-hdr">Makes</div>
                    <div class="bw-score-col-hdr">Misses</div>
                    <div class="bw-score-col-hdr">%</div>
                </div>
                ${players.map(player => {
                    const s = this.state.bulkPlayerScores?.[player.id] || { makes: 0, attempts: 0 };
                    const misses = Math.max(0, s.attempts - s.makes);
                    const pct = s.attempts > 0 ? Math.round((s.makes / s.attempts) * 100) : 0;
                    const pctColor = s.attempts > 0 ? (pct >= 70 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#ef4444') : '#4b5563';
                    const isActive = activePlayerId === player.id;
                    const isSelf = player.id === currentUserId;
                    return `
                        <div class="bw-score-row ${isActive ? 'bw-score-row-active' : ''}" data-bw-score-player="${player.id}">
                            <div class="bw-score-player-col">
                                <img src="${player.photoURL || 'default-avatar.png'}" class="bw-score-avatar" alt="">
                                <div>
                                    <div class="bw-score-name">${isSelf ? 'You' : player.displayName}</div>
                                    ${isActive ? '<div class="bw-score-active-tag">ACTIVE</div>' : ''}
                                </div>
                            </div>
                            <div class="bw-score-cell">
                                <button type="button" class="bw-minus-btn" data-bw-adj-player="${player.id}" data-bw-adj-field="makes" data-bw-adj-delta="-1">−</button>
                                <span class="bw-score-value">${s.makes}</span>
                                <button type="button" class="bw-plus-btn" data-bw-adj-player="${player.id}" data-bw-adj-field="makes" data-bw-adj-delta="1">+</button>
                            </div>
                            <div class="bw-score-cell">
                                <button type="button" class="bw-minus-btn" data-bw-adj-player="${player.id}" data-bw-adj-field="attempts" data-bw-adj-delta="-1">−</button>
                                <span class="bw-score-value">${misses}</span>
                                <button type="button" class="bw-plus-btn" data-bw-adj-player="${player.id}" data-bw-adj-field="attempts" data-bw-adj-delta="1">+</button>
                            </div>
                            <div class="bw-score-pct" style="color:${pctColor}">${s.attempts > 0 ? pct + '%' : '—'}</div>
                        </div>
                    `;
                }).join('')}
            </div>

            <!-- Quick Score -->
            <div class="bw-quick-score">
                <div class="bw-quick-label">Quick: ${(() => {
                    const ap = players.find(p => p.id === activePlayerId);
                    return ap?.id === currentUserId ? 'You' : (ap?.displayName || 'Player');
                })()}</div>
                <div class="bw-quick-btns">
                    <button type="button" class="bw-quick-make" id="bwQuickMake">✅ MAKE</button>
                    <button type="button" class="bw-quick-miss" id="bwQuickMiss">❌ MISS</button>
                </div>
            </div>

            <!-- Submit -->
            <div class="bw-bottom-bar">
                <button type="button" class="bw-cta-btn" id="bulkLogSubmit" ${!hasScores || this.state.isSavingGame ? 'disabled' : ''}>
                    ${this.state.isSavingGame ? '⏳ Saving...' : `✅ Save Session${players.length > 1 ? 's' : ''}`}
                </button>
            </div>
        `;
    },



    renderBulkLogStep4RoutineScore() {
        const currentUserId = userManager.getCurrentUser()?.id || '';
        const players = this.state.bulkLogPlayers.map(id =>
            this.state.leaderboard.find(p => p.id === id)
        ).filter(p => p);

        // Get routine from built-in or custom
        let routine;
        if (this.state.bulkLogActivity === 'routine') {
            routine = SUGGESTED_ROUTINES.find(r => r.id === this.state.bulkLogSessionDetails.routine);
        } else {
            routine = this.state.bulkSelectedRoutine;
        }

        if (!routine) {
            return `<div class="bw-section" style="padding:20px;"><p>Error: Routine not found</p></div>`;
        }

        const drills = routine.drills || [];
        const drillIdx = this.state.bulkRoutineDrillIdx || 0;
        const currentDrill = drills[drillIdx];
        const totalDrills = drills.length;

        // Initialize scores if needed
        if (!this.state.bulkRoutineScores) {
            this.state.bulkRoutineScores = {};
            players.forEach(p => {
                this.state.bulkRoutineScores[p.id] = drills.map(d => ({ makes: 0, attempts: 0, maxAttempts: d.attempts || 10 }));
            });
        }

        const activePlayerId = this.state.bulkActivePlayer || players[0]?.id;
        const hasAnyScores = Object.values(this.state.bulkRoutineScores).some(drillArr =>
            drillArr.some(d => d.attempts > 0)
        );

        if (!currentDrill) {
            return `<div class="bw-section" style="padding:20px;"><p>No drills in this routine</p></div>`;
        }

        const zone = currentDrill.distance <= 33 ? { label: 'C1', color: '#10b981' } : { label: 'C2', color: '#f59e0b' };

        return `
            <!-- Drill Progress -->
            <div class="bw-drill-progress">
                <div class="bw-drill-dots">
                    ${drills.map((d, i) => `
                        <button type="button" class="bw-drill-dot ${i === drillIdx ? 'bw-drill-dot-active' : ''} ${i < drillIdx ? 'bw-drill-dot-done' : ''}"
                                data-bw-drill-idx="${i}">
                            ${i + 1}
                        </button>
                    `).join('')}
                </div>
                <div class="bw-drill-info">
                    <span class="bw-drill-title">Drill ${drillIdx + 1}: ${currentDrill.description || currentDrill.name || ''}</span>
                    <div class="bw-drill-meta">
                        <span class="bw-drill-dist" style="color:${zone.color}">${currentDrill.distance}ft</span>
                        <span class="bw-drill-zone" style="background:${zone.color}22;color:${zone.color};border:1px solid ${zone.color}44">${zone.label}</span>
                        <span class="bw-drill-att">${currentDrill.attempts} attempts</span>
                    </div>
                </div>
            </div>

            <!-- Scoreboard for current drill -->
            <div class="bw-scoreboard">
                <div class="bw-score-header-row">
                    <div class="bw-score-player-col"></div>
                    <div class="bw-score-col-hdr">Makes</div>
                    <div class="bw-score-col-hdr">Misses</div>
                    <div class="bw-score-col-hdr">%</div>
                </div>
                ${players.map(player => {
                    const s = this.state.bulkRoutineScores?.[player.id]?.[drillIdx] || { makes: 0, attempts: 0 };
                    const misses = Math.max(0, s.attempts - s.makes);
                    const pct = s.attempts > 0 ? Math.round((s.makes / s.attempts) * 100) : 0;
                    const pctColor = s.attempts > 0 ? (pct >= 70 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#ef4444') : '#4b5563';
                    const isActive = activePlayerId === player.id;
                    const isSelf = player.id === currentUserId;
                    return `
                        <div class="bw-score-row ${isActive ? 'bw-score-row-active' : ''}" data-bw-score-player="${player.id}">
                            <div class="bw-score-player-col">
                                <img src="${player.photoURL || 'default-avatar.png'}" class="bw-score-avatar" alt="">
                                <div>
                                    <div class="bw-score-name">${isSelf ? 'You' : player.displayName}</div>
                                    ${isActive ? '<div class="bw-score-active-tag">ACTIVE</div>' : ''}
                                </div>
                            </div>
                            <div class="bw-score-cell">
                                <button type="button" class="bw-minus-btn" data-bw-radj-player="${player.id}" data-bw-radj-field="makes" data-bw-radj-delta="-1">−</button>
                                <span class="bw-score-value">${s.makes}</span>
                                <button type="button" class="bw-plus-btn" data-bw-radj-player="${player.id}" data-bw-radj-field="makes" data-bw-radj-delta="1">+</button>
                            </div>
                            <div class="bw-score-cell">
                                <button type="button" class="bw-minus-btn" data-bw-radj-player="${player.id}" data-bw-radj-field="attempts" data-bw-radj-delta="-1">−</button>
                                <span class="bw-score-value">${misses}</span>
                                <button type="button" class="bw-plus-btn" data-bw-radj-player="${player.id}" data-bw-radj-field="attempts" data-bw-radj-delta="1">+</button>
                            </div>
                            <div class="bw-score-pct" style="color:${pctColor}">${s.attempts > 0 ? pct + '%' : '—'}</div>
                        </div>
                    `;
                }).join('')}
            </div>

            <!-- Quick Score -->
            <div class="bw-quick-score">
                <div class="bw-quick-label">Quick: ${(() => {
                    const ap = players.find(p => p.id === activePlayerId);
                    return ap?.id === currentUserId ? 'You' : (ap?.displayName || 'Player');
                })()}</div>
                <div class="bw-quick-btns">
                    <button type="button" class="bw-quick-make" id="bwRoutineQuickMake">✅ MAKE</button>
                    <button type="button" class="bw-quick-miss" id="bwRoutineQuickMiss">❌ MISS</button>
                </div>
            </div>

            <!-- Navigation -->
            <div class="bw-bottom-bar" style="display:flex;gap:10px;">
                ${drillIdx > 0 ? `
                    <button type="button" class="bw-nav-btn" id="bwRoutinePrevDrill">← Prev</button>
                ` : ''}
                ${drillIdx < totalDrills - 1 ? `
                    <button type="button" class="bw-cta-btn" id="bwRoutineNextDrill" style="flex:1;">
                        Next Drill →
                    </button>
                ` : `
                    <button type="button" class="bw-cta-btn" id="bulkLogSubmit" style="flex:1;" ${!hasAnyScores || this.state.isSavingGame ? 'disabled' : ''}>
                        ${this.state.isSavingGame ? '⏳ Saving...' : `✅ Save Routine${players.length > 1 ? 's' : ''}`}
                    </button>
                `}
            </div>
        `;
    },


    renderBulkLogStep4GameScore() {
        const players = this.state.bulkLogPlayers.map(id =>
            this.state.leaderboard.find(p => p.id === id)
        ).filter(p => p);

        // Get game from built-in, community, or custom
        let game;
        if (this.state.bulkLogActivity === 'game') {
            game = PUTTING_GAMES.find(g => g.id === this.state.bulkLogSessionDetails.game);
        } else {
            // Custom or community game
            game = this.state.bulkSelectedGame;
        }

        if (!game) {
            return `<div class="wizard-step-content"><p>Error: Game not found</p></div>`;
        }

        // Only built-in games have interactive scorers
        if (this.state.bulkLogActivity === 'game') {
            // Check if this is Around the World - use interactive scorer
            if (game.id === 'around_the_world') {
                return this.renderAroundTheWorldScorer(players, game);
            }

            // Check if this is Horse - use interactive scorer
            if (game.id === 'horse') {
                return this.renderHorseScorer(players, game);
            }

            // Check if this is Ladder Challenge - use interactive scorer
            if (game.id === 'ladder_challenge') {
                return this.renderLadderScorer(players, game);
            }

            // Check if this is Par Game - use interactive scorer
            if (game.id === 'par_game') {
                return this.renderParGameScorer(players, game);
            }

            // Check if this is Perfect 10 - use interactive scorer
            if (game.id === 'perfect_10') {
                return this.renderPerfect10Scorer(players, game);
            }

            // Check if this is Points Poker - use interactive scorer
            if (game.id === 'points_poker') {
                return this.renderPointsPokerScorer(players, game);
            }

            // Check if this is Putt 100 variations - use interactive scorer
            if (game.id === 'putt_100_by_10' || game.id === 'putt_100_by_5' || game.id === 'putt_100_by_2') {
                return this.renderPutt100Scorer(players, game);
            }

            // Check if this is Joe's Monday Night - use interactive scorer
            if (game.id === 'joes_monday_night') {
                return this.renderJoesMondayScorer(players, game);
            }

            // Putting Tournament - double elimination bracket
            if (game.id === 'putting_tournament') {
                return this.renderTournamentScorer(players, game);
            }
        }

        // For custom games, use ± scoreboard
        const currentUserId = userManager.getCurrentUser()?.id || '';
        const activePlayerId = this.state.bulkActivePlayer || players[0]?.id;

        // Initialize custom game scores if needed
        if (!this.state.bulkCustomGameScores) {
            this.state.bulkCustomGameScores = {};
            players.forEach(p => { this.state.bulkCustomGameScores[p.id] = { score: 0 }; });
        }

        const hasScores = Object.values(this.state.bulkCustomGameScores).some(s => s.score > 0);

        return `
            <!-- Game Info -->
            <div class="bw-drill-progress">
                <div class="bw-drill-info">
                    <span class="bw-drill-title">${game.name}</span>
                    <div class="bw-drill-meta">
                        <span class="bw-drill-att">${game.difficulty || ''} ${game.duration ? '· ' + game.duration : ''}</span>
                    </div>
                </div>
            </div>

            <!-- Scoreboard -->
            <div class="bw-scoreboard">
                <div class="bw-score-header-row" style="grid-template-columns: 1fr 120px;">
                    <div class="bw-score-player-col"></div>
                    <div class="bw-score-col-hdr">Score</div>
                </div>
                ${players.map(player => {
                    const s = this.state.bulkCustomGameScores?.[player.id] || { score: 0 };
                    const isActive = activePlayerId === player.id;
                    const isSelf = player.id === currentUserId;
                    return `
                        <div class="bw-score-row ${isActive ? 'bw-score-row-active' : ''}" style="grid-template-columns: 1fr 120px;"
                             data-bw-score-player="${player.id}">
                            <div class="bw-score-player-col">
                                <img src="${player.photoURL || 'default-avatar.png'}" class="bw-score-avatar" alt="">
                                <div>
                                    <div class="bw-score-name">${isSelf ? 'You' : player.displayName}</div>
                                    ${isActive ? '<div class="bw-score-active-tag">ACTIVE</div>' : ''}
                                </div>
                            </div>
                            <div class="bw-score-cell">
                                <button type="button" class="bw-minus-btn" data-bw-cgadj-player="${player.id}" data-bw-cgadj-delta="-1">−</button>
                                <span class="bw-score-value">${s.score}</span>
                                <button type="button" class="bw-plus-btn" data-bw-cgadj-player="${player.id}" data-bw-cgadj-delta="1">+</button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>

            <!-- Submit -->
            <div class="bw-bottom-bar">
                <button type="button" class="bw-cta-btn" id="bulkLogSubmit" ${!hasScores || this.state.isSavingGame ? 'disabled' : ''}>
                    ${this.state.isSavingGame ? '⏳ Saving...' : `✅ Save Game${players.length > 1 ? 's' : ''}`}
                </button>
            </div>
        `;
    },


    /**
     * Attach bulk log modal event listeners
     */
    attachBulkLogModalListeners() {
        // Activity type selector
        const activityTypeSelect = document.getElementById('bulkActivityType');
        if (activityTypeSelect) {
            activityTypeSelect.addEventListener('change', (e) => {
                this.state.bulkActivityType = e.target.value;
                this.render();
                // Re-attach listeners after re-render
                setTimeout(() => this.attachBulkLogModalListeners(), 100);
            });
        }

        // Game selector - re-render when game changes to update input fields
        const gameSelect = document.getElementById('bulkGameSelect');
        if (gameSelect) {
            gameSelect.addEventListener('change', (e) => {
                // Save selection to state
                this.state.bulkSelectedGame = e.target.value;

                // Save current selections before re-render
                const checkedPlayers = Array.from(document.querySelectorAll('.bulk-player-checkbox:checked'))
                    .map(cb => cb.dataset.playerId);

                this.render();

                // Re-attach listeners and restore selections
                setTimeout(() => {
                    this.attachBulkLogModalListeners();

                    // Restore checked players
                    checkedPlayers.forEach(playerId => {
                        const checkbox = document.querySelector(`.bulk-player-checkbox[data-player-id="${playerId}"]`);
                        if (checkbox) {
                            checkbox.checked = true;
                            // Trigger change event to enable inputs
                            const event = new Event('change', { bubbles: true });
                            checkbox.dispatchEvent(event);
                        }
                    });
                }, 100);
            });
        }

        // Routine selector - re-render when routine changes to update drill fields
        const routineSelect = document.getElementById('bulkRoutineSelect');
        if (routineSelect) {
            routineSelect.addEventListener('change', (e) => {
                // Save selection to state
                this.state.bulkSelectedRoutine = e.target.value;

                // Save current selections before re-render
                const checkedPlayers = Array.from(document.querySelectorAll('.bulk-player-checkbox:checked'))
                    .map(cb => cb.dataset.playerId);

                this.render();

                // Re-attach listeners and restore selections
                setTimeout(() => {
                    this.attachBulkLogModalListeners();

                    // Restore checked players
                    checkedPlayers.forEach(playerId => {
                        const checkbox = document.querySelector(`.bulk-player-checkbox[data-player-id="${playerId}"]`);
                        if (checkbox) {
                            checkbox.checked = true;
                            // Trigger change event to enable inputs
                            const event = new Event('change', { bubbles: true });
                            checkbox.dispatchEvent(event);
                        }
                    });
                }, 100);
            });
        }

        // Close button
        const closeBtn = document.getElementById('closeBulkLogModal');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                this.state.showBulkLogModal = false;
                this.render();
            });
        }

        // Cancel button
        const cancelBtn = document.getElementById('cancelBulkLog');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                this.state.showBulkLogModal = false;
                this.render();
            });
        }

        // Search/filter players
        const searchInput = document.getElementById('bulkPlayerSearch');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                const searchTerm = e.target.value.toLowerCase();
                const playerCards = document.querySelectorAll('.bulk-player-card');

                playerCards.forEach(card => {
                    const playerName = card.dataset.playerName;
                    if (playerName.includes(searchTerm)) {
                        card.style.display = '';
                    } else {
                        card.style.display = 'none';
                    }
                });

                this.updateSelectedCount();
            });
        }

        // Select all button
        const selectAllBtn = document.getElementById('selectAllPlayers');
        if (selectAllBtn) {
            selectAllBtn.addEventListener('click', () => {
                const visibleCheckboxes = document.querySelectorAll('.bulk-player-card:not([style*="display: none"]) .bulk-player-checkbox');
                visibleCheckboxes.forEach(checkbox => {
                    if (!checkbox.checked) {
                        checkbox.checked = true;
                        // Trigger change event to enable inputs
                        const event = new Event('change', { bubbles: true });
                        checkbox.dispatchEvent(event);
                    }
                });
                this.updateSelectedCount();
            });
        }

        // Deselect all button
        const deselectAllBtn = document.getElementById('deselectAllPlayers');
        if (deselectAllBtn) {
            deselectAllBtn.addEventListener('click', () => {
                const checkboxes = document.querySelectorAll('.bulk-player-checkbox');
                checkboxes.forEach(checkbox => {
                    if (checkbox.checked) {
                        checkbox.checked = false;
                        // Trigger change event to disable inputs
                        const event = new Event('change', { bubbles: true });
                        checkbox.dispatchEvent(event);
                    }
                });
                this.updateSelectedCount();
            });
        }

        // Checkbox toggle for enabling/disabling inputs
        const checkboxes = document.querySelectorAll('.bulk-player-checkbox');
        checkboxes.forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                const playerId = e.target.dataset.playerId;
                const inputs = document.querySelectorAll(`.bulk-input[data-player-id="${playerId}"]`);
                const routineSelect = document.querySelector(`.bulk-routine-select[data-player-id="${playerId}"]`);
                const gameSelect = document.querySelector(`.bulk-game-select[data-player-id="${playerId}"]`);

                inputs.forEach(input => {
                    input.disabled = !e.target.checked;
                    if (e.target.checked && !input.value && input.type === 'number') {
                        // Set default values when enabled
                        if (input.dataset.field === 'distance') input.value = '20';
                        if (input.dataset.field === 'attempts') input.value = '20';
                    }
                });

                // Enable/disable routine select
                if (routineSelect) {
                    routineSelect.disabled = !e.target.checked;
                }

                // Enable/disable game select
                if (gameSelect) {
                    gameSelect.disabled = !e.target.checked;
                }

                this.updateSelectedCount();
            });
        });

        // Game selection change listeners - update fields when game changes
        const gameSelects = document.querySelectorAll('.bulk-game-select');
        gameSelects.forEach(select => {
            select.addEventListener('change', (e) => {
                const playerId = select.dataset.playerId;
                const gameId = e.target.value;
                const game = PUTTING_GAMES.find(g => g.id === gameId);

                const fieldsContainer = document.querySelector(`.bulk-game-fields-${playerId}`);
                if (!fieldsContainer || !game) return;

                // Generate fields based on game type
                let gameFields = '';
                switch (game.scoring.type) {
                    case 'time':
                        gameFields = `
                            <div class="form-group-inline">
                                <label>Time (min)</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="time"
                                       min="1" max="120" step="0.5">
                            </div>
                        `;
                        break;
                    case 'strokes':
                        gameFields = `
                            <div class="form-group-inline">
                                <label>Strokes</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="strokes"
                                       min="1" max="100">
                            </div>
                        `;
                        break;
                    case 'points':
                        gameFields = `
                            <div class="form-group-inline">
                                <label>Points</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="points"
                                       min="0" max="500">
                            </div>
                            <div class="form-group-inline">
                                <label>Putts</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="putts"
                                       min="1" max="200">
                            </div>
                        `;
                        break;
                    case 'distance':
                        gameFields = `
                            <div class="form-group-inline">
                                <label>Max Dist (ft)</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="maxDistance"
                                       min="10" max="100" step="5">
                            </div>
                            <div class="form-group-inline">
                                <label>Rounds</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="rounds"
                                       min="1" max="20">
                            </div>
                        `;
                        break;
                    case 'streak':
                        gameFields = `
                            <div class="form-group-inline">
                                <label>Best Streak</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="streak"
                                       min="0" max="50">
                            </div>
                            <div class="form-group-inline">
                                <label>Attempts</label>
                                <input type="number" class="bulk-input"
                                       data-player-id="${playerId}" data-field="attempts"
                                       min="10" max="200">
                            </div>
                        `;
                        break;
                }

                fieldsContainer.innerHTML = gameFields;
            });
        });

        // Form submit
        const form = document.getElementById('bulkLogForm');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleBulkLog();
            });
        }

        // Close on overlay click
        const overlay = document.getElementById('bulkLogModal');
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    this.state.showBulkLogModal = false;
                    this.render();
                }
            });
        }

        // Initial count update
        this.updateSelectedCount();
    },


    /**
     * Handle bulk log submission
     */
    async handleBulkLog() {
        try {
            const checkedBoxes = document.querySelectorAll('.bulk-player-checkbox:checked');

            if (checkedBoxes.length === 0) {
                this.showCustomAlert('Please select at least one player', 'warning');
                return;
            }

            const activityType = this.state.bulkActivityType || 'session';
            const requireApproval = document.getElementById('requireApproval')?.checked || false;
            const currentUserId = userManager.getCurrentUser()?.id;
            let successCount = 0;

            for (const checkbox of checkedBoxes) {
                const playerId = checkbox.dataset.playerId;
                const isCurrentUser = playerId === currentUserId;

                try {
                    if (activityType === 'session') {
                        // Get individual stats for this player
                        const distanceValue = document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="distance"]`)?.value;
                        const makesValue = document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="makes"]`)?.value;
                        const attemptsValue = document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="attempts"]`)?.value;

                        const distance = parseInt(distanceValue);
                        const makes = parseInt(makesValue);
                        const attempts = parseInt(attemptsValue);

                        // Validate all values are valid numbers
                        if (isNaN(distance) || isNaN(makes) || isNaN(attempts)) {
                            this.showCustomAlert(`Invalid input for ${checkbox.dataset.playerName}: Please enter valid numbers`, 'error');
                            console.error('Invalid session input:', { distance, makes, attempts, distanceValue, makesValue, attemptsValue });
                            continue;
                        }

                        if (makes > attempts) {
                            this.showCustomAlert(`Invalid stats for ${checkbox.dataset.playerName}: Makes cannot exceed attempts`, 'error');
                            continue;
                        }

                        if (isCurrentUser) {
                            // Log for self using normal method (no approval needed, no loggedBy)
                            await userManager.addSession({ distance, makes, attempts });
                            
                            // Update challenges for current user
                            await userManager.reloadCurrentUser();
                            await userManager.loadSessions();
                            const latestSession = userManager.sessions[0];
                            if (latestSession) {
                                console.warn('=== MULTIPLAYER CHALLENGE UPDATE ===');
                                console.warn('Session points:', latestSession.points);
                                try {
                                    await this.updateActiveH2HChallenges(latestSession);
                                    await this.updateActiveFriendChallenges(latestSession);
                                } catch (chalErr) {
                                    console.error('Challenge update error:', chalErr);
                                }
                            }
                        } else {
                            // Log for others with approval system
                            await this.addSessionForUser(playerId, { distance, makes, attempts }, requireApproval);
                        }
                    }
                    else if (activityType === 'routine') {
                        const routineId = document.getElementById('bulkRoutineSelect')?.value;
                        const routine = SUGGESTED_ROUTINES.find(r => r.id === routineId);

                        if (!routine) {
                            this.showCustomAlert(`Please select a routine`, 'warning');
                            continue;
                        }

                        // Extract drill results
                        const drillResults = [];
                        for (let idx = 0; idx < routine.drills.length; idx++) {
                            const makesInput = document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="drill${idx}Makes"]`);
                            const attemptsInput = document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="drill${idx}Attempts"]`);

                            const makes = parseInt(makesInput?.value || 0);
                            const attempts = parseInt(attemptsInput?.value || routine.drills[idx].attempts);

                            if (makes > attempts) {
                                this.showCustomAlert(`Drill ${idx + 1} for ${checkbox.dataset.playerName}: Makes cannot exceed attempts`, 'error');
                                continue;
                            }

                            drillResults.push({
                                distance: routine.drills[idx].distance,
                                makes,
                                attempts,
                                percentage: attempts > 0 ? (makes / attempts * 100) : 0
                            });
                        }

                        const duration = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="duration"]`)?.value || routine.duration);

                        if (isCurrentUser) {
                            // Log for self
                            await this.addRoutineForUser(playerId, routineId, drillResults, duration, false);
                        } else {
                            await this.addRoutineForUser(playerId, routineId, drillResults, duration, requireApproval);
                        }
                    }
                    else if (activityType === 'game') {
                        const gameId = this.state.bulkSelectedGame;
                        const game = PUTTING_GAMES.find(g => g.id === gameId);

                        if (!game) {
                            this.showCustomAlert(`Please select a game`, 'warning');
                            continue;
                        }

                        // Extract score data based on game type
                        let scoreData = {};

                        // Add player count for multiplayer games (number of checked players)
                        scoreData.playerCount = checkedBoxes.length;

                        switch (game.scoring.type) {
                            case 'time':
                                scoreData.time = parseFloat(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="time"]`)?.value);
                                scoreData.score = scoreData.time;
                                break;
                            case 'strokes':
                                scoreData.strokes = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="strokes"]`)?.value);
                                scoreData.score = scoreData.strokes;
                                break;
                            case 'points':
                                scoreData.points = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="points"]`)?.value);
                                scoreData.putts = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="putts"]`)?.value || 0);
                                scoreData.score = scoreData.points;
                                break;
                            case 'distance':
                                scoreData.maxDistance = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="maxDistance"]`)?.value);
                                scoreData.rounds = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="rounds"]`)?.value || 0);
                                scoreData.score = scoreData.maxDistance;
                                break;
                            case 'streak':
                                scoreData.streak = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="streak"]`)?.value);
                                scoreData.attempts = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="attempts"]`)?.value || 0);
                                scoreData.score = scoreData.streak;
                                break;
                            case 'elimination':
                                const wonValue = document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="won"]`)?.value;
                                scoreData.won = wonValue === 'true';
                                scoreData.score = scoreData.won ? 1 : 0;
                                break;
                            case 'rotations':
                                scoreData.totalMakes = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="totalMakes"]`)?.value || 0);
                                scoreData.totalAttempts = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="totalAttempts"]`)?.value || 0);
                                scoreData.distance = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="distance"]`)?.value || 20);
                                scoreData.percentage = scoreData.totalAttempts > 0 ? (scoreData.totalMakes / scoreData.totalAttempts * 100) : 0;
                                scoreData.score = scoreData.totalMakes;
                                break;
                            default:
                                scoreData.score = parseInt(document.querySelector(`.bulk-input[data-player-id="${playerId}"][data-field="score"]`)?.value || 0);
                        }

                        if (isCurrentUser) {
                            // Log for self
                            await this.addGameForUser(playerId, gameId, scoreData, false);
                        } else {
                            await this.addGameForUser(playerId, gameId, scoreData, requireApproval);
                        }
                    }

                    successCount++;
                } catch (error) {
                    console.error(`Error logging for player ${playerId}:`, error);
                }
            }

            // Close modal
            this.state.showBulkLogModal = false;
            this.state.bulkActivityType = 'session'; // Reset to default

            // Reload current user to get updated totalPoints
            await userManager.reloadCurrentUser();

            // Reload data
            await this.loadLeaderboard();
            await this.loadRecentPractice();

            // Check achievements (only for current user's activities)
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
            if (newAchievements && newAchievements.length > 0) {
                // Show first achievement splash
                this.state.achievementSplash = newAchievements[0];
            }

            // Reload user after achievements to ensure points are updated
            await userManager.reloadCurrentUser();

            // Always re-render to update totalPoints display
            this.render();

            // Show success message
            const activityName = activityType === 'session' ? 'sessions' : activityType === 'routine' ? 'routines' : 'games';
            this.showCustomAlert(`Successfully logged ${activityName} for ${successCount} player${successCount > 1 ? 's' : ''}!`, 'success');

        } catch (error) {
            console.error('Error bulk logging:', error);
            this.showCustomAlert('Failed to bulk log: ' + error.message, 'error');
        }
    },


    /**
     * Render bulk logging modal
     */
    renderBulkLogModal() {
        const currentUser = userManager.getCurrentUser();

        // Include current user + all other players who haven't opted out
        const availablePlayers = this.state.leaderboard.filter(p =>
            !p.optOutSharedLogging
        );

        const activityType = this.state.bulkActivityType || 'session';
        const isSinglePlayer = this.state.bulkLogPlayers.length === 1;
        const modalTitle = isSinglePlayer ? '🎮 Log Game' : '📋 Multiplayer Log Activities';
        const modalDesc = isSinglePlayer ? 'Play an interactive putting game' : 'Log activities for multiple players with individual stats';

        return `
            <div class="modal-overlay" id="bulkLogModal">
                <div class="modal bulk-log-modal">
                    <div class="modal-header">
                        <h3>${modalTitle}</h3>
                        <button type="button" class="close-modal-btn" id="closeBulkLogModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <p class="modal-description">${modalDesc}</p>

                        <form id="bulkLogForm">
                            ${availablePlayers.length > 0 ? `
                            <!-- Activity Type Selection -->
                            <div class="form-group">
                                <label for="bulkActivityType">Activity Type</label>
                                <select id="bulkActivityType" class="form-input">
                                    <option value="session" ${activityType === 'session' ? 'selected' : ''}>Practice Session</option>
                                    <option value="routine" ${activityType === 'routine' ? 'selected' : ''}>Routine</option>
                                    <option value="game" ${activityType === 'game' ? 'selected' : ''}>Game</option>
                                </select>
                            </div>

                            <!-- Routine Selection (shown when routine is selected) -->
                            ${activityType === 'routine' ? `
                            <div class="form-group">
                                <label for="bulkRoutineSelect">Select Routine</label>
                                <select id="bulkRoutineSelect" class="form-input">
                                    <option value="">Choose a routine...</option>
                                    ${SUGGESTED_ROUTINES.map(r => `
                                        <option value="${r.id}" ${this.state.bulkSelectedRoutine === r.id ? 'selected' : ''}>${r.name} (${r.level})</option>
                                    `).join('')}
                                </select>
                            </div>
                            ` : ''}

                            <!-- Game Selection (shown when game is selected) -->
                            ${activityType === 'game' ? `
                            <div class="form-group">
                                <label for="bulkGameSelect">Select Game</label>
                                <select id="bulkGameSelect" class="form-input">
                                    <option value="">Choose a game...</option>
                                    ${PUTTING_GAMES.map(g => `
                                        <option value="${g.id}" ${this.state.bulkSelectedGame === g.id ? 'selected' : ''}>${g.name}</option>
                                    `).join('')}
                                </select>
                            </div>
                            ` : ''}

                            <!-- Search/Filter Players -->
                            <div class="form-group">
                                <label for="bulkPlayerSearch">Search Players</label>
                                <input type="text"
                                       id="bulkPlayerSearch"
                                       class="form-input"
                                       placeholder="Type to filter players...">
                            </div>

                            <!-- Quick Select Actions -->
                            <div class="bulk-quick-actions">
                                <button type="button" class="btn btn-secondary btn-small" id="selectAllPlayers">
                                    ✓ Select All
                                </button>
                                <button type="button" class="btn btn-secondary btn-small" id="deselectAllPlayers">
                                    ✕ Deselect All
                                </button>
                                <span class="selected-count">0 selected</span>
                            </div>

                            <!-- Player List with Individual Stats -->
                            <div class="bulk-players-list" id="bulkPlayersList">
                                ${availablePlayers.map(player => this.renderBulkPlayerCard(player, activityType)).join('')}
                            </div>

                            <div class="form-group">
                                <label>
                                    <input type="checkbox" id="requireApproval" checked>
                                    Require player approval before adding to stats
                                </label>
                            </div>

                            <div class="form-actions">
                                <button type="submit" class="btn btn-primary">Log for All Selected</button>
                                <button type="button" class="btn btn-secondary" id="cancelBulkLog">Cancel</button>
                            </div>
                            ` : `
                            <p class="empty-state">No players available for bulk logging. Players can opt out in their profile settings.</p>
                            <div class="form-actions">
                                <button type="button" class="btn btn-secondary" id="cancelBulkLog">Close</button>
                            </div>
                            `}
                        </form>
                    </div>
                </div>
            </div>
        `;
    },


    /**
     * Render individual player card for bulk logging
     */
    renderBulkPlayerCard(player, activityType) {
        const currentUserId = userManager.getCurrentUser()?.id;
        const isCurrentUser = player.id === currentUserId;
        const playerLabel = isCurrentUser ? `${player.displayName} (You)` : player.displayName;

        if (activityType === 'session') {
            return `
                <div class="bulk-player-card ${isCurrentUser ? 'current-user-card' : ''}" data-player-name="${player.displayName.toLowerCase()}">
                    <div class="bulk-player-header">
                        <label class="checkbox-label">
                            <input type="checkbox"
                                   class="bulk-player-checkbox"
                                   data-player-id="${player.id}"
                                   data-player-name="${player.displayName}"
                                   value="${player.id}">
                            <strong>${playerLabel}</strong>
                        </label>
                    </div>
                    <div class="bulk-player-stats">
                        <div class="form-group-inline">
                            <label>Distance (ft)</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="distance"
                                   min="5"
                                   max="100"
                                   value="20"
                                   disabled>
                        </div>
                        <div class="form-group-inline">
                            <label>Makes</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="makes"
                                   min="0"
                                   max="100"
                                   disabled>
                        </div>
                        <div class="form-group-inline">
                            <label>Attempts</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="attempts"
                                   min="1"
                                   max="100"
                                   value="20"
                                   disabled>
                        </div>
                    </div>
                </div>
            `;
        } else if (activityType === 'routine') {
            // Get selected routine to show drills
            const routineId = this.state.bulkSelectedRoutine;
            const routine = SUGGESTED_ROUTINES.find(r => r.id === routineId);

            if (!routine) {
                return `
                    <div class="bulk-player-card ${isCurrentUser ? 'current-user-card' : ''}" data-player-name="${player.displayName.toLowerCase()}">
                        <div class="bulk-player-header">
                            <label class="checkbox-label">
                                <input type="checkbox"
                                       class="bulk-player-checkbox"
                                       data-player-id="${player.id}"
                                       data-player-name="${player.displayName}"
                                       value="${player.id}">
                                <strong>${playerLabel}</strong>
                            </label>
                        </div>
                        <div class="bulk-player-stats">
                            <p class="form-hint">Select a routine first</p>
                        </div>
                    </div>
                `;
            }

            return `
                <div class="bulk-player-card bulk-player-card-routine ${isCurrentUser ? 'current-user-card' : ''}" data-player-name="${player.displayName.toLowerCase()}">
                    <div class="bulk-player-header">
                        <label class="checkbox-label">
                            <input type="checkbox"
                                   class="bulk-player-checkbox"
                                   data-player-id="${player.id}"
                                   data-player-name="${player.displayName}"
                                   value="${player.id}">
                            <strong>${playerLabel}</strong>
                        </label>
                    </div>
                    <div class="bulk-routine-drills">
                        ${routine.drills.map((drill, idx) => `
                            <div class="bulk-drill-group">
                                <div class="bulk-drill-header">
                                    <strong>Drill ${idx + 1}:</strong> ${drill.distance}ft - ${drill.attempts} attempts
                                </div>
                                <div class="bulk-drill-inputs">
                                    <div class="form-group-inline">
                                        <label>Makes</label>
                                        <input type="number"
                                               class="bulk-input"
                                               data-player-id="${player.id}"
                                               data-field="drill${idx}Makes"
                                               min="0"
                                               max="${drill.attempts}"
                                               disabled>
                                    </div>
                                    <div class="form-group-inline">
                                        <label>Attempts</label>
                                        <input type="number"
                                               class="bulk-input"
                                               data-player-id="${player.id}"
                                               data-field="drill${idx}Attempts"
                                               value="${drill.attempts}"
                                               min="1"
                                               max="100"
                                               disabled>
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                        <div class="bulk-drill-group">
                            <div class="bulk-drill-header">
                                <strong>Duration & Notes</strong>
                            </div>
                            <div class="bulk-drill-inputs">
                                <div class="form-group-inline">
                                    <label>Duration (min)</label>
                                    <input type="number"
                                           class="bulk-input"
                                           data-player-id="${player.id}"
                                           data-field="duration"
                                           min="1"
                                           max="120"
                                           disabled>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        } else if (activityType === 'game') {
            // Get selected game to determine scoring type
            const gameId = this.state.bulkSelectedGame;
            const game = PUTTING_GAMES.find(g => g.id === gameId);

            if (!game) {
                return `
                    <div class="bulk-player-card ${isCurrentUser ? 'current-user-card' : ''}" data-player-name="${player.displayName.toLowerCase()}">
                        <div class="bulk-player-header">
                            <label class="checkbox-label">
                                <input type="checkbox"
                                       class="bulk-player-checkbox"
                                       data-player-id="${player.id}"
                                       data-player-name="${player.displayName}"
                                       value="${player.id}">
                                <strong>${playerLabel}</strong>
                            </label>
                        </div>
                        <div class="bulk-player-stats">
                            <p class="form-hint">Select a game first</p>
                        </div>
                    </div>
                `;
            }

            // Render fields based on game scoring type
            let gameFields = '';
            switch (game.scoring.type) {
                case 'time':
                    gameFields = `
                        <div class="form-group-inline">
                            <label>Time (min)</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="time"
                                   min="1"
                                   max="120"
                                   step="0.5"
                                   disabled>
                        </div>
                    `;
                    break;
                case 'strokes':
                    gameFields = `
                        <div class="form-group-inline">
                            <label>Strokes</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="strokes"
                                   min="1"
                                   max="100"
                                   disabled>
                        </div>
                    `;
                    break;
                case 'points':
                    gameFields = `
                        <div class="form-group-inline">
                            <label>Points</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="points"
                                   min="0"
                                   max="500"
                                   disabled>
                        </div>
                        <div class="form-group-inline">
                            <label>Putts</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="putts"
                                   min="1"
                                   max="200"
                                   disabled>
                        </div>
                    `;
                    break;
                case 'distance':
                    gameFields = `
                        <div class="form-group-inline">
                            <label>Max Dist (ft)</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="maxDistance"
                                   min="10"
                                   max="100"
                                   step="5"
                                   disabled>
                        </div>
                        <div class="form-group-inline">
                            <label>Rounds</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="rounds"
                                   min="1"
                                   max="20"
                                   disabled>
                        </div>
                    `;
                    break;
                case 'streak':
                    gameFields = `
                        <div class="form-group-inline">
                            <label>Best Streak</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="streak"
                                   min="0"
                                   max="50"
                                   disabled>
                        </div>
                        <div class="form-group-inline">
                            <label>Attempts</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="attempts"
                                   min="10"
                                   max="200"
                                   disabled>
                        </div>
                    `;
                    break;
                case 'elimination':
                    gameFields = `
                        <div class="form-group-inline">
                            <label>Result</label>
                            <select class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="won"
                                   disabled>
                                <option value="">Select...</option>
                                <option value="true">Won</option>
                                <option value="false">Lost</option>
                            </select>
                        </div>
                    `;
                    break;
                case 'rotations':
                    gameFields = `
                        <div class="form-group-inline full-width">
                            <label>Total Makes</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="totalMakes"
                                   min="0"
                                   max="200"
                                   disabled>
                        </div>
                        <div class="form-group-inline full-width">
                            <label>Total Attempts</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="totalAttempts"
                                   min="1"
                                   max="200"
                                   disabled>
                        </div>
                        <div class="form-group-inline full-width">
                            <label>Distance (ft)</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="distance"
                                   min="10"
                                   max="100"
                                   value="20"
                                   disabled>
                        </div>
                    `;
                    break;
                default:
                    gameFields = `
                        <div class="form-group-inline">
                            <label>Score</label>
                            <input type="number"
                                   class="bulk-input"
                                   data-player-id="${player.id}"
                                   data-field="score"
                                   min="0"
                                   max="1000"
                                   disabled>
                        </div>
                    `;
            }

            return `
                <div class="bulk-player-card ${isCurrentUser ? 'current-user-card' : ''}" data-player-name="${player.displayName.toLowerCase()}">
                    <div class="bulk-player-header">
                        <label class="checkbox-label">
                            <input type="checkbox"
                                   class="bulk-player-checkbox"
                                   data-player-id="${player.id}"
                                   data-player-name="${player.displayName}"
                                   value="${player.id}">
                            <strong>${playerLabel}</strong>
                        </label>
                    </div>
                    <div class="bulk-player-stats">
                        ${gameFields}
                    </div>
                </div>
            `;
        }
    },


    /**
     * Open Bulk Log Wizard
     */
    openBulkLogWizard(activityType = null, gameId = null) {
        const currentUser = userManager.getCurrentUser();
        this.state.showBulkLogWizard = true;
        this.state.bulkLogStep = 1;
        this.state.bulkLogPlayers = currentUser ? [currentUser.id] : [];
        this.state.bulkLogActivity = activityType || 'session';
        this.state.bulkLogSessionDetails = {};
        this.state.bulkActivityTab = activityType || 'session'; // Default tab for step 2
        this.state.bulkTimerRunning = false;
        this.state.bulkTimerSeconds = 0;

        // If gameId provided, pre-select it
        if (gameId && activityType === 'game') {
            this.state.bulkLogSessionDetails.game = gameId;
        }

        this.render();

        // Attach listeners after render
        this.scheduleWizardListeners();
    },


    /**
     * Close Bulk Log Wizard
     */
    closeBulkLogWizard() {
        // End live session if we were hosting one — guests just leave, the
        // session (and tournament) stays live for everyone else.
        if (this.state.liveSessionId && !this.state.isLiveTournamentGuest) {
            this.endLiveSession();
        }

        // Always stop listening, whether we were host or guest.
        realTimeManager.stopListeningToLiveSessionScores();

        // Always clear live session state to prevent stale banner
        this.state.liveSessionId = null;
        this.state.activeLiveSession = null;
        this.state.isLiveTournamentGuest = null;
        this.state.tournamentLiveHostId = null;
        this.state.tournamentLiveHostName = null;
        this._autoFilledPlayers = null;

        // Force-remove banner DOM element
        const banner = document.getElementById('liveBanner');
        if (banner) banner.remove();

        // Close live scoreboard if open
        if (this.state.showLiveScoreboard) {
            this.state.showLiveScoreboard = false;
            realTimeManager.stopListeningToLiveSessionScores();
            const modal = document.getElementById('liveScoreboardModal');
            if (modal) modal.remove();
        }

        // Clear Points Poker timer if running
        if (this.pokerTimerInterval) {
            clearInterval(this.pokerTimerInterval);
            this.pokerTimerInterval = null;
        }

        // Cancel any pending wizard listener attachment
        clearTimeout(this._wizardListenerTimer);

        // Clear auto-timer
        this._bulkScoringStartTime = null;

        // Clear all game states to prevent memory leaks
        this.state.aroundTheWorldState = null;
        this.state.horseState = null;
        this.state.ladderState = null;
        this.state.parGameState = null;
        this.state.perfect10State = null;
        this.state.pointsPokerState = null;
        this.state.putt100State = null;
        this.state.joesMondayState = null;
        this.state.tournamentState = null;
        this.state.tournamentPlay = null;

        // Reset wizard state
        this.state.showBulkLogWizard = false;
        this.state.showBulkLogModal = false;
        this.state.bulkLogStep = 1;
        this.state.bulkLogPlayers = [];
        this.state.bulkLogActivity = null;
        this.state.bulkLogSessionDetails = {};
        this.state.bulkActivityTab = 'session';
        this.state.bulkPlayerScores = null;
        this.state.bulkActivePlayer = null;
        this.state.bulkRoutineDrillIdx = null;
        this.state.bulkRoutineScores = null;
        this.state.bulkCustomGameScores = null;
        this.state.bulkTimerRunning = false;
        this.state.bulkTimerSeconds = 0;
        if (this._bulkTimerInterval) {
            clearInterval(this._bulkTimerInterval);
            this._bulkTimerInterval = null;
        }

        // Don't call render here - let the caller handle it
    },


    /**
     * Attach Bulk Log Wizard Event Listeners
     */
    /**
     * Debounced scheduler for wizard listener attachment.
     * Prevents double-attach when render() and callers both schedule attachment.
     */
    scheduleWizardListeners() {
        clearTimeout(this._wizardListenerTimer);
        this._wizardListenerTimer = setTimeout(() => {
            this.attachBulkLogWizardListeners();
        }, 60);
    },


    attachBulkLogWizardListeners() {
        // === NEW SETUP PAGE LISTENERS ===

        // Player chips (toggle selection)
        document.querySelectorAll('.bw-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                const playerId = chip.dataset.bwPlayerId;
                const isSelf = chip.dataset.bwSelf === 'true';
                const players = this.state.bulkLogPlayers || [];
                if (players.includes(playerId)) {
                    this.state.bulkLogPlayers = players.filter(id => id !== playerId);
                } else {
                    this.state.bulkLogPlayers = [...players, playerId];
                }
                this.updateBulkLogWizardUI();
            });
        });

        // Activity cards
        document.querySelectorAll('.bw-activity-card').forEach(card => {
            card.addEventListener('click', () => {
                const type = card.dataset.bwActivity;
                this.state.bulkLogActivity = type;
                this.state.bulkActivityTab = type;
                // Clear sub-selections when switching
                if (type !== 'game') { this.state.bulkLogSessionDetails.game = null; this.state.bulkSelectedGame = null; }
                if (type !== 'routine') { this.state.bulkLogSessionDetails.routine = null; this.state.bulkSelectedRoutine = null; }
                this.updateBulkLogWizardUI();
            });
        });

        // Game picker items
        document.querySelectorAll('.bw-picker-item').forEach(item => {
            item.addEventListener('click', () => {
                const gameId = item.dataset.bwGameId;
                const source = item.dataset.bwGameSource;
                if (source === 'builtin') {
                    this.state.bulkLogActivity = 'game';
                    this.state.bulkLogSessionDetails.game = gameId;
                    this.state.bulkSelectedGame = null;
                } else if (source === 'custom') {
                    this.state.bulkLogActivity = 'custom-game';
                    const game = (this.state.customGames || []).find(g => g.id === gameId);
                    this.state.bulkSelectedGame = game;
                    this.state.bulkLogSessionDetails.game = null;
                } else {
                    this.state.bulkLogActivity = 'community-game';
                    const game = (this.state.communityGames || []).find(g => g.id === gameId);
                    this.state.bulkSelectedGame = game;
                    this.state.bulkLogSessionDetails.game = null;
                }
                this.updateBulkLogWizardUI();
            });
        });

        // Routine picker items
        document.querySelectorAll('.bw-routine-item').forEach(item => {
            item.addEventListener('click', () => {
                const routineId = item.dataset.bwRoutineId;
                const source = item.dataset.bwRoutineSource;
                if (source === 'builtin') {
                    this.state.bulkLogActivity = 'routine';
                    this.state.bulkLogSessionDetails.routine = routineId;
                    this.state.bulkSelectedRoutine = null;
                } else if (source === 'custom') {
                    this.state.bulkLogActivity = 'custom-routine';
                    const routine = (this.state.customRoutines || []).find(r => r.id === routineId);
                    this.state.bulkSelectedRoutine = routine;
                    this.state.bulkLogSessionDetails.routine = null;
                } else {
                    this.state.bulkLogActivity = 'community-routine';
                    const routine = (this.state.communityRoutines || []).find(r => r.id === routineId);
                    this.state.bulkSelectedRoutine = routine;
                    this.state.bulkLogSessionDetails.routine = null;
                }
                this.updateBulkLogWizardUI();
            });
        });

        // Scoreboard row click (set active player)
        document.querySelectorAll('.bw-score-row').forEach(row => {
            row.addEventListener('click', (e) => {
                // Don't trigger if clicking +/- buttons
                if (e.target.closest('.bw-minus-btn, .bw-plus-btn')) return;
                this.state.bulkActivePlayer = row.dataset.bwScorePlayer;
                this.updateBulkLogWizardUI();
            });
        });

        // Scoreboard +/- buttons
        document.querySelectorAll('[data-bw-adj-player]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const playerId = btn.dataset.bwAdjPlayer;
                const field = btn.dataset.bwAdjField;
                const delta = parseInt(btn.dataset.bwAdjDelta);
                this.handleBulkScoreAdjust(playerId, field, delta);
            });
        });

        // Quick make/miss buttons
        const quickMake = document.getElementById('bwQuickMake');
        if (quickMake) {
            quickMake.addEventListener('click', () => {
                const playerId = this.state.bulkActivePlayer || this.state.bulkLogPlayers[0];
                this.handleBulkScoreAdjust(playerId, 'makes', 1);
            });
        }
        const quickMiss = document.getElementById('bwQuickMiss');
        if (quickMiss) {
            quickMiss.addEventListener('click', () => {
                const playerId = this.state.bulkActivePlayer || this.state.bulkLogPlayers[0];
                this.handleBulkScoreAdjust(playerId, 'attempts', 1);
                this.bulkTimerAutoStart();
                this.updateBulkLogWizardUI();
                // Lock slider
                const strip = document.getElementById('bwSliderStrip');
                if (strip) strip.classList.add('dist-slider-locked');
                // Auto-start timer
                this.bulkTimerAutoStart();
                this.updateBulkLogWizardUI();
            });
        }

        // Timer toggle
        const timerToggle = document.getElementById('bwTimerToggle');
        if (timerToggle) {
            timerToggle.addEventListener('click', () => this.bulkTimerToggle());
        }

        // === CUSTOM GAME ± LISTENERS ===
        document.querySelectorAll('[data-bw-cgadj-player]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const playerId = btn.dataset.bwCgadjPlayer;
                const delta = parseInt(btn.dataset.bwCgadjDelta);
                if (!this.state.bulkCustomGameScores) this.state.bulkCustomGameScores = {};
                if (!this.state.bulkCustomGameScores[playerId]) this.state.bulkCustomGameScores[playerId] = { score: 0 };
                this.state.bulkCustomGameScores[playerId].score = Math.max(0, this.state.bulkCustomGameScores[playerId].score + delta);
                this.bulkTimerAutoStart();
                this.updateBulkLogWizardUI();
            });
        });

        // === ROUTINE DRILL-BY-DRILL LISTENERS ===

        // Drill dot navigation
        document.querySelectorAll('.bw-drill-dot').forEach(dot => {
            dot.addEventListener('click', () => {
                this.state.bulkRoutineDrillIdx = parseInt(dot.dataset.bwDrillIdx);
                this.updateBulkLogWizardUI();
            });
        });

        // Routine ± buttons
        document.querySelectorAll('[data-bw-radj-player]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const playerId = btn.dataset.bwRadjPlayer;
                const field = btn.dataset.bwRadjField;
                const delta = parseInt(btn.dataset.bwRadjDelta);
                this.handleBulkRoutineScoreAdjust(playerId, field, delta);
            });
        });

        // Routine quick make/miss
        const rQuickMake = document.getElementById('bwRoutineQuickMake');
        if (rQuickMake) {
            rQuickMake.addEventListener('click', () => {
                const playerId = this.state.bulkActivePlayer || this.state.bulkLogPlayers[0];
                this.handleBulkRoutineScoreAdjust(playerId, 'makes', 1);
            });
        }
        const rQuickMiss = document.getElementById('bwRoutineQuickMiss');
        if (rQuickMiss) {
            rQuickMiss.addEventListener('click', () => {
                const playerId = this.state.bulkActivePlayer || this.state.bulkLogPlayers[0];
                this.handleBulkRoutineScoreAdjust(playerId, 'attempts', 1);
            });
        }

        // Next/Prev drill
        const nextDrill = document.getElementById('bwRoutineNextDrill');
        if (nextDrill) {
            nextDrill.addEventListener('click', () => {
                this.state.bulkRoutineDrillIdx = (this.state.bulkRoutineDrillIdx || 0) + 1;
                this.updateBulkLogWizardUI();
            });
        }
        const prevDrill = document.getElementById('bwRoutinePrevDrill');
        if (prevDrill) {
            prevDrill.addEventListener('click', () => {
                this.state.bulkRoutineDrillIdx = Math.max(0, (this.state.bulkRoutineDrillIdx || 0) - 1);
                this.updateBulkLogWizardUI();
            });
        }

        // === EXISTING LISTENERS BELOW ===
        const playerSearchInput = document.getElementById('playerSearchInput');
        if (playerSearchInput) {
            playerSearchInput.addEventListener('input', (e) => {
                const searchTerm = e.target.value.toLowerCase();
                const playerItems = document.querySelectorAll('.player-selection-item');

                playerItems.forEach(item => {
                    const playerName = item.dataset.playerName || '';
                    if (playerName.includes(searchTerm)) {
                        item.style.display = '';
                    } else {
                        item.style.display = 'none';
                    }
                });
            });
        }

        // Close, Cancel, Back, Next buttons are handled by the global delegated handler
        // (document-level click listener in initializeApp) — do NOT add duplicate listeners here

        // Player selection checkboxes in wizard step 1 (only friends can be selected now)
        const wizardCheckboxes = document.querySelectorAll('.bulk-player-checkbox');
        wizardCheckboxes.forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                const playerId = e.target.value;
                const bulkLogPlayers = this.state.bulkLogPlayers || [];

                if (e.target.checked) {
                    // Add player if not already in list
                    if (!bulkLogPlayers.includes(playerId)) {
                        this.state.bulkLogPlayers = [...bulkLogPlayers, playerId];
                    }
                } else {
                    // Remove player
                    this.state.bulkLogPlayers = bulkLogPlayers.filter(id => id !== playerId);
                }

                // Update the Next button state
                const nextBtn = document.getElementById('bulkLogNext');
                if (nextBtn) {
                    nextBtn.disabled = this.state.bulkLogPlayers.length === 0;
                }
            });
        });

        // Update Next button state on load
        const nextBtnInit = document.getElementById('bulkLogNext');
        if (nextBtnInit && this.state.bulkLogStep === 1) {
            nextBtnInit.disabled = (this.state.bulkLogPlayers || []).length === 0;
        }

        // Submit button
        const submitBtn = document.getElementById('bulkLogSubmit');
        if (submitBtn) {
            submitBtn.addEventListener('click', () => this.handleBulkLogSubmit());
        }

        // Bulk session quick distance buttons
        // Initialize bulk log distance slider
        this.initDistanceSlider('bulkSlider', (dist) => {
            this.state.bulkLogSessionDetails.distance = dist;
            const hiddenInput = document.getElementById('bulkSessionDistance');
            if (hiddenInput) hiddenInput.value = dist;
        }, parseInt(this.state.bulkLogSessionDetails.distance) || 20);

        // Putt tracking toggle for custom games
        const puttTrackingToggle = document.getElementById('enablePuttTracking');
        const puttTrackingFields = document.getElementById('puttTrackingFields');
        if (puttTrackingToggle && puttTrackingFields) {
            puttTrackingToggle.addEventListener('change', () => {
                puttTrackingFields.style.display = puttTrackingToggle.checked ? 'block' : 'none';
            });
        }

        // Around the World - Make button
        const makeBtn = document.getElementById('btnMake');
        if (makeBtn) {
            makeBtn.addEventListener('click', () => this.handleAroundTheWorldMake());
        }

        // Around the World - Miss button
        const missBtn = document.getElementById('btnMiss');
        if (missBtn) {
            missBtn.addEventListener('click', () => this.handleAroundTheWorldMiss());
        }

        // Around the World - Next Player button
        const nextPlayerBtn = document.getElementById('btnNextPlayer');
        if (nextPlayerBtn) {
            nextPlayerBtn.addEventListener('click', () => this.handleAroundTheWorldNextPlayer());
        }

        // Horse - Made It button
        const horseMadeBtn = document.getElementById('btnHorseNo');
        if (horseMadeBtn) {
            horseMadeBtn.addEventListener('click', () => this.handleHorseMade());
        }

        // Horse - Missed button
        const horseMissedBtn = document.getElementById('btnHorseYes');
        if (horseMissedBtn) {
            horseMissedBtn.addEventListener('click', () => this.handleHorseMissed());
        }

        // Horse - Next Player button
        const horseNextPlayerBtn = document.getElementById('btnNextPlayerHorse');
        if (horseNextPlayerBtn) {
            horseNextPlayerBtn.addEventListener('click', () => this.handleHorseNextPlayer());
        }

        // Horse - Reset button
        const horseResetBtn = document.getElementById('bulkLogResetGameHorse');
        if (horseResetBtn) {
            horseResetBtn.addEventListener('click', () => this.handleHorseReset());
        }

        // Horse - Submit results
        const submitHorseBtn = document.getElementById('bulkLogSubmitHorse');
        if (submitHorseBtn) {
            submitHorseBtn.addEventListener('click', () => this.handleHorseSubmit());
        }

        // Ladder - Score buttons (0-3)
        for (let score = 0; score <= 3; score++) {
            const btn = document.getElementById(`btnLadder${score}`);
            if (btn) {
                btn.addEventListener('click', () => this.handleLadderScore(score));
            }
        }

        // Ladder - Next Player button
        const ladderNextPlayerBtn = document.getElementById('btnNextPlayerLadder');
        if (ladderNextPlayerBtn) {
            ladderNextPlayerBtn.addEventListener('click', () => this.handleLadderNextPlayer());
        }

        // Ladder - Reset button
        const ladderResetBtn = document.getElementById('bulkLogResetGameLadder');
        if (ladderResetBtn) {
            ladderResetBtn.addEventListener('click', () => this.handleLadderReset());
        }

        // Ladder - Submit results
        const submitLadderBtn = document.getElementById('bulkLogSubmitLadder');
        if (submitLadderBtn) {
            submitLadderBtn.addEventListener('click', () => this.handleLadderSubmit());
        }

        // Par Game - Score buttons (1-15)
        for (let score = 1; score <= 15; score++) {
            const btn = document.getElementById(`btnPar${score}`);
            if (btn) {
                btn.addEventListener('click', () => this.handleParScore(score));
            }
        }

        // Par Game - Next Hole button
        const nextHoleBtn = document.getElementById('btnNextHole');
        if (nextHoleBtn) {
            nextHoleBtn.addEventListener('click', () => this.handleParNextHole());
        }

        // Par Game - Reset button
        const parResetBtn = document.getElementById('bulkLogResetGamePar');
        if (parResetBtn) {
            parResetBtn.addEventListener('click', () => this.handleParReset());
        }

        // Par Game - Submit results
        const submitParBtn = document.getElementById('bulkLogSubmitPar');
        if (submitParBtn) {
            submitParBtn.addEventListener('click', () => this.handleParSubmit());
        }

        // Perfect 10 - Distance selector buttons
        // Initialize Perfect 10 distance slider
        let p10SelectedDist = 20;
        this.initDistanceSlider('p10Slider', (dist) => {
            p10SelectedDist = dist;
            const label = document.getElementById('p10DistLabel');
            const hidden = document.getElementById('p10DistanceValue');
            if (label) label.textContent = dist;
            if (hidden) hidden.value = dist;
        }, 20);
        const p10ConfirmBtn = document.getElementById('p10ConfirmDistance');
        if (p10ConfirmBtn) {
            p10ConfirmBtn.addEventListener('click', () => {
                this.handlePerfect10SelectDistance(p10SelectedDist);
            });
        }

        // Perfect 10 - Score buttons (0-10)
        for (let score = 0; score <= 10; score++) {
            const btn = document.getElementById(`btnPerfect10_${score}`);
            if (btn) {
                btn.addEventListener('click', () => this.handlePerfect10Score(score));
            }
        }

        // Perfect 10 - Next Player button
        const perfect10NextPlayerBtn = document.getElementById('btnNextPlayerPerfect10');
        if (perfect10NextPlayerBtn) {
            perfect10NextPlayerBtn.addEventListener('click', () => this.handlePerfect10NextPlayer());
        }

        // Perfect 10 - Reset button
        const perfect10ResetBtn = document.getElementById('bulkLogResetGamePerfect10');
        if (perfect10ResetBtn) {
            perfect10ResetBtn.addEventListener('click', () => this.handlePerfect10Reset());
        }

        // Perfect 10 - Submit results
        const submitPerfect10Btn = document.getElementById('bulkLogSubmitPerfect10');
        if (submitPerfect10Btn) {
            submitPerfect10Btn.addEventListener('click', () => this.handlePerfect10Submit());
        }

        // Points Poker - Start timer
        const startPokerTimerBtn = document.getElementById('btnStartPokerTimer');
        if (startPokerTimerBtn) {
            startPokerTimerBtn.addEventListener('click', () => this.handlePokerStartTimer());
        }

        // Points Poker - Distance buttons
        const pokerDistances = ['Inside', '20', '30', '40'];
        pokerDistances.forEach(dist => {
            const btn = document.getElementById(`btnPoker${dist}`);
            if (btn) {
                btn.addEventListener('click', () => this.handlePokerShot(dist.toLowerCase()));
            }
        });

        // Points Poker - Finish button
        const pokerFinishBtn = document.getElementById('btnPokerFinish');
        if (pokerFinishBtn) {
            pokerFinishBtn.addEventListener('click', () => this.handlePokerFinish());
        }

        // Points Poker - Next Player button
        const pokerNextPlayerBtn = document.getElementById('btnNextPlayerPoker');
        if (pokerNextPlayerBtn) {
            pokerNextPlayerBtn.addEventListener('click', () => this.handlePokerNextPlayer());
        }

        // Points Poker - Reset button
        const pokerResetBtn = document.getElementById('bulkLogResetGamePoker');
        if (pokerResetBtn) {
            pokerResetBtn.addEventListener('click', () => this.handlePokerReset());
        }

        // Points Poker - Submit results
        const submitPokerBtn = document.getElementById('bulkLogSubmitPoker');
        if (submitPokerBtn) {
            submitPokerBtn.addEventListener('click', () => this.handlePokerSubmit());
        }

        // Putt 100 - Score buttons (dynamic based on game type)
        // Check if we're in a Putt 100 game
        if (this.state.putt100State) {
            const gameConfigs = {
                'putt_100_by_10': { maxScore: 10 },
                'putt_100_by_5': { maxScore: 5 },
                'putt_100_by_2': { maxScore: 2 }
            };
            const config = gameConfigs[this.state.putt100State.gameId];
            if (config) {
                for (let score = 0; score <= config.maxScore; score++) {
                    const btn = document.getElementById(`btnPutt100_${score}`);
                    if (btn) {
                        btn.addEventListener('click', () => this.handlePutt100Score(score));
                    }
                }
            }

            // Putt 100 - Distance slider
            this.initDistanceSlider('putt100Slider', (dist) => {
                this.state.putt100State.distance = dist;
                const hidden = document.getElementById('putt100Distance');
                if (hidden) hidden.value = dist;
            }, this.state.putt100State?.distance || 20);

            // Putt 100 - Tap a logged round to edit it
            document.querySelectorAll('[data-putt100-edit]').forEach(cell => {
                cell.addEventListener('click', () => {
                    const [pIdx, aIdx] = cell.getAttribute('data-putt100-edit').split(':').map(Number);
                    this.handlePutt100EditRound(pIdx, aIdx);
                });
            });

            // Putt 100 - Apply an edited round score
            document.querySelectorAll('[data-putt100-setscore]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.handlePutt100ApplyEdit(Number(btn.getAttribute('data-putt100-setscore')));
                });
            });

            // Putt 100 - Cancel edit
            const putt100CancelEdit = document.getElementById('putt100CancelEdit');
            if (putt100CancelEdit) {
                putt100CancelEdit.addEventListener('click', () => this.handlePutt100CancelEdit());
            }
        }

        // ---- Putting Tournament ----
        const tournamentDrawBtn = document.getElementById('tournamentDraw');
        if (tournamentDrawBtn) {
            const players = this.state.bulkLogPlayers
                .map(id => this.state.leaderboard.find(p => p.id === id))
                .filter(Boolean);
            tournamentDrawBtn.addEventListener('click', () => this.handleTournamentDraw(players));
        }

        document.querySelectorAll('[data-tt-target]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.state.tournamentTarget = Number(btn.getAttribute('data-tt-target'));
                this.updateBulkLogWizardUI();
            });
        });

        document.querySelectorAll('[data-tt-gf]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.state.tournamentGfReset = btn.getAttribute('data-tt-gf') === 'reset';
                this.updateBulkLogWizardUI();
            });
        });

        if (document.getElementById('tournamentSliderTrack')) {
            this.initDistanceSlider('tournamentSlider', (dist) => {
                this.state.tournamentDistance = dist;
                const hidden = document.getElementById('tournamentDistance');
                if (hidden) hidden.value = dist;
            }, this.state.tournamentDistance || 20);
        }

        document.querySelectorAll('[data-tt-putt]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.handleTournamentPutt(btn.getAttribute('data-tt-putt') === '1');
            });
        });

        const tournamentUndoBtn = document.getElementById('tournamentUndo');
        if (tournamentUndoBtn) {
            tournamentUndoBtn.addEventListener('click', () => this.handleTournamentUndo());
        }

        document.querySelectorAll('[data-tt-quick-toggle]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.state.tournamentQuickEntry = btn.getAttribute('data-tt-quick-toggle') === '1';
                this.updateBulkLogWizardUI();
            });
        });

        document.querySelectorAll('[data-tt-quick-submit]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.handleTournamentQuickSubmit(btn.getAttribute('data-tt-quick-submit'));
            });
        });

        const tournamentRefreshBtn = document.getElementById('tournamentRefresh');
        if (tournamentRefreshBtn) {
            tournamentRefreshBtn.addEventListener('click', () => this.refreshTournamentLive());
        }

        // Bracket view - tap any ready match to expand its own score-entry form
        document.querySelectorAll('[data-tt-bracket-toggle]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-tt-bracket-toggle');
                this.state.tournamentBracketQuickMatchId = (this.state.tournamentBracketQuickMatchId === id) ? null : id;
                this.updateBulkLogWizardUI();
            });
        });

        const tournamentResetBtn = document.getElementById('tournamentReset');
        if (tournamentResetBtn) {
            tournamentResetBtn.addEventListener('click', () => this.handleTournamentReset());
        }

        const tournamentSubmitBtn = document.getElementById('tournamentSubmit');
        if (tournamentSubmitBtn) {
            tournamentSubmitBtn.addEventListener('click', () => this.handleTournamentSubmit());
        }

        const tournamentBracketToggle = document.getElementById('tournamentBracketToggle');
        if (tournamentBracketToggle) {
            tournamentBracketToggle.addEventListener('click', () => {
                const t = this.state.tournamentState;
                const isLarge = (t?.participants?.length || 0) >= 16;
                const current = this.state.tournamentBracketExpanded ?? !isLarge;
                this.state.tournamentBracketExpanded = !current;
                this.updateBulkLogWizardUI();
            });
        }

        // Putt 100 - Reset button
        const putt100ResetBtn = document.getElementById('bulkLogResetGamePutt100');
        if (putt100ResetBtn) {
            putt100ResetBtn.addEventListener('click', () => this.handlePutt100Reset());
        }

        // Putt 100 - Submit results
        const submitPutt100Btn = document.getElementById('bulkLogSubmitPutt100');
        if (submitPutt100Btn) {
            submitPutt100Btn.addEventListener('click', () => this.handlePutt100Submit());
        }

        // Joe's Monday Night - Made/Missed buttons
        const joesMadeBtn = document.getElementById('btnJoesMade');
        if (joesMadeBtn) {
            joesMadeBtn.addEventListener('click', () => this.handleJoesResult(true));
        }

        const joesMissedBtn = document.getElementById('btnJoesMissed');
        if (joesMissedBtn) {
            joesMissedBtn.addEventListener('click', () => this.handleJoesResult(false));
        }

        // Joe's Monday Night - Reset button
        const joesResetBtn = document.getElementById('bulkLogResetGameJoes');
        if (joesResetBtn) {
            joesResetBtn.addEventListener('click', () => this.handleJoesReset());
        }

        // Joe's Monday Night - Submit results
        const submitJoesBtn = document.getElementById('bulkLogSubmitJoes');
        if (submitJoesBtn) {
            submitJoesBtn.addEventListener('click', () => this.handleJoesSubmit());
        }

        // Around the World - Reset button
        const resetBtn = document.getElementById('bulkLogResetGame');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.handleAroundTheWorldReset());
        }

        // Around the World - Submit results
        const submitAroundWorldBtn = document.getElementById('bulkLogSubmitAroundWorld');
        if (submitAroundWorldBtn) {
            submitAroundWorldBtn.addEventListener('click', () => this.handleAroundTheWorldSubmit());
        }

        // Step 1: Player checkbox selection
        const playerCheckboxes = document.querySelectorAll('.bulk-player-checkbox');
        playerCheckboxes.forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                const playerId = e.target.value;
                if (e.target.checked) {
                    // Add player to selection
                    if (!this.state.bulkLogPlayers.includes(playerId)) {
                        this.state.bulkLogPlayers.push(playerId);
                    }
                } else {
                    // Remove player from selection
                    this.state.bulkLogPlayers = this.state.bulkLogPlayers.filter(id => id !== playerId);
                }


                // Update Next button state without re-rendering
                const nextBtn = document.getElementById('bulkLogNext');
                if (nextBtn) {
                    if (this.state.bulkLogPlayers.length > 0) {
                        nextBtn.disabled = false;
                        nextBtn.removeAttribute('disabled');
                    } else {
                        nextBtn.disabled = true;
                        nextBtn.setAttribute('disabled', 'disabled');
                    }
                } else {
                    console.error('❌ Next button not found!');
                }
            });
        });

        // Step 2: Activity tab switching
        const activityTabs = document.querySelectorAll('.bulk-activity-tab');
        activityTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const tabName = tab.dataset.bulkTab;
                this.state.bulkActivityTab = tabName;
                
                // Set activity type for session tab immediately
                if (tabName === 'session') {
                    this.state.bulkLogActivity = 'session';
                }
                // Clear selections when switching tabs
                if (tabName !== 'routine') {
                    this.state.bulkLogSessionDetails.routine = null;
                    this.state.bulkSelectedRoutine = null;
                }
                if (tabName !== 'game') {
                    this.state.bulkLogSessionDetails.game = null;
                    this.state.bulkSelectedGame = null;
                }

                this.updateBulkLogWizardUI();
            });
        });

        // Step 2: Routine selection (unified list with source badges)
        const routineItems = document.querySelectorAll('.routine-selection-item');
        routineItems.forEach(item => {
            item.addEventListener('click', () => {
                const routineId = item.dataset.routineId;
                const source = item.dataset.routineSource; // 'builtin', 'custom', 'community'

                if (source === 'community') {
                    const routine = this.state.communityRoutines.find(r => r.id === routineId);
                    this.state.bulkSelectedRoutine = routine;
                    this.state.bulkLogSessionDetails.routine = null;
                    this.state.bulkLogActivity = 'community-routine';
                } else if (source === 'custom') {
                    const routine = this.state.customRoutines.find(r => r.id === routineId);
                    this.state.bulkSelectedRoutine = routine;
                    this.state.bulkLogSessionDetails.routine = null;
                    this.state.bulkLogActivity = 'custom-routine';
                } else {
                    this.state.bulkLogSessionDetails.routine = routineId;
                    this.state.bulkSelectedRoutine = null;
                    this.state.bulkLogActivity = 'routine';
                }

                // Update visual selection
                routineItems.forEach(i => i.classList.remove('selected'));
                item.classList.add('selected');

                // Enable Next button
                const nextBtn = document.getElementById('bulkLogNext');
                if (nextBtn) {
                    nextBtn.disabled = false;
                    nextBtn.removeAttribute('disabled');
                }
            });
        });

        // Step 2: Game selection (unified list with source badges)
        const gameItems = document.querySelectorAll('.game-selection-item');
        gameItems.forEach(item => {
            item.addEventListener('click', () => {
                const gameId = item.dataset.gameId;
                const source = item.dataset.gameSource; // 'builtin', 'custom', 'community'

                if (source === 'community') {
                    const game = this.state.communityGames.find(g => g.id === gameId);
                    this.state.bulkSelectedGame = game;
                    this.state.bulkLogSessionDetails.game = null;
                    this.state.bulkLogActivity = 'community-game';
                } else if (source === 'custom') {
                    const game = this.state.customGames.find(g => g.id === gameId);
                    this.state.bulkSelectedGame = game;
                    this.state.bulkLogSessionDetails.game = null;
                    this.state.bulkLogActivity = 'custom-game';
                } else {
                    this.state.bulkLogSessionDetails.game = gameId;
                    this.state.bulkSelectedGame = null;
                    this.state.bulkLogActivity = 'game';
                }

                // Update visual selection
                gameItems.forEach(i => i.classList.remove('selected'));
                item.classList.add('selected');

                // Enable Next button
                const nextBtn = document.getElementById('bulkLogNext');
                if (nextBtn) {
                    nextBtn.disabled = false;
                    nextBtn.removeAttribute('disabled');
                }
            });
        });

        // Live score push: debounced listener on all score inputs
        if (this.state.liveSessionId && this.state.bulkLogStep === 3) {
            this._liveScoreDebounce = this._liveScoreDebounce || {};
            const pushScores = () => {
                // Read all current score inputs and push to live session
                const sessionMakes = document.querySelectorAll('.player-session-makes');
                const sessionAttempts = document.querySelectorAll('.player-session-attempts');
                const routineMakes = document.querySelectorAll('.player-routine-makes');
                const routineAttempts = document.querySelectorAll('.player-routine-attempts');
                const gameScores = document.querySelectorAll('.player-game-score');

                // Session scores
                sessionMakes.forEach((input, i) => {
                    const playerId = input.dataset.playerId;
                    const makes = parseInt(input.value) || 0;
                    const attempts = parseInt(sessionAttempts[i]?.value) || 0;
                    if (playerId && (makes > 0 || attempts > 0)) {
                        this.updateLiveScore(playerId, { makes, attempts });
                    }
                });

                // Game scores
                gameScores.forEach(input => {
                    const playerId = input.dataset.playerId;
                    const totalScore = parseInt(input.value) || 0;
                    if (playerId && totalScore > 0) {
                        this.updateLiveScore(playerId, { totalScore });
                    }
                });
            };

            // Attach to all score inputs with debounce
            document.querySelectorAll('.player-session-makes, .player-session-attempts, .player-game-score, .player-routine-makes, .player-routine-attempts').forEach(input => {
                input.addEventListener('input', () => {
                    clearTimeout(this._liveScorePushTimer);
                    this._liveScorePushTimer = setTimeout(pushScores, 1500);
                });
            });
        }
    },


    /**
     * Handle Next Button in Wizard
     */
    handleBulkLogNext() {
        // Don't go past step 3
        if (this.state.bulkLogStep >= 3) return;

        // From setup (step 1) → go straight to scoring (step 3), skip step 2
        // Activity is already selected on the setup page
        if (this.state.bulkLogStep === 1) {
            // Initialize bulkPlayerScores for session activity
            if (this.state.bulkLogActivity === 'session') {
                this.state.bulkPlayerScores = {};
                this.state.bulkLogPlayers.forEach(id => {
                    this.state.bulkPlayerScores[id] = { makes: 0, attempts: 0 };
                });
                this.state.bulkActivePlayer = this.state.bulkLogPlayers[0];
            }
            // Initialize routine drill-by-drill state
            if (this.state.bulkLogActivity === 'routine' || this.state.bulkLogActivity === 'custom-routine') {
                this.state.bulkRoutineDrillIdx = 0;
                this.state.bulkRoutineScores = null; // Will be initialized in render
                this.state.bulkActivePlayer = this.state.bulkLogPlayers[0];
            }
            // Initialize custom game ± scores
            if (this.state.bulkLogActivity === 'custom-game') {
                this.state.bulkCustomGameScores = {};
                this.state.bulkLogPlayers.forEach(id => {
                    this.state.bulkCustomGameScores[id] = { score: 0 };
                });
                this.state.bulkActivePlayer = this.state.bulkLogPlayers[0];
            }
            this.state.bulkLogStep = 3;
        } else {
            this.state.bulkLogStep++;
        }

        // Start live session when entering scoring step (step 3) with multiple players
        if (this.state.bulkLogStep === 3 && this.state.bulkLogPlayers.length > 1) {
            this.startLiveSession();
        }

        // Auto-start activity timer when entering scoring step
        if (this.state.bulkLogStep === 3) {
            this._bulkScoringStartTime = Date.now();
            this.state.bulkTimerSeconds = 0;
            this.bulkTimerStart();
        }

        this.render();
        this.scheduleWizardListeners();
    },


    /**
     * Adjust a player's score for current routine drill
     */
    handleBulkRoutineScoreAdjust(playerId, field, delta) {
        const drillIdx = this.state.bulkRoutineDrillIdx || 0;
        if (!this.state.bulkRoutineScores?.[playerId]?.[drillIdx]) return;
        const s = this.state.bulkRoutineScores[playerId][drillIdx];
        if (field === 'makes') {
            // Make: increment both makes AND attempts (every putt is an attempt)
            s.makes = Math.max(0, s.makes + delta);
            s.attempts = Math.max(s.makes, s.attempts + delta);
        } else {
            // Miss: increment attempts only
            s.attempts = Math.max(0, s.attempts + delta);
            if (s.attempts < s.makes) s.makes = s.attempts;
        }
        this.bulkTimerAutoStart();
        this.updateBulkLogWizardUI();
    },


    /**
     * Adjust a player's score in the scoreboard UI
     */
    handleBulkScoreAdjust(playerId, field, delta) {
        if (!this.state.bulkPlayerScores) this.state.bulkPlayerScores = {};
        if (!this.state.bulkPlayerScores[playerId]) {
            this.state.bulkPlayerScores[playerId] = { makes: 0, attempts: 0 };
        }
        const s = this.state.bulkPlayerScores[playerId];
        if (field === 'makes') {
            // Make: always increment both makes AND attempts
            s.makes = Math.max(0, s.makes + delta);
            s.attempts = Math.max(s.makes, s.attempts + delta);
        } else {
            // Miss: increment attempts only
            s.attempts = Math.max(0, s.attempts + delta);
            if (s.attempts < s.makes) s.makes = s.attempts;
        }
        // Lock slider once any scoring happens
        const strip = document.getElementById('bwSliderStrip');
        if (strip && (s.makes > 0 || s.attempts > 0)) {
            strip.classList.add('dist-slider-locked');
        }
        // Auto-start timer on first score
        this.bulkTimerAutoStart();
        this.updateBulkLogWizardUI();
    },


    /**
     * Bulk Timer: Auto-start on first putt
     */
    bulkTimerAutoStart() {
        if (!this.state.bulkTimerRunning && this.state.bulkTimerSeconds === 0) {
            this.bulkTimerStart();
        }
    },


    /**
     * Bulk Timer: Toggle pause/resume
     */
    bulkTimerToggle() {
        if (this.state.bulkTimerRunning) {
            this.bulkTimerPause();
        } else {
            this.bulkTimerStart();
        }
    },


    /**
     * Bulk Timer: Start/resume
     */
    bulkTimerStart() {
        this.state.bulkTimerRunning = true;
        this._bulkTimerStart = Date.now() - (this.state.bulkTimerSeconds * 1000);

        if (this._bulkTimerInterval) clearInterval(this._bulkTimerInterval);
        this._bulkTimerInterval = setInterval(() => {
            this.state.bulkTimerSeconds = Math.floor((Date.now() - this._bulkTimerStart) / 1000);
            const sec = this.state.bulkTimerSeconds;
            const str = `⏱️ ${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`;
            const timerBtn = document.getElementById('bwTimerToggle');
            if (timerBtn) {
                timerBtn.textContent = str;
                timerBtn.classList.add('running');
            }
        }, 1000);
    },


    /**
     * Bulk Timer: Pause
     */
    bulkTimerPause() {
        this.state.bulkTimerRunning = false;
        if (this._bulkTimerInterval) {
            clearInterval(this._bulkTimerInterval);
            this._bulkTimerInterval = null;
        }
        const timerBtn = document.getElementById('bwTimerToggle');
        if (timerBtn) timerBtn.classList.remove('running');
    },


    /**
     * Handle Submit in Wizard
     */
    async handleBulkLogSubmit() {
        try {
            // Show spinner overlay
            showSpinner('Saving activity...');
            
            if (this.state.bulkLogActivity === 'session') {
                await this.submitBulkSession();
            } else if (this.state.bulkLogActivity === 'routine' || this.state.bulkLogActivity === 'community-routine' || this.state.bulkLogActivity === 'custom-routine') {
                await this.submitBulkRoutine();
            } else if (this.state.bulkLogActivity === 'game' || this.state.bulkLogActivity === 'community-game' || this.state.bulkLogActivity === 'custom-game') {
                await this.submitBulkGame();
            }

            // Track bulk log stats for achievements
            await this.updateBulkLogStats();

            // Remove spinner
            removeSpinner();
            
            // End live session if active
            await this.endLiveSession();
            
            // Close wizard and show success
            this.closeBulkLogWizard();
            this.showCustomAlert('Activity logged successfully!', 'success');

            // Render after a short delay to let everything settle
            setTimeout(() => this.render(), 100);
        } catch (error) {
            // Remove spinner on error
            removeSpinner();
            
            // CRITICAL ERROR - Show detailed toast
            console.error('MULTIPLAYER ERROR:', error);
            this.showCustomAlert('Multiplayer error: ' + error.message + '. Check console for details.', 'error');
        }
    },


    /**
     * Track bulk log stats for achievements (team_player, generous_logger, coach, party_host)
     */
    async updateBulkLogStats() {
        try {
            const currentUser = userManager.getCurrentUser();
            if (!currentUser) return;
            
            const playersLoggedFor = (this.state.bulkLogPlayers || []).filter(id => id !== currentUser.id);
            
            // Only update if we logged for others
            if (playersLoggedFor.length === 0) return;
            
            // Get current stats or initialize
            const currentStats = currentUser.bulkLogStats || {
                uniquePlayersLogged: 0,
                totalLogsForOthers: 0,
                maxPlayersInSession: 0,
                playersLoggedSet: []
            };
            
            // Track unique players using a Set
            const existingPlayers = new Set(currentStats.playersLoggedSet || []);
            playersLoggedFor.forEach(id => existingPlayers.add(id));
            
            const totalPlayersInSession = this.state.bulkLogPlayers.length;
            
            const updatedStats = {
                uniquePlayersLogged: existingPlayers.size,
                totalLogsForOthers: (currentStats.totalLogsForOthers || 0) + playersLoggedFor.length,
                maxPlayersInSession: Math.max(currentStats.maxPlayersInSession || 0, totalPlayersInSession),
                playersLoggedSet: Array.from(existingPlayers)
            };
            
            // Save to Firestore
            await storageManager.updateUser(currentUser.id, { bulkLogStats: updatedStats });
            
            // Update local user object
            currentUser.bulkLogStats = updatedStats;
            
            console.log('📋 Bulk log stats updated:', updatedStats);
            
            // Check for bulk logging achievements
            const { achievementManager } = await import('./modules/achievements.js');
            if (achievementManager) {
                await achievementManager.checkBulkLogAchievements(updatedStats);
            }
        } catch (error) {
            console.error('Error updating bulk log stats:', error);
            // Don't throw - this is non-critical
        }
    },


    /**
     * Submit Bulk Session
     */
    async submitBulkSession() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            // IMPORTANT: Capture ALL form values BEFORE setting isSavingGame and rendering
            // because render() will destroy the form inputs!
            
            const playerIds = this.state.bulkLogPlayers;
            
            // Get distance from form
            const distance = parseInt(document.getElementById('bulkSessionDistance')?.value) || parseInt(this.state.bulkLogSessionDetails.distance) || 20;
            
            // Capture duration from bulk timer or auto-timer
            const durationMinutes = this.state.bulkTimerSeconds > 0
                ? Math.max(1, Math.ceil(this.state.bulkTimerSeconds / 60))
                : (this._bulkScoringStartTime
                    ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000))
                    : null);
            const duration = durationMinutes || null;

            // Read scores from state (new scoreboard UI) or fall back to DOM inputs
            const playerScores = [];
            if (this.state.bulkPlayerScores && Object.keys(this.state.bulkPlayerScores).length > 0) {
                // New scoreboard UI - read from state
                for (const playerId of playerIds) {
                    const s = this.state.bulkPlayerScores[playerId];
                    if (!s) continue;
                    const makes = s.makes || 0;
                    const attempts = s.attempts || 0;
                    if (attempts < 1) continue; // Skip players with no data
                    if (makes > attempts) {
                        throw new Error('Makes cannot exceed attempts');
                    }
                    playerScores.push({ playerId, makes, attempts });
                }
            } else {
                // Legacy DOM inputs fallback
                const makesInputs = document.querySelectorAll('.player-session-makes');
                const attemptsInputs = document.querySelectorAll('.player-session-attempts');
                for (let i = 0; i < makesInputs.length; i++) {
                    const playerId = makesInputs[i].dataset.playerId;
                    const makes = parseInt(makesInputs[i].value);
                    const attempts = parseInt(attemptsInputs[i].value);
                    if (!makesInputs[i].value || isNaN(makes) || makes < 0) {
                        throw new Error('Please enter valid makes for all players');
                    }
                    if (!attemptsInputs[i].value || isNaN(attempts) || attempts < 1) {
                        throw new Error('Please enter valid attempts for all players');
                    }
                    if (makes > attempts) {
                        throw new Error('Makes cannot exceed attempts');
                    }
                    playerScores.push({ playerId, makes, attempts });
                }
            }

            if (playerScores.length === 0) {
                throw new Error('Please enter scores for at least one player');
            }

            console.log('🔍 Player scores:', playerScores);

            // NOW we can set saving state and show spinner
            this.state.isSavingGame = true;
            showSpinner('Saving sessions...');

            // Use current date/time
            const now = new Date();

            if (!playerIds || playerIds.length === 0) {
                throw new Error('No players selected');
            }

            // Validate that all selected players are accepted friends (or self)
            const currentUserId = userManager.getCurrentUser()?.id;
            if (offlineQueueManager.checkOnline()) {
                for (const playerId of playerIds) {
                    if (playerId !== currentUserId) {
                        const isFriend = await storageManager.areFriends(currentUserId, playerId);
                        if (!isFriend) {
                            const player = this.state.leaderboard.find(p => p.id === playerId);
                            throw new Error(`Cannot log for ${player?.displayName || 'this player'} - they must be an accepted friend first`);
                        }
                    }
                }
            }

        // Clear auto-timer
        this._bulkScoringStartTime = null;

        // Store details for later use
        const details = {
            distance: distance,
            date: getLocalDateString(now),
            time: now.toTimeString().slice(0, 5)
        };

        // Check if offline - save all sessions locally
        if (!offlineQueueManager.checkOnline()) {
            const { calculateSessionPoints } = await import('./utils/calculations.js');
            
            for (const playerScore of playerScores) {
                const { playerId, makes, attempts } = playerScore;
                const { points, percentage } = calculateSessionPoints(makes, attempts, details.distance);
                
                // Get player name from leaderboard or friends list
                const player = this.state.leaderboard?.find(p => p.id === playerId) || 
                               this.state.friends?.find(f => f.id === playerId);
                const playerName = player?.displayName || 'Unknown';
                
                const bulkSessionData = {
                    type: 'bulk_session',
                    playerId: playerId,
                    playerName: playerName,
                    loggedById: currentUserId,
                    loggedByName: userManager.getCurrentUser()?.displayName,
                    distance: details.distance,
                    makes: makes,
                    attempts: attempts,
                    percentage: percentage,
                    points: points,
                    date: details.date,
                    time: details.time || '12:00',
                    duration: duration,
                };
                offlineQueueManager.addToQueue('bulk_session', bulkSessionData);
            }
            
            this.state.isSavingGame = false;
            this.showToast({
                type: 'warning',
                title: '📵 Offline Mode',
                message: `${playerScores.length} session(s) saved locally. Will sync when online.`,
                duration: 5000
            });
            return;
        }

        // Import calculation function
        const { calculateSessionPoints } = await import('./utils/calculations.js');

        // Import weather service
        let weatherService = null;
        try {
            const weatherModule = await import('./modules/weather.js');
            weatherService = weatherModule.weatherService;
        } catch (error) {
            console.warn('Weather service not available:', error);
        }

        // Create session for each player with their individual scores
        for (const playerScore of playerScores) {
            const { playerId, makes, attempts } = playerScore;

            // Calculate points and percentage
            const { points, percentage } = calculateSessionPoints(makes, attempts, details.distance);
            console.warn('Calculated points:', points, 'for makes:', makes, 'attempts:', attempts, 'distance:', details.distance);

            // Fetch weather data for this player if enabled
            let weatherData = null;
            if (weatherService) {
                try {
                    const player = await storageManager.getUser(playerId);
                    if (player?.weatherEnabled && player?.location?.zipCode) {
                        weatherData = await weatherService.getWeatherByZipCode(
                            player.location.zipCode,
                            player.location.country || 'us'
                        );
                    }
                } catch (error) {
                    // Silently fail - weather is optional
                }
            }

            const sessionData = {
                distance: details.distance,
                makes: makes,
                attempts: attempts,
                percentage: percentage,
                points: points,
                date: details.date,
                timestamp: now.toISOString(),
                duration: duration,
                weather: weatherData
            };

            // If logging for self, save directly; otherwise save to BOTH accounts
            if (playerId === currentUserId) {
                // Save to own account - you get points!
                await userManager.addSession(sessionData);

                // Award Season XP for bulk session logged for self
                // (was previously missing — caused activitiesCompleted drift)
                await this.awardSeasonXp('practiceSession');

                // Update challenges for current user using the sessionData we just created
                console.warn('=== BULK SESSION CHALLENGE UPDATE ===');
                console.warn('Session points:', sessionData.points);
                console.warn('H2H count:', this.state.h2hChallenges?.length || 0);
                console.warn('Friend challenges count:', this.state.challenges?.length || 0);
                
                try {
                    await this.updateActiveH2HChallenges(sessionData);
                    await this.updateActiveFriendChallenges(sessionData);
                    // Reload social data to refresh challenge scores in UI
                    await this.loadSocialData();
                    console.warn('=== CHALLENGE UPDATE COMPLETE ===');
                } catch (chalErr) {
                    console.error('Challenge update error:', chalErr);
                }
            } else {
                const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                console.log(`🔍 Attempting to save for TWO users:`, {
                    currentUserId,
                    playerId,
                    sessionId
                });

                // Save to YOUR account (for your records, excluded from stats)
                const yourRecord = {
                    id: sessionId,
                    userId: currentUserId,
                    forUserId: playerId,
                    forUserName: (await storageManager.getUser(playerId))?.displayName || 'User',
                    ...sessionData,
                    loggedBy: currentUserId,
                    loggedByName: userManager.getCurrentUser().displayName,
                    excludeFromStats: true // Don't count in YOUR stats
                };

                await storageManager.set(`users/${currentUserId}/sessions`, sessionId, yourRecord);

                // Log for them via the shared function — handles pending/immediate,
                // stats, XP, and achievements consistently with Path A
                await this.addSessionForUser(playerId, sessionData, this.state.groupScorerRequireApproval);
            }
        }

        // Track multiplayer participation
        if (currentUserId && playerIds.length > 0) {
            // Reload user first to get updated points from addSession
            await userManager.reloadCurrentUser();
            const currentUser = userManager.getCurrentUser();

            if (!currentUser.communityStats) currentUser.communityStats = {};

            // Count sessions logged for others vs self
            let loggedForOthers = 0;
            let loggedForSelf = false;

            for (const playerId of playerIds) {
                if (playerId !== currentUserId) {
                    loggedForOthers++;
                } else {
                    loggedForSelf = true;
                }
            }

            // Update counters
            if (loggedForOthers > 0) {
                currentUser.communityStats.sessionsLoggedForOthers =
                    (currentUser.communityStats.sessionsLoggedForOthers || 0) + loggedForOthers;
            }

            if (loggedForSelf && playerIds.length > 1) {
                // Logged for self in multiplayer context
                currentUser.communityStats.multiplayerSessions =
                    (currentUser.communityStats.multiplayerSessions || 0) + 1;
            }

            // Save community stats
            await storageManager.saveUser(currentUser);
            userManager.currentUser = currentUser;

            console.log('👥 Multiplayer tracked:', {
                loggedForOthers,
                loggedForSelf,
                totalLoggedForOthers: currentUser.communityStats.sessionsLoggedForOthers,
                totalMultiplayer: currentUser.communityStats.multiplayerSessions
            });
        }

        // Reload user to get updated stats
        await userManager.reloadCurrentUser();
        await userManager.loadSessions(); // Reload sessions to get fresh data
        await this.loadRecentPractice();
        await this.loadLeaderboard();

        // Check weekly challenge completion
        try {
            const latestSession = userManager.sessions[0];
            if (latestSession) {
                await challengeManager.checkChallengeCompletion(latestSession);
                // Reload after challenge check to get points
                await userManager.reloadCurrentUser();
            }
        } catch (error) {
            console.error('Challenge check failed:', error);
        }

        // Check achievements (wrapped in try-catch to prevent freezing)
        // NOTE: Disabled splash for multiplayer to prevent undefined achievement issues
        try {
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
            // Don't show splash for multiplayer - just let achievements unlock silently
        } catch (error) {
            console.error('Achievement check failed:', error);
            // Continue anyway - achievements not critical
        }

        // Reload user after achievements
        await userManager.reloadCurrentUser();
        
        // Reset saving state
        this.state.isSavingGame = false;
        removeSpinner();

        } catch (error) {
            console.error('❌❌❌ ERROR in submitBulkSession ❌❌❌');
            console.error('Error message:', error.message);
            console.error('Error stack:', error.stack);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            throw error; // Re-throw to trigger alert
        }
    },


    /**
     * Submit Bulk Routine
     */
    async submitBulkRoutine() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            const playerIds = this.state.bulkLogPlayers;
            const currentUserId = userManager.getCurrentUser()?.id;

            // Get routine from built-in, community, or custom
            let routine;
            if (this.state.bulkLogActivity === 'routine') {
                routine = SUGGESTED_ROUTINES.find(r => r.id === this.state.bulkLogSessionDetails.routine);
            } else {
                // Custom or community routine
                routine = this.state.bulkSelectedRoutine;
            }

            if (!routine) {
                throw new Error('Routine not found');
            }

            const routineId = routine.id;
            const routineName = routine.name;

            // IMPORTANT: Capture ALL form values BEFORE setting isSavingGame and rendering
            // because render() will destroy the form inputs!
            
            // Use current date/time
            const now = new Date();
            const date = getLocalDateString(now);
            const time = now.toTimeString().slice(0, 5);
            
            // Capture duration from bulk timer or auto-timer
            const durationMinutes = this.state.bulkTimerSeconds > 0
                ? Math.max(1, Math.ceil(this.state.bulkTimerSeconds / 60))
                : (this._bulkScoringStartTime
                    ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000))
                    : (parseInt(routine.duration) || 30));
            const duration = durationMinutes;

            // Capture disc and notes from step 3

            // Read drill scores from state (new scoreboard UI) or fall back to DOM inputs
            const capturedDrillScores = [];
            if (this.state.bulkRoutineScores && Object.keys(this.state.bulkRoutineScores).length > 0) {
                // New drill-by-drill scoreboard — read from state
                for (const playerId of playerIds) {
                    const drillArr = this.state.bulkRoutineScores[playerId];
                    if (!drillArr) continue;
                    drillArr.forEach((s, drillIdx) => {
                        capturedDrillScores.push({
                            playerId,
                            drillIdx,
                            makes: s.makes,
                            attempts: s.attempts || routine.drills[drillIdx]?.attempts || 10,
                            maxAttempts: routine.drills[drillIdx]?.attempts || 10
                        });
                    });
                }
            } else {
                // Legacy DOM inputs fallback
                const drillInputs = document.querySelectorAll('.drill-makes');
                for (const input of drillInputs) {
                    const score = parseInt(input.value);
                    const drillIdx = parseInt(input.dataset.drillIdx);
                    const playerId = input.dataset.playerId;
                    const maxAttempts = routine.drills[drillIdx]?.attempts || 10;
                    if (!input.value || isNaN(score) || score < 0) {
                        throw new Error('Please enter valid drill scores for all players');
                    }
                    if (score > maxAttempts) {
                        throw new Error(`Drill score cannot exceed ${maxAttempts} attempts`);
                    }
                    capturedDrillScores.push({ playerId, drillIdx, makes: score, maxAttempts });
                }
            }

            if (capturedDrillScores.length === 0) {
                throw new Error('Please enter scores for at least one drill');
            }

            // NOW we can set saving state and show spinner
            this.state.isSavingGame = true;
            showSpinner('Saving routines...');

            // Clear auto-timer
            this._bulkScoringStartTime = null;

            // Validate that all selected players are accepted friends (or self)
            if (offlineQueueManager.checkOnline()) {
                for (const playerId of playerIds) {
                    if (playerId !== currentUserId) {
                        const isFriend = await storageManager.areFriends(currentUserId, playerId);
                        if (!isFriend) {
                            const player = this.state.leaderboard.find(p => p.id === playerId);
                            throw new Error(`Cannot log for ${player?.displayName || 'this player'} - they must be an accepted friend first`);
                        }
                    }
                }
            }

        // Group drill scores by player (using captured data)
        const playerDrillScores = {};

        capturedDrillScores.forEach((data) => {
            const { playerId, drillIdx, makes, attempts } = data;

            if (!playerDrillScores[playerId]) {
                playerDrillScores[playerId] = [];
            }

            playerDrillScores[playerId][drillIdx] = {
                makes: makes,
                attempts: attempts || routine.drills[drillIdx].attempts,
                distance: routine.drills[drillIdx].distance || 20 // Include distance for points calculation
            };
        });

        // Check if offline - save all routines locally
        if (!offlineQueueManager.checkOnline()) {
            for (const playerId of Object.keys(playerDrillScores)) {
                const drillScores = playerDrillScores[playerId];
                const bulkRoutineData = {
                    type: 'bulk_routine',
                    playerId: playerId,
                    routineId: routineId,
                    routineName: routineName,
                    drillScores: drillScores,
                    date: date,
                    time: time,
                    duration: duration,
                };
                offlineQueueManager.addToQueue('bulk_routine', bulkRoutineData);
            }
            
            this.showToast({
                type: 'warning',
                title: '📵 Offline Mode',
                message: `${Object.keys(playerDrillScores).length} routine(s) saved locally. Will sync when online.`,
                duration: 5000
            });
            return;
        }

        // Import weather service
        let weatherService = null;
        try {
            const weatherModule = await import('./modules/weather.js');
            weatherService = weatherModule.weatherService;
        } catch (error) {
            console.warn('Weather service not available:', error);
        }

        // Create routine completion for each player with their individual scores
        // (currentUserId already declared above during friend validation)

        for (const playerId of playerIds) {
            const timestamp = new Date(`${date}T${time}`).toISOString();

            // Fetch weather data for this player if enabled
            let weatherData = null;
            if (weatherService) {
                try {
                    const player = await storageManager.getUser(playerId);
                    if (player?.weatherEnabled && player?.location?.zipCode) {
                        weatherData = await weatherService.getWeatherByZipCode(
                            player.location.zipCode,
                            player.location.country || 'us'
                        );
                    }
                } catch (error) {
                    // Silently fail - weather is optional
                }
            }

            const drillScoresForPlayer = playerDrillScores[playerId];
            const _totalMakes = drillScoresForPlayer?.reduce((s, d) => s + (d.makes || 0), 0) || 0;
            const _totalAttempts = drillScoresForPlayer?.reduce((s, d) => s + (d.attempts || 0), 0) || 0;
            const routineData = {
                routineId: routineId,
                routineName: routineName,
                date: date,
                timestamp: timestamp,
                endTime: timestamp, // Add endTime for Firestore ordering
                duration: duration,
                drillScores: drillScoresForPlayer,
                totalStats: {
                    totalMakes: _totalMakes,
                    totalAttempts: _totalAttempts,
                    overallPercentage: _totalAttempts > 0 ? Math.round((_totalMakes / _totalAttempts) * 1000) / 10 : 0,
                    totalDrills: drillScoresForPlayer?.length || 0
                },
                weather: weatherData
            };


            // If logging for self, save directly; otherwise save to BOTH accounts
            if (playerId === currentUserId) {
                // Save to own account - you get points!
                console.log(`💾 Saving YOUR routine:`, {
                    playerId,
                    currentUserId,
                    routineName,
                    drillScores: routineData.drillScores,
                    path: `users/${playerId}/routineCompletions`
                });

                const beforePoints = (await storageManager.getUser(currentUserId))?.totalPoints || 0;

                const routineCompletionId = await storageManager.addRoutineCompletion({
                    userId: playerId,
                    ...routineData
                });

                // Award Season XP for bulk routine logged for self
                // (was previously missing — caused activitiesCompleted drift)
                await this.awardSeasonXp('completeRoutine');

                const afterPoints = (await storageManager.getUser(currentUserId))?.totalPoints || 0;
                const pointsEarned = afterPoints - beforePoints;
                
                // Update challenges for current user
                console.warn('=== BULK ROUTINE CHALLENGE UPDATE ===');
                console.warn('Routine points earned:', pointsEarned);
                await userManager.reloadCurrentUser();
                
                // Create a session-like object for challenge tracking
                const routineAsSession = {
                    id: routineCompletionId, // Use actual routine completion ID
                    date: date,
                    points: pointsEarned,
                    makes: routineData.drillScores.reduce((sum, d) => sum + (d.makes || 0), 0),
                    attempts: routineData.drillScores.reduce((sum, d) => sum + (d.attempts || 0), 0)
                };
                
                console.warn('H2H count:', this.state.h2hChallenges?.length || 0);
                console.warn('Friend challenges count:', this.state.challenges?.length || 0);
                try {
                    await this.updateActiveH2HChallenges(routineAsSession);
                    await this.updateActiveFriendChallenges(routineAsSession);
                    
                    // Check weekly/daily challenge completion for routines
                    const totalMakesFromDrills = routineData.drillScores.reduce((sum, d) => sum + (d.makes || 0), 0);
                    const totalAttemptsFromDrills = routineData.drillScores.reduce((sum, d) => sum + (d.attempts || 0), 0);
                    const avgDistance = routineData.drillScores.reduce((sum, d) => sum + (d.distance || 20), 0) / routineData.drillScores.length;
                    
                    const routineForChallenge = {
                        makes: totalMakesFromDrills,
                        attempts: totalAttemptsFromDrills,
                        percentage: totalAttemptsFromDrills > 0 ? (totalMakesFromDrills / totalAttemptsFromDrills * 100) : 0,
                        distance: avgDistance,
                        points: pointsEarned,
                        totalStats: {
                            totalMakes: totalMakesFromDrills,
                            totalAttempts: totalAttemptsFromDrills
                        }
                    };
                    await challengeManager.checkChallengeCompletion(routineForChallenge, 'routine');
                    console.warn('✅ Weekly challenge checked for routine');
                    
                    // Check DAILY challenge progress for routines
                    try {
                        const dailyResult = await insightsManager.checkDailyChallengeProgress({
                            distance: avgDistance,
                            makes: totalMakesFromDrills,
                            attempts: totalAttemptsFromDrills,
                            percentage: totalAttemptsFromDrills > 0 ? (totalMakesFromDrills / totalAttemptsFromDrills * 100) : 0,
                            drillScores: routineData.drillScores
                        }, 'routine');

                        if (dailyResult?.completed) {
                            this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                            this.showCustomAlert(`🎯 Daily Challenge Complete! +${dailyResult.reward} points!`, 'success');
                            await this.awardSeasonXp('dailyChallenge');
                        } else {
                            this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                        }
                        console.warn('✅ Daily challenge checked for routine');
                    } catch (dailyErr) {
                        console.error('Daily challenge error for routine:', dailyErr);
                    }
                    
                    // Reload social data to refresh challenge scores in UI
                    await this.loadSocialData();
                    console.warn('=== ROUTINE CHALLENGE UPDATE COMPLETE ===');
                } catch (chalErr) {
                    console.error('Challenge update error:', chalErr);
                }
            } else {
                const completionId = `${routineId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                console.log(`🔍 Dual-saving routine for ${playerId}:`, {
                    currentUserId,
                    playerId,
                    completionId
                });

                // Save to YOUR account (for your records, excluded from stats)
                const yourRecord = {
                    id: completionId,
                    userId: currentUserId,
                    forUserId: playerId,
                    forUserName: (await storageManager.getUser(playerId))?.displayName || 'User',
                    ...routineData,
                    loggedBy: currentUserId,
                    loggedByName: userManager.getCurrentUser().displayName,
                    excludeFromStats: true
                };

                await storageManager.set(`users/${currentUserId}/routineCompletions`, completionId, yourRecord);

                // Log for them via the shared function — handles pending/immediate,
                // stats, XP, and achievements consistently with Path A
                await this.addRoutineForUser(playerId, routineId, drillScoresForPlayer, duration, this.state.groupScorerRequireApproval);
            }
        }

        // Track multiplayer participation
        if (currentUserId && playerIds.length > 0) {
            // Reload user first to get updated points from addRoutineCompletion
            await userManager.reloadCurrentUser();
            const currentUser = userManager.getCurrentUser();

            if (!currentUser.communityStats) currentUser.communityStats = {};

            let loggedForOthers = 0;
            let loggedForSelf = false;

            for (const playerId of playerIds) {
                if (playerId !== currentUserId) {
                    loggedForOthers++;
                } else {
                    loggedForSelf = true;
                }
            }

            if (loggedForOthers > 0) {
                currentUser.communityStats.sessionsLoggedForOthers =
                    (currentUser.communityStats.sessionsLoggedForOthers || 0) + loggedForOthers;
            }

            if (loggedForSelf && playerIds.length > 1) {
                currentUser.communityStats.multiplayerSessions =
                    (currentUser.communityStats.multiplayerSessions || 0) + 1;
            }

            console.log('👥 Multiplayer tracked:', {
                loggedForOthers,
                loggedForSelf,
                totalLoggedForOthers: currentUser.communityStats.sessionsLoggedForOthers,
                totalMultiplayer: currentUser.communityStats.multiplayerSessions
            });

            await storageManager.saveUser(currentUser);
            userManager.currentUser = currentUser;
        }

        // Reload user to get updated stats
        await userManager.reloadCurrentUser();
        await this.loadRecentPractice();
        await this.loadLeaderboard();

        // Check achievements (wrapped in try-catch to prevent freezing)
        // NOTE: Disabled splash for multiplayer to prevent undefined achievement issues
        try {
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
            // Don't show splash for multiplayer - just let achievements unlock silently
        } catch (error) {
            console.error('Achievement check failed:', error);
            // Continue anyway - achievements not critical
        }

        // Reload user after achievements
        await userManager.reloadCurrentUser();
        
        // Reset saving state
        this.state.isSavingGame = false;
        removeSpinner();
        } catch (error) {
            console.error('Error in submitBulkRoutine:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            throw error; // Re-throw so handleBulkLogSubmit shows error
        }
    },


    /**
     * Submit Bulk Game
     */
    async submitBulkGame() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving games...');

            const playerIds = this.state.bulkLogPlayers;

            // Validate that all selected players are accepted friends (or self)
            // Skip this check when offline - friends were validated when selected
            const currentUserId = userManager.getCurrentUser()?.id;
            if (offlineQueueManager.checkOnline()) {
                for (const playerId of playerIds) {
                    if (playerId !== currentUserId) {
                        const isFriend = await storageManager.areFriends(currentUserId, playerId);
                        if (!isFriend) {
                            const player = this.state.leaderboard.find(p => p.id === playerId);
                            this.state.isSavingGame = false;
                            this.showCustomAlert(`Cannot log for ${player?.displayName || 'this player'} - they must be an accepted friend first`, 'error');
                            return;
                        }
                    }
                }
            }

            // Get game from built-in, community, or custom
            let game;
            if (this.state.bulkLogActivity === 'game') {
                game = PUTTING_GAMES.find(g => g.id === this.state.bulkLogSessionDetails.game);
            } else {
                // Custom or community game
                game = this.state.bulkSelectedGame;
            }

            if (!game) {
                this.state.isSavingGame = false;
                this.showCustomAlert('Game not found', 'error');
                return;
            }

            const gameId = game.id;
            const gameName = game.name;

            // Use current date/time
            const now = new Date();
            const date = getLocalDateString(now);
            const time = now.toTimeString().slice(0, 5);

            // Capture duration from bulk timer or auto-timer
            const durationMinutes = this.state.bulkTimerSeconds > 0
                ? Math.max(1, Math.ceil(this.state.bulkTimerSeconds / 60))
                : (this._bulkScoringStartTime
                    ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000))
                    : null);
            const duration = durationMinutes || null;

            // Capture disc and notes from step 3

            // Clear auto-timer
            this._bulkScoringStartTime = null;

            // Get all player scores - from state (custom game ±) or DOM inputs
            const scoreInputs = document.querySelectorAll('.player-game-score');

            if (this.state.bulkCustomGameScores && Object.keys(this.state.bulkCustomGameScores).length > 0 && scoreInputs.length === 0) {
                // Custom game ± scoreboard — scores already in state, validate
                for (const playerId of playerIds) {
                    const s = this.state.bulkCustomGameScores[playerId];
                    if (!s || s.score < 0) {
                        this.state.isSavingGame = false;
                        this.showCustomAlert('Please enter a valid score for all players', 'error');
                        return;
                    }
                }
            } else {
                // Legacy DOM inputs - validate
                for (const input of scoreInputs) {
                    const score = parseInt(input.value);
                    if (!input.value || isNaN(score) || score < 0) {
                        this.state.isSavingGame = false;
                        this.showCustomAlert('Please enter a valid score for all players', 'error');
                        return;
                    }
                }
            }

            // Build unified score entries from state or DOM
            const playerScoreEntries = [];
            if (this.state.bulkCustomGameScores && Object.keys(this.state.bulkCustomGameScores).length > 0 && scoreInputs.length === 0) {
                for (const playerId of playerIds) {
                    const s = this.state.bulkCustomGameScores[playerId];
                    playerScoreEntries.push({ playerId, score: s?.score || 0 });
                }
            } else {
                for (const input of scoreInputs) {
                    playerScoreEntries.push({ playerId: input.dataset.playerId, score: parseInt(input.value), playerIdx: input.dataset.playerIdx });
                }
            }

            // Check if offline - save all games locally
            if (!offlineQueueManager.checkOnline()) {
                for (const entry of playerScoreEntries) {
                    
                    const bulkGameData = {
                        type: 'bulk_game',
                        playerId: entry.playerId,
                        gameId: gameId,
                        gameName: gameName,
                        score: entry.score,
                        date: date,
                        time: time,
                        duration: duration,
                        playerCount: playerIds.length
                    };
                    offlineQueueManager.addToQueue('bulk_game', bulkGameData);
                }
                
                this.state.isSavingGame = false;
                this.showToast({
                    type: 'warning',
                    title: '📵 Offline Mode',
                    message: `${playerScoreEntries.length} game(s) saved locally. Will sync when online.`,
                    duration: 5000
                });
                return;
            }

            // Import weather service
            let weatherService = null;
            try {
                const weatherModule = await import('./modules/weather.js');
                weatherService = weatherModule.weatherService;
            } catch (error) {
                console.warn('Weather service not available:', error);
            }

            // Create game completion for each player with their individual score
            // (currentUserId already declared above during friend validation)

            if (!currentUserId) {
                throw new Error('No current user - please log in');
            }

            console.log('👥 Saving games for players:', {
                currentUserId,
                playerIds: playerScoreEntries.length,
                players: playerScoreEntries.map(e => ({
                    id: e.playerId,
                    isSelf: e.playerId === currentUserId
                }))
            });

            for (const entry of playerScoreEntries) {
                const playerId = entry.playerId;
                const score = entry.score;


                const timestamp = new Date(`${date}T${time}`).toISOString();

                // Fetch weather data for this player if enabled
                let weatherData = null;
                if (weatherService) {
                    try {
                        const player = await storageManager.getUser(playerId);
                        if (player?.weatherEnabled && player?.location?.zipCode) {
                            weatherData = await weatherService.getWeatherByZipCode(
                                player.location.zipCode,
                                player.location.country || 'us'
                            );
                        }
                    } catch (error) {
                        // Silently fail - weather is optional
                    }
                }

                // Calculate points using proper game scoring rules
                let totalPoints;
                let scoreData = {
                    score: score,
                    playerCount: playerIds.length
                };

                // Check if putt tracking is enabled and get values
                const puttTrackingEnabled = document.getElementById('enablePuttTracking')?.checked;
                const gameDistance = parseInt(document.getElementById('bulkGameDistance')?.value) || 20;
                
                if (puttTrackingEnabled) {
                    // Get player-specific makes/attempts
                    const playerIdx = entry.playerIdx;
                    const makesInput = document.querySelector(`.player-game-makes[data-player-idx="${playerIdx}"]`);
                    const attemptsInput = document.querySelector(`.player-game-attempts[data-player-idx="${playerIdx}"]`);
                    
                    const makes = parseInt(makesInput?.value) || 0;
                    const attempts = parseInt(attemptsInput?.value) || 0;
                    
                    if (makes > 0 && attempts > 0) {
                        scoreData.totalMakes = makes;
                        scoreData.totalAttempts = attempts;
                        scoreData.distance = gameDistance;
                        scoreData.percentage = (makes / attempts) * 100;
                        
                        console.log('📊 Putt tracking data captured:', {
                            playerId,
                            makes,
                            attempts,
                            distance: gameDistance,
                            percentage: scoreData.percentage.toFixed(1)
                        });
                    }
                }

                if (game.scoring) {
                    // Built-in game with specific scoring rules
                    
                    // Add scoring-specific data based on game type
                    if (game.scoring.type === 'points') {
                        // Just use score
                    } else if (game.scoring.type === 'elimination') {
                        // Would need to know if won - default to participation
                        scoreData.won = false;
                    } else if (game.scoring.type === 'percentage') {
                        // For Putt 100 games, score IS the percentage (or makes out of 100)
                        // If score is 0-100, treat as percentage directly
                        scoreData.percentage = score;
                    } else if (game.scoring.type === 'rotations') {
                        // For rotation games, need makes/attempts
                        scoreData.totalMakes = score;
                        scoreData.totalAttempts = 100; // Putt 100 has 100 attempts
                        scoreData.distance = 20; // Default distance
                    }

                    totalPoints = calculateGamePoints(game, scoreData);
                    console.log('🎮 Calculated points using game scoring:', {
                        gameId,
                        scoringType: game.scoring.type,
                        score,
                        scoreData,
                        totalPoints
                    });
                } else {
                    // Community/custom game - check for putt tracking data first
                    if (scoreData.totalMakes !== undefined && scoreData.totalAttempts > 0 && scoreData.distance) {
                        // Use session-equivalent point calculation
                        totalPoints = calculateGamePoints({ scoring: { type: 'percentage' } }, scoreData);
                        console.log('🎮 Calculated points using putt tracking (session-equivalent):', {
                            makes: scoreData.totalMakes,
                            attempts: scoreData.totalAttempts,
                            distance: scoreData.distance,
                            totalPoints
                        });
                    } else {
                        // Fallback to simple formula
                        const basePoints = 50 * playerIds.length;
                        const scoreBonus = Math.round(score * 0.1);
                        totalPoints = basePoints + scoreBonus;
                        console.log('🎮 Calculated points using default formula:', {
                            basePoints,
                            scoreBonus,
                            totalPoints
                        });
                    }
                }

                const gameData = {
                    gameId: gameId,
                    gameName: gameName,
                    date: date,
                    timestamp: timestamp,
                    endTime: timestamp,
                    score: score,
                    points: totalPoints,
                    playerCount: playerIds.length,
                    duration: duration,
                    weather: weatherData,
                    scoringType: game.scoring?.type || 'points',
                    scoreData: scoreData // Store for activity card display
                };

                console.log('💾 Saving game:', {
                    gameName,
                    score,
                    totalPoints,
                    scoringType: game.scoring?.type,
                    activityType: this.state.bulkLogActivity,
                    hasWeather: !!weatherData
                });

                // If logging for self, save directly; otherwise save to BOTH accounts
                if (playerId === currentUserId) {
                    // Save to own account - you get points!
                    console.log(`💾 Saving YOUR game:`, {
                        playerId,
                        currentUserId,
                        gameName,
                        score,
                        points: gameData.points,
                        path: `users/${playerId}/gameCompletions`
                    });

                    const beforePoints = (await storageManager.getUser(currentUserId))?.totalPoints || 0;

                    const gameCompletionId = await storageManager.addGameScore({
                        userId: playerId,
                        ...gameData
                    });

                    // Award Season XP for bulk game logged for self
                    // (was previously missing — caused activitiesCompleted drift)
                    await this.awardSeasonXp('playGame');

                    const afterPoints = (await storageManager.getUser(currentUserId))?.totalPoints || 0;
                    const pointsEarned = afterPoints - beforePoints;
                    
                    // Update challenges for current user
                    console.warn('=== BULK GAME CHALLENGE UPDATE ===');
                    console.warn('Game points earned:', pointsEarned);
                    await userManager.reloadCurrentUser();
                    
                    // Create a session-like object for challenge tracking
                    const gameAsSession = {
                        id: gameCompletionId, // Use actual game completion ID
                        date: date,
                        points: pointsEarned || gameData.points,
                        makes: score, // Use score as makes for tracking
                        attempts: score // Games don't have attempts, use score
                    };
                    
                    console.warn('H2H count:', this.state.h2hChallenges?.length || 0);
                    console.warn('Friend challenges count:', this.state.challenges?.length || 0);
                    try {
                        await this.updateActiveH2HChallenges(gameAsSession);
                        await this.updateActiveFriendChallenges(gameAsSession);
                        
                        // Check weekly/daily challenge completion for games
                        const gameForChallenge = {
                            makes: gameData.totalMakes || score,
                            attempts: gameData.totalAttempts || score,
                            percentage: gameData.percentage || (score > 0 ? score : 0),
                            distance: gameData.distance || 20,
                            points: pointsEarned || gameData.points,
                            totalMakes: gameData.totalMakes || score,
                            totalAttempts: gameData.totalAttempts || score
                        };
                        await challengeManager.checkChallengeCompletion(gameForChallenge, 'game');
                        console.warn('✅ Weekly challenge checked for game');
                        
                        // Check DAILY challenge progress for games
                        try {
                            const dailyResult = await insightsManager.checkDailyChallengeProgress({
                                distance: gameData.distance || 20,
                                makes: gameData.totalMakes || score,
                                attempts: gameData.totalAttempts || score,
                                percentage: gameData.percentage || (score > 0 ? score : 0)
                            }, 'game');

                            if (dailyResult?.completed) {
                                this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                                this.showCustomAlert(`🎯 Daily Challenge Complete! +${dailyResult.reward} points!`, 'success');
                                await this.awardSeasonXp('dailyChallenge');
                            } else {
                                this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                            }
                            console.warn('✅ Daily challenge checked for game');
                        } catch (dailyErr) {
                            console.error('Daily challenge error for game:', dailyErr);
                        }
                        
                        // Reload social data to refresh challenge scores in UI
                        await this.loadSocialData();
                        console.warn('=== GAME CHALLENGE UPDATE COMPLETE ===');
                    } catch (chalErr) {
                        console.error('Challenge update error:', chalErr);
                    }
                } else {
                    const completionId = `${gameId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                    console.log(`🔍 Dual-saving game for ${playerId}:`, {
                        currentUserId,
                        playerId,
                        completionId
                    });

                    // Save to YOUR account (for your records, excluded from stats)
                    const yourRecord = {
                        id: completionId,
                        userId: currentUserId,
                        forUserId: playerId,
                        forUserName: (await storageManager.getUser(playerId))?.displayName || 'User',
                        ...gameData,
                        loggedBy: currentUserId,
                        loggedByName: userManager.getCurrentUser().displayName,
                        excludeFromStats: true // Don't count in YOUR stats
                    };

                    await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);

                    // Log for them via the shared function — handles pending/immediate,
                    // stats, XP, and achievements consistently with Path A
                    await this.addGameForUser(playerId, gameId, scoreData, this.state.groupScorerRequireApproval);
                }
            }

            console.log('🔍 About to track multiplayer:', {
                currentUserId,
                playerIdsLength: playerIds.length,
                willRun: !!(currentUserId && playerIds.length > 0)
            });

            // Track multiplayer participation
            if (currentUserId && playerIds.length > 0) {
                // Reload user first to get updated points from addGameScore
                await userManager.reloadCurrentUser();
                const currentUser = userManager.getCurrentUser();

                console.log('📊 Current user after reload:', {
                    id: currentUser.id,
                    totalPoints: currentUser.totalPoints
                });

                if (!currentUser.communityStats) currentUser.communityStats = {};

                let loggedForOthers = 0;
                let loggedForSelf = false;

                for (const playerId of playerIds) {
                    if (playerId !== currentUserId) {
                        loggedForOthers++;
                    } else {
                        loggedForSelf = true;
                    }
                }

                if (loggedForOthers > 0) {
                    currentUser.communityStats.sessionsLoggedForOthers =
                        (currentUser.communityStats.sessionsLoggedForOthers || 0) + loggedForOthers;
                }

                if (loggedForSelf && playerIds.length > 1) {
                    currentUser.communityStats.multiplayerSessions =
                        (currentUser.communityStats.multiplayerSessions || 0) + 1;
                }

                console.log('👥 Multiplayer tracked:', {
                    loggedForOthers,
                    loggedForSelf,
                    totalLoggedForOthers: currentUser.communityStats.sessionsLoggedForOthers,
                    totalMultiplayer: currentUser.communityStats.multiplayerSessions
                });

                await storageManager.saveUser(currentUser);
                userManager.currentUser = currentUser;
            }

            // Reload user to get updated stats
            await userManager.reloadCurrentUser();
            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Check achievements (wrapped in try-catch to prevent freezing)
            // NOTE: Disabled splash for multiplayer to prevent undefined achievement issues
            try {
                const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
                // Don't show splash for multiplayer - just let achievements unlock silently
            } catch (error) {
                console.error('Achievement check failed:', error);
                // Continue anyway - achievements not critical
            }

            // Reload user after achievements
            await userManager.reloadCurrentUser();

            // Small delay to ensure UI has fresh data
            await new Promise(resolve => setTimeout(resolve, 100));

            this.state.isSavingGame = false;
            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`Game scores submitted for ${playerIds.length} player${playerIds.length > 1 ? 's' : ''}!`, 'success');
        } catch (error) {
            console.error('Error submitting game:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.updateBulkLogWizardUI();
            throw error; // Re-throw so handleBulkLogSubmit shows error
        }
    },
};
