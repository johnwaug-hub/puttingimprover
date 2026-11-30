/**
 * (c) 2024-2027 Lock Jaw Disc Golf / John Waugaman. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL - Unauthorized copying, modification,
 * distribution, or use is strictly prohibited. Protected under DMCA.
 */
/**
 * Live shared scoring and the Putting Tournament scorer.
 *
 * These are App methods, split out of app.js unchanged and mixed into App.prototype
 * (see the Object.assign call after the class in app.js), so `this` is the App instance.
 */
import * as tournamentEngine from '../modules/tournament.js';
import { PUTTING_GAMES } from '../config/constants.js';
import { RealTimeManager, realTimeManager } from '../modules/realtime.js';
import { calculateGamePoints } from '../utils/calculations.js';
import { getLocalDateString } from '../utils/appHelpers.js';
import { removeSpinner, showConfirmModal, showSpinner } from '../modules/phase2-utils.js';
import { storageManager } from '../modules/storage.js';
import { userManager } from '../modules/user.js';

export const liveTournamentMethods = {

    // ========================================
    // REAL-TIME LIVE SESSIONS
    // ========================================

    /**
     * Handle live session update from realtime listener
     */
    handleLiveSessionUpdate(session, isNew) {
        const user = userManager.getCurrentUser();
        if (!user) return;

        console.log('🔴 Live session update:', session ? `status=${session.status}, id=${session.id}` : 'null');

        // Session ended/removed - clean up
        if (!session) {
            if (this.state.activeLiveSession) {
                console.log('🔴 Live session gone - cleaning up');
                this.state.activeLiveSession = null;
                this.updateLiveBanner();
                if (this.state.showLiveScoreboard) {
                    this.closeLiveScoreboard();
                    this.showToast({ type: 'info', title: 'Session Ended', message: 'The host ended the live session.', duration: 4000 });
                }
            }
            return;
        }

        // Auto-dismiss stale sessions (older than 2 hours)
        const createdAt = session.createdAt?.seconds || 0;
        const ageMs = Date.now() - (createdAt * 1000);
        if (createdAt > 0 && ageMs > 2 * 60 * 60 * 1000) {
            console.log('🔴 Stale live session detected, dismissing');
            this.dismissLiveSession();
            return;
        }

        this.state.activeLiveSession = session;

        // Update the live banner
        this.updateLiveBanner();

        // If the live scoreboard is open, update it
        if (this.state.showLiveScoreboard && session) {
            this.renderLiveScoreboard(session);
        }

        // If host has wizard open on step 3, auto-fill inputs from incoming scores
        if (session && session.hostId === user.id && this.state.showBulkLogWizard && this.state.bulkLogStep === 3) {
            const activityType = session.activityType || 'session';
            this.autoFillWizardFromLiveScores(session.scores || {}, activityType);
        }
    },


    /**
     * Update the live session banner at top of screen
     */
    updateLiveBanner() {
        const existing = document.getElementById('liveBanner');
        const session = this.state.activeLiveSession;
        const user = userManager.getCurrentUser();

        if (!session || !user) {
            if (existing) existing.remove();
            return;
        }

        // Don't show banner if we're the host, or a guest already viewing the
        // live tournament, and the wizard is already open
        if ((session.hostId === user.id || this.state.isLiveTournamentGuest) && (this.state.showBulkLogModal || this.state.showBulkLogWizard)) {
            if (existing) existing.remove();
            return;
        }

        const playerNames = Object.values(session.players || {}).map(p => p.name).join(', ');
        const scoredCount = Object.values(session.scores || {}).length;
        const totalPlayers = session.playerIds?.length || 0;
        const isHost = session.hostId === user.id;

        const bannerHTML = `
            <div id="liveBanner" class="bw-live-banner">
                <div class="bw-live-banner-main" onclick="window.app?.openLiveScoreboard()">
                    <span class="bw-live-badge">🔴 LIVE</span>
                    <span class="bw-live-banner-info">
                        ${isHost ? 'You\'re hosting' : session.hostName + ' is scoring'}
                        <strong>${session.activityName || 'Activity'}</strong>
                        · ${scoredCount}/${totalPlayers} scored
                    </span>
                    <span class="bw-live-banner-action">View →</span>
                </div>
                <button type="button" class="bw-live-banner-dismiss" onclick="event.stopPropagation(); window.app?.dismissLiveSession()">✕</button>
            </div>
        `;

        if (existing) {
            existing.outerHTML = bannerHTML;
        } else {
            const app = document.getElementById('app');
            if (app) {
                app.insertAdjacentHTML('afterbegin', bannerHTML);
            }
        }
    },


    /**
     * Open the live scoreboard modal
     */
    openLiveScoreboard() {
        const session = this.state.activeLiveSession;
        if (!session) return;

        // Putting Tournament gets its own interactive live view (bracket +
        // turn-based Made/Missed) instead of the generic read-only scoreboard.
        if (session.activityType === 'game' && session.activityId === 'putting_tournament') {
            this.openLiveTournamentView(session);
            return;
        }

        this.state.showLiveScoreboard = true;

        // Start listening to this specific session for real-time score updates
        realTimeManager.listenToLiveSessionScores(session.id, (updatedSession) => {
            // If session was deleted or completed/abandoned, close scoreboard
            if (!updatedSession || updatedSession.status !== 'active') {
                this.state.activeLiveSession = null;
                this.closeLiveScoreboard();
                this.updateLiveBanner();
                if (!updatedSession) {
                    this.showToast({ type: 'info', title: 'Session Ended', message: 'The live session has ended.', duration: 3000 });
                }
                return;
            }

            this.state.activeLiveSession = updatedSession;
            this.renderLiveScoreboard(updatedSession);
        });

        this.renderLiveScoreboard(session);
    },


    /**
     * Close the live scoreboard modal
     */
    closeLiveScoreboard() {
        this.state.showLiveScoreboard = false;
        realTimeManager.stopListeningToLiveSessionScores();
        const modal = document.getElementById('liveScoreboardModal');
        if (modal) modal.remove();
    },


    /**
     * Dismiss the live session locally (guest or host) - forcefully clears all live session state
     */
    dismissLiveSession() {
        console.log('🔴 Dismissing live session locally');

        // If host, also end in Firestore
        if (this.state.liveSessionId) {
            this.endLiveSession();
        }

        // Clear all live session state
        this.state.activeLiveSession = null;
        this.state.liveSessionId = null;
        this.state.showLiveScoreboard = false;
        this._autoFilledPlayers = null;

        // Stop all listeners
        realTimeManager.stopListeningToLiveSessionScores();

        // Remove all live session DOM elements
        const banner = document.getElementById('liveBanner');
        if (banner) banner.remove();
        const modal = document.getElementById('liveScoreboardModal');
        if (modal) modal.remove();

        this.showToast({ type: 'info', title: 'Live session dismissed', duration: 2000 });
    },


    /**
     * Render the live scoreboard modal
     */
    renderLiveScoreboard(session) {
        if (!session) return;

        const user = userManager.getCurrentUser();
        const players = session.players || {};
        const scores = session.scores || {};
        const isHost = session.hostId === user?.id;
        const activityType = session.activityType || 'session';
        const scoredCount = Object.keys(scores).length;
        const totalPlayers = session.playerIds?.length || 0;
        const allScored = scoredCount === totalPlayers;

        // Count unscored players (for non-host submit button)
        let unscoredCount = 0;

        // Build player rows
        const playerRows = Object.entries(players).map(([id, player]) => {
            const score = scores[id];
            const hasScore = score !== undefined && score !== null;
            const isMe = id === user?.id;

            if (!hasScore && !isHost) unscoredCount++;

            // Score display
            let scoreHTML;
            if (hasScore) {
                if (score.makes !== undefined) {
                    const misses = Math.max(0, score.attempts - score.makes);
                    const pct = score.attempts > 0 ? Math.round((score.makes / score.attempts) * 100) : 0;
                    const pctColor = pct >= 70 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#ef4444';
                    scoreHTML = `
                        <div class="bw-score-cell" style="pointer-events:none;">
                            <span class="bw-score-value">${score.makes}</span>
                        </div>
                        <div class="bw-score-cell" style="pointer-events:none;">
                            <span class="bw-score-value">${misses}</span>
                        </div>
                        <div class="bw-score-pct" style="color:${pctColor}">${pct}%</div>
                    `;
                } else if (score.totalScore !== undefined) {
                    scoreHTML = `
                        <div class="bw-score-cell" style="pointer-events:none;grid-column:span 2;">
                            <span class="bw-score-value" style="font-size:18px;font-weight:800;color:#f97316;">${score.totalScore}</span>
                        </div>
                        <div class="bw-score-pct" style="color:#6b7280">pts</div>
                    `;
                } else {
                    scoreHTML = `<div class="bw-score-pct" style="color:#10b981;grid-column:span 3;">✅ Scored</div>`;
                }
            } else if (!isHost) {
                // Non-host: show inputs
                if (activityType === 'game') {
                    scoreHTML = `
                        <div style="grid-column:span 3;display:flex;align-items:center;justify-content:center;">
                            <input type="number" data-live-score="${id}" placeholder="Score" min="0" max="1000"
                                   class="bw-live-input">
                        </div>
                    `;
                } else {
                    scoreHTML = `
                        <div style="grid-column:span 3;display:flex;align-items:center;justify-content:center;gap:6px;">
                            <input type="number" data-live-makes="${id}" placeholder="Makes" min="0" max="999"
                                   class="bw-live-input" style="width:65px;">
                            <span style="color:#4b5563;font-weight:700;">/</span>
                            <input type="number" data-live-attempts="${id}" placeholder="Att" min="0" max="999"
                                   class="bw-live-input" style="width:65px;">
                        </div>
                    `;
                }
            } else {
                // Host: waiting
                scoreHTML = `<div class="bw-score-pct" style="color:#6b7280;grid-column:span 3;">⏳ Waiting...</div>`;
            }

            return `
                <div class="bw-score-row ${hasScore ? 'bw-live-scored' : ''}" style="${hasScore ? 'opacity:1;' : ''}">
                    <div class="bw-score-player-col">
                        <img src="${player.photoURL || 'default-avatar.png'}" class="bw-score-avatar" alt="">
                        <div>
                            <div class="bw-score-name">${isMe ? 'You' : player.name}</div>
                            ${id === session.hostId ? '<div class="bw-score-active-tag" style="background:#f97316;color:#fff;">HOST</div>' : ''}
                        </div>
                    </div>
                    ${scoreHTML}
                </div>
            `;
        }).join('');

        // Non-host actions
        const submitSection = !isHost ? `
            <div style="display:flex;flex-direction:column;gap:8px;padding:0 16px 16px;">
                ${unscoredCount > 0 ? `
                    <button type="button" class="bw-cta-btn" id="liveSendAllScores">
                        📤 Send Scores to Host
                    </button>
                ` : ''}
                <button type="button" class="bw-nav-btn" id="liveGuestLeave" style="width:100%;color:#9ca3af;border-color:#374151;">
                    Leave Session
                </button>
            </div>
        ` : '';

        // Host actions
        const hostSection = isHost ? `
            <div style="display:flex;flex-direction:column;gap:8px;padding:0 16px 16px;">
                ${allScored ? `
                    <button type="button" class="bw-cta-btn" id="liveHostSaveEnd">
                        ✅ Save & End Session
                    </button>
                ` : `
                    <button type="button" class="bw-cta-btn" id="liveHostSaveEnd" style="background:#374151;">
                        💾 Save Scores So Far
                    </button>
                `}
                <button type="button" class="bw-nav-btn" id="liveHostEnd" style="width:100%;color:#ef4444;border-color:#ef4444;">
                    🛑 End Without Saving
                </button>
            </div>
        ` : '';

        const modalHTML = `
            <div class="modal-overlay" id="liveScoreboardModal">
                <div class="bw-live-modal">
                    <!-- Header -->
                    <div class="bw-setup-header" style="display:flex;align-items:center;justify-content:space-between;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span class="bw-live-badge">🔴 LIVE</span>
                            <span style="font-size:16px;font-weight:800;color:#e5e7eb;">${session.activityName || 'Live Scoring'}</span>
                        </div>
                        <button type="button" class="bw-close-btn" onclick="window.app?.closeLiveScoreboard()">✕</button>
                    </div>

                    <!-- Info bar -->
                    <div class="bw-live-info-bar">
                        <span>Hosted by <strong>${session.hostName}</strong></span>
                        <span class="bw-live-count">${scoredCount}/${totalPlayers} scored</span>
                    </div>

                    <!-- Scoreboard -->
                    <div class="bw-scoreboard" style="margin:0;">
                        <div class="bw-score-header-row">
                            <div class="bw-score-player-col"></div>
                            ${activityType !== 'game' ? `
                                <div class="bw-score-col-hdr">Makes</div>
                                <div class="bw-score-col-hdr">Misses</div>
                                <div class="bw-score-col-hdr">%</div>
                            ` : `
                                <div class="bw-score-col-hdr" style="grid-column:span 2;">Score</div>
                                <div class="bw-score-col-hdr"></div>
                            `}
                        </div>
                        ${playerRows}
                    </div>

                    ${allScored ? `
                        <div class="bw-live-complete">✅ All players have scored!</div>
                    ` : ''}

                    ${submitSection}
                    ${hostSection}
                </div>
            </div>
        `;

        const existing = document.getElementById('liveScoreboardModal');
        if (existing) {
            existing.outerHTML = modalHTML;
        } else {
            document.body.insertAdjacentHTML('beforeend', modalHTML);
        }

        // Close on overlay click
        document.getElementById('liveScoreboardModal')?.addEventListener('click', (e) => {
            if (e.target.id === 'liveScoreboardModal') {
                this.closeLiveScoreboard();
            }
        });

        // Single "Send All" button
        const sendAllBtn = document.getElementById('liveSendAllScores');
        if (sendAllBtn) {
            sendAllBtn.addEventListener('click', () => this.sendAllLiveScores(session));
        }

        // Host: Save & End
        const hostSaveEnd = document.getElementById('liveHostSaveEnd');
        if (hostSaveEnd) {
            hostSaveEnd.addEventListener('click', async () => {
                this.closeLiveScoreboard();
                if (this.state.showBulkLogWizard && this.state.bulkLogStep === 3) {
                    this.autoFillWizardFromLiveScores(scores, activityType);
                    setTimeout(() => {
                        const submitBtn = document.getElementById('bulkLogSubmit');
                        if (submitBtn) submitBtn.click();
                    }, 100);
                }
                await this.endLiveSession();
            });
        }

        // Host: End Without Saving
        const hostEnd = document.getElementById('liveHostEnd');
        if (hostEnd) {
            hostEnd.addEventListener('click', async () => {
                this.closeLiveScoreboard();
                this.closeBulkLogWizard();
                await this.endLiveSession();
                this.showToast({ type: 'info', title: 'Session Ended', message: 'Live session ended without saving.', duration: 3000 });
            });
        }

        // Guest: Leave Session
        const guestLeave = document.getElementById('liveGuestLeave');
        if (guestLeave) {
            guestLeave.addEventListener('click', () => {
                this.dismissLiveSession();
            });
        }

        // If host and wizard is open, auto-fill wizard inputs from scores
        if (isHost && this.state.showBulkLogWizard && this.state.bulkLogStep === 3) {
            this.autoFillWizardFromLiveScores(scores, activityType);
        }
    },


    /**
     * Send all entered scores from the live scoreboard to the host (writes to live_sessions doc)
     */
    async sendAllLiveScores(session) {
        if (!session) return;

        const activityType = session.activityType || 'session';
        const players = session.players || {};
        const scores = session.scores || {};
        const updates = [];
        let hasError = false;

        for (const [id] of Object.entries(players)) {
            // Skip already-scored players
            if (scores[id]) continue;

            if (activityType === 'game') {
                const input = document.querySelector(`[data-live-score="${id}"]`);
                const val = parseInt(input?.value);
                if (isNaN(val) || val < 0) { hasError = true; continue; }
                updates.push({ playerId: id, scoreData: { totalScore: val } });
            } else {
                const makesInput = document.querySelector(`[data-live-makes="${id}"]`);
                const attInput = document.querySelector(`[data-live-attempts="${id}"]`);
                const makes = parseInt(makesInput?.value);
                const attempts = parseInt(attInput?.value);
                if (isNaN(makes) || isNaN(attempts) || makes < 0 || attempts < 0) { hasError = true; continue; }
                if (makes > attempts) {
                    this.showToast({ title: 'Makes cannot exceed attempts', type: 'error' });
                    return;
                }
                updates.push({ playerId: id, scoreData: { makes, attempts } });
            }
        }

        if (updates.length === 0) {
            this.showToast({ title: 'Enter scores for at least one player', type: 'error' });
            return;
        }

        try {
            for (const { playerId, scoreData } of updates) {
                await RealTimeManager.updateLiveSessionScores(session.id, playerId, scoreData);
            }
            this.showToast({ title: `📤 Scores sent to host! (${updates.length} player${updates.length > 1 ? 's' : ''})`, type: 'success' });
        } catch (err) {
            console.error('Failed to send live scores:', err);
            this.showToast({ title: 'Failed to send scores', type: 'error' });
        }
    },


    /**
     * Auto-fill the host's wizard inputs from live session scores
     */
    autoFillWizardFromLiveScores(scores, activityType) {
        if (!scores || Object.keys(scores).length === 0) return;

        // Track which players we've already notified about
        if (!this._autoFilledPlayers) this._autoFilledPlayers = new Set();
        let newFills = 0;

        for (const [playerId, score] of Object.entries(scores)) {
            if (!score || this._autoFilledPlayers.has(playerId)) continue;

            let filled = false;
            if (activityType === 'game') {
                // Try state-based custom game scoring first
                if (this.state.bulkCustomGameScores && score.totalScore !== undefined) {
                    if (!this.state.bulkCustomGameScores[playerId]) this.state.bulkCustomGameScores[playerId] = { score: 0 };
                    this.state.bulkCustomGameScores[playerId].score = score.totalScore;
                    filled = true;
                }
                // Fallback to DOM input
                if (!filled) {
                    const input = document.querySelector(`.player-game-score[data-player-id="${playerId}"]`);
                    if (input && score.totalScore !== undefined) {
                        input.value = score.totalScore;
                        input.style.borderColor = '#10b981';
                        filled = true;
                    }
                }
            } else {
                // Try state-based session scoring first
                if (this.state.bulkPlayerScores && score.makes !== undefined) {
                    if (!this.state.bulkPlayerScores[playerId]) this.state.bulkPlayerScores[playerId] = { makes: 0, attempts: 0 };
                    this.state.bulkPlayerScores[playerId].makes = score.makes;
                    this.state.bulkPlayerScores[playerId].attempts = score.attempts || 0;
                    filled = true;
                }
                // Fallback to DOM inputs
                if (!filled) {
                    const makesInput = document.querySelector(`.player-session-makes[data-player-id="${playerId}"]`);
                    const attInput = document.querySelector(`.player-session-attempts[data-player-id="${playerId}"]`);
                    if (makesInput && score.makes !== undefined) {
                        makesInput.value = score.makes;
                        makesInput.style.borderColor = '#10b981';
                        filled = true;
                    }
                    if (attInput && score.attempts !== undefined) {
                        attInput.value = score.attempts;
                        attInput.style.borderColor = '#10b981';
                        filled = true;
                    }
                }
            }

            if (filled) {
                this._autoFilledPlayers.add(playerId);
                newFills++;
            }
        }

        if (newFills > 0) {
            this.showToast({ title: `📥 ${newFills} score${newFills > 1 ? 's' : ''} received from players!`, type: 'success', duration: 3000 });
            // Re-render wizard UI if using state-based scoring
            if (this.state.bulkPlayerScores || this.state.bulkCustomGameScores) {
                this.updateBulkLogWizardUI();
            }
        }
    },


    /**
     * Start a live session when entering scoring step in multiplayer wizard
     */
    async startLiveSession() {
        const user = userManager.getCurrentUser();
        if (!user) return;

        const players = this.state.bulkLogPlayers.map(id =>
            this.state.leaderboard.find(p => p.id === id)
        ).filter(p => p);

        // Only create live session if there are multiple players
        if (players.length < 2) return;

        const activityType = this.state.bulkLogActivity || 'session';
        let activityName = 'Session';

        if (activityType.includes('routine')) {
            // Try to get name from the selected item in wizard
            const selectedItem = document.querySelector('.routine-selection-item.selected .routine-name, .bulk-log-summary h5');
            activityName = selectedItem?.textContent?.replace('Routine: ', '') || 'Routine';
        } else if (activityType.includes('game')) {
            const selectedItem = document.querySelector('.game-selection-item.selected .game-name, .bulk-log-summary h5');
            activityName = selectedItem?.textContent?.replace('Game: ', '') || 'Game';
        }

        try {
            // Enforce one live game per host — check the server, not just
            // local state, since a stale/abandoned session from a previous
            // tab or crash wouldn't show up in this.state.liveSessionId.
            const existing = await RealTimeManager.getActiveHostedSession(user.id);
            if (existing) {
                const confirmed = await showConfirmModal({
                    title: 'End Your Other Live Game?',
                    message: `You're already hosting a live "${existing.activityName || 'game'}". You can only host one live game at a time — end that one and start this ${activityName} instead?`,
                    type: 'warning',
                    confirmText: 'End & Start This One',
                    cancelText: 'Cancel'
                });
                if (!confirmed) {
                    this.showToast({
                        type: 'info',
                        title: 'Playing locally only',
                        message: 'This won\'t sync to other devices until your other live game ends.',
                        duration: 4500
                    });
                    return;
                }
                await RealTimeManager.endLiveSession(existing.id);
            }

            const sessionId = await RealTimeManager.createLiveSession({
                hostId: user.id,
                hostName: user.displayName || user.name || 'Host',
                players,
                activityType,
                activityId: this.state.bulkLogRoutine || this.state.bulkLogGame || null,
                activityName
            });
            this.state.liveSessionId = sessionId;
            console.log('🔴 Live session started:', sessionId);
        } catch (err) {
            console.error('Failed to start live session:', err);
        }
    },


    /**
     * Update live session with a player's score
     */
    async updateLiveScore(playerId, scoreData) {
        if (!this.state.liveSessionId) return;
        try {
            await RealTimeManager.updateLiveSessionScores(this.state.liveSessionId, playerId, scoreData);
        } catch (err) {
            console.error('Failed to update live score:', err);
        }
    },


    /**
     * End the current live session
     */
    async endLiveSession() {
        const sessionId = this.state.liveSessionId;
        if (!sessionId) return;

        // Clear state immediately (don't wait for Firestore)
        this.state.liveSessionId = null;
        this.state.activeLiveSession = null;
        this.updateLiveBanner();

        try {
            await RealTimeManager.endLiveSession(sessionId);
        } catch (err) {
            console.error('Failed to end live session:', err);
        }
    },


    /**
     * PUTTING TOURNAMENT — double elimination
     * Three phases: setup (draw the bracket) -> play (match by match) -> results.
     */
    renderTournamentScorer(players, game) {
        const t = this.state.tournamentState;
        const currentUserId = userManager.getCurrentUser()?.id;
        const isLiveSession = !!this.state.liveSessionId;
        // Guest-ness is tracked explicitly (isLiveTournamentGuest is set only when this device
        // opened SOMEONE ELSE'S live tournament). Comparing against tournamentLiveHostId was wrong
        // before the bracket is drawn: the wizard's Start Scoring opens a live session first, while
        // tournamentLiveHostId is still empty, so the host's own setup screen turned into the guest
        // "Waiting for the host to draw the bracket" screen on the next tap.
        const isHost = !(isLiveSession && this.state.isLiveTournamentGuest === true);
        const liveBadge = isLiveSession ? `
            <div class="tm-live-badge">🔴 LIVE — synced with every participant</div>
        ` : '';

        // ---------- Phase 1: setup / draw ----------
        if (!t) {
            // A guest opened this before the host drew the bracket yet.
            if (isLiveSession && !isHost) {
                return `
                    <div class="wizard-step-content tournament-scorer">
                        <h4>🏆 ${game.name}</h4>
                        ${liveBadge}
                        <p class="form-hint">Waiting for ${this.state.tournamentLiveHostName || 'the host'} to draw the bracket…</p>
                        <button type="button" class="btn btn-secondary btn-sm" id="tournamentRefresh">🔄 Refresh</button>
                    </div>
                `;
            }

            const canStart = players.length >= 2;
            return `
                <div class="wizard-step-content tournament-scorer">
                    <h4>🏆 ${game.name}</h4>
                    <p class="form-hint">${players.length} participant${players.length === 1 ? '' : 's'} selected. They'll be drawn into a random double-elimination bracket.</p>

                    ${!canStart ? `
                        <div class="tournament-warning">
                            ⚠️ A tournament needs at least 2 participants. Go back and add more players.
                        </div>
                    ` : ''}

                    <div class="tournament-setup">
                        <div class="form-group">
                            <label>Match format — first to how many makes?</label>
                            <div class="tournament-target-grid">
                                ${[12, 15, 18, 21].map(n => `
                                    <button type="button" class="btn btn-target ${(this.state.tournamentTarget || 15) === n ? 'selected' : ''}" data-tt-target="${n}">
                                        First to ${n}
                                    </button>
                                `).join('')}
                            </div>
                        </div>

                        <div class="form-group">
                            <label>Putting distance</label>
                            ${this.renderDistanceSlider(this.state.tournamentDistance || 20, 'tournamentSlider')}
                            <input type="hidden" id="tournamentDistance" value="${this.state.tournamentDistance || 20}">
                        </div>

                        <div class="form-group">
                            <label>Grand final rule</label>
                            <div class="tournament-gf-options">
                                <button type="button" class="btn btn-gf ${this.state.tournamentGfReset !== false ? 'selected' : ''}" data-tt-gf="reset">
                                    <strong>True double elimination</strong>
                                    <span>If the losers-bracket player wins the final, a deciding rematch is played — the undefeated player must be beaten twice.</span>
                                </button>
                                <button type="button" class="btn btn-gf ${this.state.tournamentGfReset === false ? 'selected' : ''}" data-tt-gf="single">
                                    <strong>Single grand final</strong>
                                    <span>One match, winner takes all. Faster, but the undefeated player can go out on a single loss.</span>
                                </button>
                            </div>
                        </div>

                        <div class="tournament-participants">
                            <strong>Participants:</strong>
                            ${players.map(p => `<span class="tournament-chip">${p.displayName || p.name}</span>`).join('')}
                        </div>

                        <button type="button" class="btn btn-primary btn-large" id="tournamentDraw" ${!canStart ? 'disabled' : ''}>
                            🎲 Draw Bracket & Start
                        </button>
                    </div>
                </div>
            `;
        }

        // ---------- Phase 3: complete ----------
        if (tournamentEngine.isComplete(t)) {
            const table = tournamentEngine.standings(t);
            const champ = t.participantsById[t.champion];
            return `
                <div class="wizard-step-content tournament-scorer">
                    ${liveBadge}
                    <div class="tournament-champion">
                        <div class="champion-crown">👑</div>
                        <h3>${champ?.name || 'Champion'} wins!</h3>
                        <p>${t.participants.length} players • first to ${t.targetMakes} • ${t.distance}ft</p>
                    </div>

                    <h5>Final Standings</h5>
                    <div class="tournament-standings">
                        ${table.map(r => `
                            <div class="tournament-standing-row ${r.placement === 1 ? 'is-champ' : ''}">
                                <span class="ts-place">${r.placement === 1 ? '🥇' : r.placement === 2 ? '🥈' : r.placement === 3 ? '🥉' : r.placement}</span>
                                <span class="ts-name">${r.name}</span>
                                <span class="ts-record">${r.wins}W–${r.losses}L</span>
                                <span class="ts-acc">${r.makes}/${r.attempts} (${r.percentage.toFixed(0)}%)</span>
                            </div>
                        `).join('')}
                    </div>

                    ${this.renderTournamentBracket(t, currentUserId, isHost, isLiveSession)}

                    ${isHost ? `
                        <div class="wizard-actions">
                            <button type="button" class="btn btn-primary" id="tournamentSubmit" ${this.state.isSavingGame ? 'disabled' : ''}>
                                ${this.state.isSavingGame ? 'Saving...' : '💾 Save Tournament'}
                            </button>
                            <button type="button" class="btn btn-secondary" id="tournamentReset">Discard</button>
                        </div>
                    ` : `
                        <p class="form-hint tb-hint">Waiting for ${this.state.tournamentLiveHostName || 'the host'} to save the results.</p>
                        <button type="button" class="btn btn-secondary btn-sm" id="tournamentRefresh">🔄 Refresh</button>
                    `}
                </div>
            `;
        }

        // ---------- Phase 2: play ----------
        const match = tournamentEngine.nextMatch(t);
        return `
            <div class="wizard-step-content tournament-scorer">
                <h4>🏆 ${game.name}</h4>
                ${liveBadge}
                <p class="form-hint">First to ${t.targetMakes} makes • ${t.distance}ft • ${t.grandFinalReset ? 'true double elim' : 'single grand final'}</p>

                ${match ? this.renderTournamentMatch(t, match, currentUserId, isHost, isLiveSession) : `
                    <div class="tournament-warning">No match is ready. This shouldn't happen — try discarding and redrawing.</div>
                `}

                ${this.renderTournamentBracket(t, currentUserId, isHost, isLiveSession)}

                ${isHost ? `
                    <div class="wizard-actions">
                        <button type="button" class="btn btn-secondary" id="tournamentReset">Discard Tournament</button>
                    </div>
                ` : ''}
            </div>
        `;
    },


    /**
     * The live match: a race to N makes, players alternating putts. In a live
     * session, only the current putter (or the host) gets working buttons —
     * everyone else sees the match update in real time as a spectator.
     */
    renderTournamentMatch(t, match, currentUserId, isHost, isLiveSession) {
        const play = this.state.tournamentPlay;
        const [a, b] = match.slots;
        const pa = t.participantsById[a];
        const pb = t.participantsById[b];

        // Lazily start the match play state for whichever match is up next.
        const sc = (play && play.matchId === match.id)
            ? play.scores
            : { [a]: { makes: 0, attempts: 0 }, [b]: { makes: 0, attempts: 0 } };
        const putterIdx = (play && play.matchId === match.id) ? play.putterIdx : 0;
        const putterId = match.slots[putterIdx];
        const putter = t.participantsById[putterId];
        const canUndo = (play && play.matchId === match.id && play.history.length > 0);
        const canAct = !isLiveSession || putterId === currentUserId || isHost;
        // Typing in a final tally isn't tied to whoever's turn it is — either
        // participant (or the host) can do it, same trust level as tap-by-tap.
        const canEnterFinal = !isLiveSession || isHost || currentUserId === a || currentUserId === b;
        const quickEntry = canEnterFinal && this.state.tournamentQuickEntry;

        const label = match.bracket === 'GF2' ? 'Grand Final — Reset'
            : match.bracket === 'GF' ? 'Grand Final'
            : match.bracket === 'W' ? `Winners Bracket — Round ${match.round}`
            : `Losers Bracket — Round ${match.round}`;

        return `
            <div class="tournament-match">
                <div class="tm-label">${label}</div>
                <div class="tm-players">
                    ${[[a, pa], [b, pb]].map(([id, p], i) => `
                        <div class="tm-player ${putterId === id ? 'is-putting' : ''}">
                            <div class="tm-name">${p?.name || '?'}</div>
                            <div class="tm-makes">${sc[id]?.makes || 0}<span>/${t.targetMakes}</span></div>
                            <div class="tm-attempts">${sc[id]?.attempts || 0} putts</div>
                            <div class="tm-bar"><div class="tm-bar-fill" style="width:${Math.min(100, ((sc[id]?.makes || 0) / t.targetMakes) * 100)}%"></div></div>
                        </div>
                        ${i === 0 ? '<div class="tm-vs">vs</div>' : ''}
                    `).join('')}
                </div>

                ${quickEntry ? `
                    <div class="tm-quick-entry">
                        <p class="form-hint" style="text-align:center;">Enter each player's final makes/attempts for this match.</p>
                        <div class="tm-quick-grid">
                            ${[[a, pa], [b, pb]].map(([id, p]) => `
                                <div class="tm-quick-player">
                                    <div class="tm-quick-name">${p?.name || '?'}</div>
                                    <div class="tm-quick-inputs">
                                        <input type="number" class="tm-quick-input" data-tt-quick-makes="${match.id}:${id}" min="0" max="999" value="${sc[id]?.makes || ''}" placeholder="Makes">
                                        <span class="tm-quick-sep">/</span>
                                        <input type="number" class="tm-quick-input" data-tt-quick-attempts="${match.id}:${id}" min="0" max="999" value="${sc[id]?.attempts || ''}" placeholder="Att">
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                        <p class="form-hint" style="text-align:center;">One player must have reached ${t.targetMakes} makes to end the match.</p>
                        <button type="button" class="btn btn-primary btn-large" data-tt-quick-submit="${match.id}">✓ Submit Match Result</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tt-quick-toggle="0">↩ Back to tap-by-tap</button>
                    </div>
                ` : canAct ? `
                    <div class="tm-turn">${putter?.name || '?'} to putt</div>
                    <div class="tm-buttons">
                        <button type="button" class="btn btn-success btn-large" data-tt-putt="1">✓ Made</button>
                        <button type="button" class="btn btn-danger btn-large" data-tt-putt="0">✗ Missed</button>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" id="tournamentUndo" ${canUndo ? '' : 'disabled'}>↶ Undo last putt</button>
                    ${canEnterFinal ? `
                        <button type="button" class="btn btn-link tm-quick-link" data-tt-quick-toggle="1">⌨️ Type the final score instead</button>
                    ` : ''}
                ` : `
                    <div class="tm-turn">⏳ Waiting for ${putter?.name || 'them'} to putt</div>
                    <p class="form-hint" style="text-align:center;">You'll get Made/Missed buttons here on your turn.</p>
                    ${canEnterFinal ? `
                        <button type="button" class="btn btn-link tm-quick-link" data-tt-quick-toggle="1">⌨️ Type the final score instead</button>
                    ` : ''}
                `}
            </div>
        `;
    },


    /**
     * Bracket view — updates as results come in.
     *
     * At 16+ players the full bracket gets very wide, so it defaults to a focused
     * view (only rounds still in play, plus the grand final) with a toggle to
     * expand the whole thing. Small brackets show everything by default.
     */
    renderTournamentBracket(t, currentUserId, isHost, isLiveSession) {
        const name = id => id === tournamentEngine.BYE ? '—' : (t.participantsById[id]?.name || '…');
        const isLarge = t.participants.length >= 16;
        const complete = tournamentEngine.isComplete(t);
        // Default: expanded for small brackets or once the tournament is over.
        const expanded = this.state.tournamentBracketExpanded ?? (!isLarge || complete);
        const nextId = tournamentEngine.nextMatch(t)?.id || null;

        // A round is "live" if any of its matches are still to be played.
        const roundIsLive = ids => ids.some(id => {
            const m = t.matches[id];
            return m && m.status !== 'done';
        });

        const renderCol = (title, ids) => {
            const visible = ids.filter(id => {
                const m = t.matches[id];
                if (!m) return false;
                // Matches that only ever held byes are noise.
                return !(m.byeResolved && m.slots.every(s => s === tournamentEngine.BYE));
            });
            if (!visible.length) return '';
            return `
                <div class="tb-round">
                    <div class="tb-round-title">${title}</div>
                    ${visible.map(id => {
                        const m = t.matches[id];
                        // Any "ready" match can be scored directly from the bracket, not
                        // just the one featured up top — the engine doesn't require
                        // matches to be played in strict order.
                        const canEnter = m.status === 'ready' && (!isLiveSession || isHost || m.slots.includes(currentUserId));
                        const isQuickOpen = canEnter && this.state.tournamentBracketQuickMatchId === m.id;
                        return `
                            <div class="tb-match ${m.status}">
                                ${m.slots.map(s => `
                                    <div class="tb-slot ${m.winner === s && m.status === 'done' ? 'won' : ''} ${m.status === 'done' && m.loser === s ? 'lost' : ''}">
                                        <span>${name(s)}</span>
                                        ${m.status === 'done' && m.scores[s] ? `<em>${m.scores[s].makes}</em>` : ''}
                                    </div>
                                `).join('')}
                                ${canEnter && m.id !== nextId ? `
                                    <button type="button" class="tb-enter-score-btn" data-tt-bracket-toggle="${m.id}">
                                        ${isQuickOpen ? '✕ Cancel' : '✏️ Enter score'}
                                    </button>
                                ` : ''}
                                ${isQuickOpen ? `
                                    <div class="tb-quick-entry">
                                        ${m.slots.map(s => `
                                            <div class="tb-quick-row">
                                                <span class="tb-quick-row-name">${name(s)}</span>
                                                <input type="number" class="tm-quick-input tb-quick-input" data-tt-quick-makes="${m.id}:${s}" min="0" max="999" placeholder="Makes">
                                                <span class="tm-quick-sep">/</span>
                                                <input type="number" class="tm-quick-input tb-quick-input" data-tt-quick-attempts="${m.id}:${s}" min="0" max="999" placeholder="Att">
                                            </div>
                                        `).join('')}
                                        <button type="button" class="btn btn-primary btn-sm" style="width:100%;" data-tt-quick-submit="${m.id}">✓ Submit</button>
                                    </div>
                                ` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        };

        const renderSection = (label, rounds) => {
            if (!rounds.length) return '';
            const shown = rounds
                .map((ids, i) => ({ ids, i }))
                .filter(({ ids }) => expanded || roundIsLive(ids));
            if (!shown.length) return '';
            return `
                <div class="tb-section">
                    <div class="tb-section-title">${label}</div>
                    <div class="tb-rounds">
                        ${shown.map(({ ids, i }) => renderCol(`R${i + 1}`, ids)).join('')}
                    </div>
                </div>
            `;
        };

        const gfIds = t.matches['GF2'] ? ['GF', 'GF2'] : ['GF'];

        return `
            <div class="tournament-bracket">
                <div class="tb-header">
                    <h5>Bracket</h5>
                    ${isLarge && !complete ? `
                        <button type="button" class="btn btn-secondary btn-sm" id="tournamentBracketToggle">
                            ${expanded ? 'Show current rounds only' : 'Show full bracket'}
                        </button>
                    ` : ''}
                </div>
                ${!expanded ? `<p class="form-hint tb-hint">Showing rounds still in play. ${t.participants.length} players.</p>` : ''}
                ${renderSection('Winners', t.wb)}
                ${renderSection('Losers', t.lb)}
                <div class="tb-section">
                    <div class="tb-section-title">Grand Final</div>
                    <div class="tb-rounds">${renderCol('', gfIds)}</div>
                </div>
            </div>
        `;
    },


    /**
     * Putt 100 - Reset
     */
    /**
     * PUTTING TOURNAMENT HANDLERS
     */
    handleTournamentDraw(players) {
        if (!players || players.length < 2) return;
        const participants = players.map(p => ({
            id: p.id,
            name: p.displayName || p.name || 'Player',
            photoURL: p.photoURL || null
        }));

        try {
            this.state.tournamentState = tournamentEngine.createTournament(participants, {
                targetMakes: this.state.tournamentTarget || 15,
                distance: this.state.tournamentDistance || 20,
                grandFinalReset: this.state.tournamentGfReset !== false
            });
            this.state.tournamentPlay = null;
            this.state.tournamentBracketExpanded = null;
            this.state.tournamentQuickEntry = false;
            this.state.tournamentBracketQuickMatchId = null;

            // Drawing a bracket always makes YOU the host of a brand new
            // tournament. Clear any stale guest/host tracking synchronously,
            // right now — not after the async live-session round trip below —
            // so a previously-viewed session (e.g. from clicking someone
            // else's live banner earlier) can never leave this device stuck
            // thinking it's still watching someone else's bracket.
            const currentUser = userManager.getCurrentUser();
            this.state.isLiveTournamentGuest = false;
            this.state.tournamentLiveHostId = currentUser?.id || null;
            this.state.tournamentLiveHostName = currentUser?.displayName || currentUser?.name || 'Host';
            this.state.liveSessionId = null;
            this.state.activeLiveSession = null;
            realTimeManager.stopListeningToLiveSessionScores();

            this._bulkScoringStartTime = Date.now();
            this.startTournamentLiveSession(players);
            this.updateBulkLogWizardUI();
        } catch (err) {
            console.error('Tournament draw failed:', err);
            this.showCustomAlert('Could not draw the bracket. Please try again.', 'error');
        }
    },


    /**
     * Turn the bracket we just drew into a live session so every participant
     * can open it on their own device, watch matches update in real time, and
     * — on their own turn — tap Made/Missed themselves instead of the host
     * having to run the whole tournament from one phone.
     */
    async startTournamentLiveSession(players) {
        const user = userManager.getCurrentUser();
        if (!user || !players || players.length < 2) return;

        try {
            // Enforce one live game per host — check the server, not just
            // local state, since a stale/abandoned session from a previous
            // tab or crash wouldn't show up in this.state.liveSessionId.
            const existing = await RealTimeManager.getActiveHostedSession(user.id);

            // The wizard's "Start Scoring" step already opens a plain live session for
            // this exact group before the bracket is drawn. That is part of THIS
            // tournament, not "another live game", so replace it silently instead of
            // asking the host to end their own session.
            const existingIds = Object.keys(existing?.players || {});
            const drawIds = new Set(players.map(p => p.id));
            const isOwnWizardSession = !!existing
                && !existing.tournamentState
                && existing.activityId !== 'putting_tournament'
                && existingIds.length === drawIds.size
                && existingIds.every(id => drawIds.has(id));
            if (isOwnWizardSession) {
                await RealTimeManager.endLiveSession(existing.id);
            }

            if (existing && !isOwnWizardSession) {
                const confirmed = await showConfirmModal({
                    title: 'End Your Other Live Game?',
                    message: `You're already hosting a live "${existing.activityName || 'game'}". You can only host one live game at a time — end that one and start this tournament instead?`,
                    type: 'warning',
                    confirmText: 'End & Start This One',
                    cancelText: 'Cancel'
                });
                if (!confirmed) {
                    this.showToast({
                        type: 'info',
                        title: 'Playing locally only',
                        message: 'This tournament won\'t sync to other devices until your other live game ends.',
                        duration: 4500
                    });
                    return;
                }
                await RealTimeManager.endLiveSession(existing.id);
            }

            const sessionId = await RealTimeManager.createLiveSession({
                hostId: user.id,
                hostName: user.displayName || user.name || 'Host',
                players,
                activityType: 'game',
                activityId: 'putting_tournament',
                activityName: 'Putting Tournament',
                // Include the freshly-drawn bracket in the create write itself so
                // there's no gap where a guest sees "no bracket yet" between the
                // session being created and a follow-up update landing.
                tournamentState: this.state.tournamentState,
                tournamentPlay: this.state.tournamentPlay
            });
            this.state.liveSessionId = sessionId;
            this.state.isLiveTournamentGuest = false;
            this.state.tournamentLiveHostId = user.id;
            this.state.tournamentLiveHostName = user.displayName || user.name || 'Host';
            this.state.activeLiveSession = {
                id: sessionId,
                hostId: user.id,
                hostName: user.displayName || user.name || 'Host',
                activityType: 'game',
                activityId: 'putting_tournament'
            };

            // Stay subscribed on the host's own device too, so a guest tapping
            // Made/Missed on their phone shows up here immediately.
            realTimeManager.listenToLiveSessionScores(sessionId, (updatedSession) => {
                if (!updatedSession || updatedSession.status !== 'active') return;
                this.state.activeLiveSession = updatedSession;
                const parsedState = this.parseTournamentPayload(updatedSession.tournamentState);
                if (parsedState) this.state.tournamentState = parsedState;
                this.state.tournamentPlay = this.parseTournamentPayload(updatedSession.tournamentPlay);
                if (this.state.showBulkLogWizard && this.state.bulkLogStep === 3) {
                    this.updateBulkLogWizardUI();
                }
            });

            console.log('🔴 Tournament live session started:', sessionId);
        } catch (err) {
            console.error('Failed to start tournament live session:', err);
            this.showToast({
                type: 'warning',
                title: 'Not synced',
                message: "Couldn't start live sync — you can still play, but other devices won't see it. Try again from the bracket screen.",
                duration: 5000
            });
        }
    },


    /**
     * Push the current bracket/match state to the live session (if one is
     * running) so every other device's listener picks it up. Fire-and-forget —
     * local play should never stall waiting on the network.
     */
    syncTournamentLive() {
        if (!this.state.liveSessionId) return;
        RealTimeManager.updateLiveTournamentState(this.state.liveSessionId, this.state.tournamentState, this.state.tournamentPlay)
            .catch(err => console.error('Failed to sync tournament live state:', err));
    },


    /**
     * tournamentState/tournamentPlay come back from Firestore as JSON strings
     * (see RealTimeManager.updateLiveTournamentState) since the bracket
     * contains nested arrays Firestore can't store natively. Parse
     * defensively — an already-parsed object (e.g. this device's own
     * just-created local state) passes through untouched.
     */
    parseTournamentPayload(raw) {
        if (!raw) return null;
        if (typeof raw === 'object') return raw;
        try {
            return JSON.parse(raw);
        } catch (err) {
            console.error('Failed to parse tournament payload:', err);
            return null;
        }
    },


    /**
     * Manual fallback for the live tournament view — a one-off fetch in case
     * the onSnapshot listener ever misses an update (flaky connection, tab
     * backgrounded, etc.) and someone's stuck looking at a stale screen.
     */
    async refreshTournamentLive() {
        if (!this.state.liveSessionId) return;
        try {
            const session = await RealTimeManager.getLiveSession(this.state.liveSessionId);
            if (!session || session.status !== 'active') {
                this.showToast({ type: 'info', title: 'Session Ended', message: 'The live tournament session has ended.', duration: 3000 });
                this.closeBulkLogWizard();
                this.render();
                return;
            }
            this.state.activeLiveSession = session;
            this.state.tournamentState = this.parseTournamentPayload(session.tournamentState);
            this.state.tournamentPlay = this.parseTournamentPayload(session.tournamentPlay);
            this.updateBulkLogWizardUI();
        } catch (err) {
            console.error('Failed to refresh live tournament:', err);
            this.showToast({ type: 'error', title: 'Refresh failed', message: 'Could not reach the server. Try again.', duration: 3000 });
        }
    },


    /**
     * Open a live Putting Tournament from the live-session banner. Guests jump
     * straight to the scoring step with the synced bracket already in place;
     * no need to re-run the player-selection wizard.
     */
    openLiveTournamentView(session) {
        const user = userManager.getCurrentUser();
        if (!user || !session) return;

        // If we were hosting a *different* live tournament, close that one out
        // first instead of silently orphaning it.
        if (this.state.liveSessionId && !this.state.isLiveTournamentGuest && this.state.liveSessionId !== session.id) {
            this.endLiveSession();
        }
        realTimeManager.stopListeningToLiveSessionScores();

        const isHost = session.hostId === user.id;

        this.state.showBulkLogWizard = true;
        this.state.bulkLogStep = 3;
        this.state.bulkLogActivity = 'game';
        this.state.bulkActivityTab = 'game';
        this.state.bulkLogSessionDetails = { game: 'putting_tournament' };
        this.state.bulkLogPlayers = session.playerIds || [];
        this.state.liveSessionId = session.id;
        this.state.isLiveTournamentGuest = !isHost;
        this.state.tournamentLiveHostId = session.hostId;
        this.state.tournamentLiveHostName = session.hostName;
        this.state.activeLiveSession = session;
        const parsedInitialState = this.parseTournamentPayload(session.tournamentState);
        this.state.tournamentState = parsedInitialState;
        this.state.tournamentPlay = this.parseTournamentPayload(session.tournamentPlay);
        this.state.tournamentQuickEntry = false;
        this.state.tournamentBracketQuickMatchId = null;
        if (parsedInitialState) {
            this.state.tournamentTarget = parsedInitialState.targetMakes || this.state.tournamentTarget;
            this.state.tournamentDistance = parsedInitialState.distance || this.state.tournamentDistance;
        }

        realTimeManager.listenToLiveSessionScores(session.id, (updatedSession) => {
            if (!updatedSession || updatedSession.status !== 'active') {
                this.showToast({ type: 'info', title: 'Tournament Ended', message: 'The live tournament session has ended.', duration: 3000 });
                this.closeBulkLogWizard();
                this.render();
                return;
            }
            this.state.activeLiveSession = updatedSession;
            const parsedState = this.parseTournamentPayload(updatedSession.tournamentState);
            if (parsedState) this.state.tournamentState = parsedState;
            this.state.tournamentPlay = this.parseTournamentPayload(updatedSession.tournamentPlay);
            if (this.state.showBulkLogWizard && this.state.bulkLogStep === 3) {
                this.updateBulkLogWizardUI();
            }
        });

        this.render();
        this.scheduleWizardListeners();
    },


    /**
     * Record one putt in the current match. Players alternate; the first to reach
     * the target number of makes wins immediately.
     */
    /**
     * In a live session, only the participant currently putting (or the host,
     * as a fallback if someone's device drops) is allowed to record a result.
     * Everyone else is viewing read-only. Solo/local play (no live session) is
     * always allowed.
     */
    canActOnTournament(putterId) {
        if (!this.state.liveSessionId) return true;
        const currentUserId = userManager.getCurrentUser()?.id;
        const hostId = this.state.tournamentLiveHostId;
        return currentUserId === putterId || (!!currentUserId && currentUserId === hostId);
    },


    handleTournamentPutt(made) {
        const t = this.state.tournamentState;
        if (!t) return;
        const match = tournamentEngine.nextMatch(t);
        if (!match) return;

        // Start (or resume) play state for this match.
        if (!this.state.tournamentPlay || this.state.tournamentPlay.matchId !== match.id) {
            const [a, b] = match.slots;
            this.state.tournamentPlay = {
                matchId: match.id,
                putterIdx: 0,
                scores: { [a]: { makes: 0, attempts: 0 }, [b]: { makes: 0, attempts: 0 } },
                history: []
            };
        }

        const play = this.state.tournamentPlay;
        const putterId = match.slots[play.putterIdx];

        if (!this.canActOnTournament(putterId)) return;

        const sc = play.scores[putterId];

        sc.attempts += 1;
        if (made) sc.makes += 1;
        play.history.push({ putterId, made: !!made, putterIdx: play.putterIdx });

        // Race won?
        if (sc.makes >= t.targetMakes) {
            const winnerId = putterId;
            const loserId = match.slots[0] === winnerId ? match.slots[1] : match.slots[0];
            const loserMakes = play.scores[loserId]?.makes ?? 0;
            tournamentEngine.recordMatchResult(t, match.id, winnerId, play.scores);
            this.state.tournamentPlay = null;
            this.state.tournamentQuickEntry = false;
            this.syncTournamentLive();
            this.updateBulkLogWizardUI();

            const wName = t.participantsById[winnerId]?.name || 'Winner';
            if (tournamentEngine.isComplete(t)) {
                this.showCustomAlert(`👑 ${wName} wins the tournament!`, 'success');
            } else {
                this.showToast({
                    type: 'success',
                    title: 'Match won',
                    message: `${wName} takes it ${sc.makes}–${loserMakes}`,
                    duration: 3000
                });
            }
            return;
        }

        // Alternate to the other player.
        play.putterIdx = play.putterIdx === 0 ? 1 : 0;
        this.syncTournamentLive();
        this.updateBulkLogWizardUI();
    },


    /**
     * "Type the final score" alternative to tapping Made/Missed one putt at a
     * time — useful when the match was already played out and someone just
     * wants to log the final tally, or for higher targets (first to 21, say)
     * where 21+ taps per player is a lot of thumb work.
     */
    /**
     * "Type the final score" alternative to tapping Made/Missed — works both
     * for the featured "up next" match and for any other 'ready' match tapped
     * open directly from the bracket view (the engine doesn't require matches
     * to be played in strict order, so this lets people enter simultaneous
     * first-round results without waiting their turn in the queue).
     * @param {string} [matchId] Defaults to the featured next match.
     */
    handleTournamentQuickSubmit(matchId) {
        const t = this.state.tournamentState;
        if (!t) return;
        const match = matchId ? t.matches[matchId] : tournamentEngine.nextMatch(t);
        if (!match || match.status !== 'ready') return;

        const [a, b] = match.slots;
        const currentUserId = userManager.getCurrentUser()?.id;
        const hostId = this.state.tournamentLiveHostId;
        if (this.state.liveSessionId && currentUserId !== hostId && currentUserId !== a && currentUserId !== b) {
            return;
        }

        const readInt = (sel) => {
            const el = document.querySelector(sel);
            const v = parseInt(el?.value, 10);
            return Number.isFinite(v) && v >= 0 ? v : null;
        };

        const makesA = readInt(`[data-tt-quick-makes="${match.id}:${a}"]`);
        const attemptsA = readInt(`[data-tt-quick-attempts="${match.id}:${a}"]`);
        const makesB = readInt(`[data-tt-quick-makes="${match.id}:${b}"]`);
        const attemptsB = readInt(`[data-tt-quick-attempts="${match.id}:${b}"]`);

        if (makesA === null || attemptsA === null || makesB === null || attemptsB === null) {
            this.showCustomAlert('Enter makes and attempts for both players.', 'warning');
            return;
        }
        if (makesA > attemptsA || makesB > attemptsB) {
            this.showCustomAlert('Makes can\'t be more than attempts.', 'warning');
            return;
        }

        const aQualifies = makesA >= t.targetMakes;
        const bQualifies = makesB >= t.targetMakes;
        if (aQualifies === bQualifies) {
            this.showCustomAlert(`Exactly one player must have reached ${t.targetMakes} makes to end the match.`, 'warning');
            return;
        }

        const winnerId = aQualifies ? a : b;
        const loserId = aQualifies ? b : a;
        const scores = {
            [a]: { makes: makesA, attempts: attemptsA },
            [b]: { makes: makesB, attempts: attemptsB }
        };

        tournamentEngine.recordMatchResult(t, match.id, winnerId, scores);
        if (this.state.tournamentPlay && this.state.tournamentPlay.matchId === match.id) {
            this.state.tournamentPlay = null;
        }
        this.state.tournamentQuickEntry = false;
        if (this.state.tournamentBracketQuickMatchId === match.id) {
            this.state.tournamentBracketQuickMatchId = null;
        }
        this.syncTournamentLive();
        this.updateBulkLogWizardUI();

        const wName = t.participantsById[winnerId]?.name || 'Winner';
        const loserMakes = scores[loserId]?.makes ?? 0;
        if (tournamentEngine.isComplete(t)) {
            this.showCustomAlert(`👑 ${wName} wins the tournament!`, 'success');
        } else {
            this.showToast({
                type: 'success',
                title: 'Match won',
                message: `${wName} takes it ${scores[winnerId].makes}–${loserMakes}`,
                duration: 3000
            });
        }
    },


    handleTournamentUndo() {
        const play = this.state.tournamentPlay;
        if (!play || play.history.length === 0) return;
        const last = play.history.pop();

        if (!this.canActOnTournament(last.putterId)) {
            play.history.push(last); // put it back, this device can't undo it
            return;
        }

        const sc = play.scores[last.putterId];
        if (sc) {
            sc.attempts = Math.max(0, sc.attempts - 1);
            if (last.made) sc.makes = Math.max(0, sc.makes - 1);
        }
        play.putterIdx = last.putterIdx; // hand the putt back to whoever threw it
        this.syncTournamentLive();
        this.updateBulkLogWizardUI();
    },


    async handleTournamentReset() {
        // Only the host can discard a live tournament — it's still live for everyone else.
        if (this.state.liveSessionId) {
            const currentUserId = userManager.getCurrentUser()?.id;
            const hostId = this.state.tournamentLiveHostId;
            if (hostId && currentUserId !== hostId) return;
        }

        const confirmed = await showConfirmModal({
            title: 'Discard Tournament',
            message: 'Discard this tournament? The bracket and all match results will be lost.',
            type: 'warning',
            confirmText: 'Discard',
            cancelText: 'Cancel'
        });
        if (confirmed) {
            this.state.tournamentState = null;
            this.state.tournamentPlay = null;
            this.state.tournamentBracketExpanded = null;
            this.state.tournamentQuickEntry = false;
            this.state.tournamentBracketQuickMatchId = null;
            if (this.state.liveSessionId && !this.state.isLiveTournamentGuest) {
                await this.endLiveSession();
            }
            this.updateBulkLogWizardUI();
        }
    },


    async handleTournamentSubmit() {
        if (this.state.isSavingGame) return;

        // Only the host finalizes and saves results for everyone.
        if (this.state.liveSessionId) {
            const currentUserId = userManager.getCurrentUser()?.id;
            const hostId = this.state.tournamentLiveHostId;
            if (hostId && currentUserId !== hostId) return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving tournament...');

            const t = this.state.tournamentState;
            const game = PUTTING_GAMES.find(g => g.id === 'putting_tournament') || { name: 'Putting Tournament' };
            const currentUserId = userManager.getCurrentUser()?.id;
            const table = tournamentEngine.standings(t);
            const now = new Date();
            const date = getLocalDateString(now);
            const distance = t.distance || 20;
            const champName = t.participantsById[t.champion]?.name || 'Champion';

            for (const row of table) {
                // Placement bonus: winning the whole thing should be worth something
                // beyond raw accuracy, but accuracy still does the heavy lifting.
                const placementBonus = row.placement === 1 ? 200
                    : row.placement === 2 ? 100
                    : row.placement === 3 ? 50
                    : 0;

                const scoreData = {
                    totalMakes: row.makes,
                    totalAttempts: row.attempts,
                    percentage: row.percentage,
                    distance,
                    playerCount: t.participants.length
                };

                const points = calculateGamePoints({ scoring: { type: 'percentage' } }, scoreData) + placementBonus;

                const gameCompletion = {
                    userId: row.id,
                    gameId: 'putting_tournament',
                    gameName: game.name,
                    scoringType: 'percentage',
                    date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime
                        ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000))
                        : null,
                    score: Math.round(row.percentage),
                    points,
                    totalMakes: row.makes,
                    totalAttempts: row.attempts,
                    percentage: row.percentage,
                    distance,
                    playerCount: t.participants.length,
                    metadata: {
                        format: 'double_elimination',
                        targetMakes: t.targetMakes,
                        grandFinalReset: t.grandFinalReset,
                        placement: row.placement,
                        wins: row.wins,
                        losses: row.losses,
                        matchesPlayed: row.matches,
                        placementBonus,
                        isWinner: row.placement === 1,
                        champion: champName,
                        distance
                    }
                };

                if (row.id === currentUserId) {
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId,
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.totalMakes || 0,
                        attempts: gameCompletion.totalAttempts || 0
                    }, 'game');
                } else {
                    const isFriend = await storageManager.areFriends(currentUserId, row.id);
                    if (isFriend) {
                        const completionId = `tourney_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, {
                            id: completionId,
                            ...gameCompletion,
                            forUserId: row.id,
                            forUserName: row.name,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser()?.displayName,
                            excludeFromStats: true
                        });
                        try {
                            await storageManager.set(`users/${row.id}/gameCompletions`, completionId, {
                                id: completionId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser()?.displayName,
                                pending: true,
                                excludeFromStats: true
                            });
                        } catch (error) {
                            console.error(`Failed to save tournament result to ${row.name}:`, error);
                        }
                    } else {
                        console.warn(`Skipping tournament save for ${row.name} - not friends`);
                    }
                }
            }

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            this.state.tournamentState = null;
            this.state.tournamentPlay = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`👑 ${champName} wins the tournament!`, 'success');

        } catch (error) {
            console.error('Error submitting tournament:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving tournament. Please try again.', 'error');
        }
    },
};
