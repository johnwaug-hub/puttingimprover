/**
 * (c) 2024-2027 Lock Jaw Disc Golf / John Waugaman. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL - Unauthorized copying, modification,
 * distribution, or use is strictly prohibited. Protected under DMCA.
 */
/**
 * Head-to-head challenge UI and actions.
 *
 * These are App methods, split out of app.js unchanged and mixed into App.prototype
 * (see the Object.assign call after the class in app.js), so `this` is the App instance.
 */
import { SEASON_CONFIG, teamsLeaguesManager } from '../modules/teamsLeagues.js';
import { achievementManager } from '../modules/achievements.js';
import { getLocalDateString } from '../utils/appHelpers.js';
import { storageManager } from '../modules/storage.js';
import { userManager } from '../modules/user.js';

export const h2hChallengeMethods = {

    // ========================================
    // REAL-TIME CHALLENGE ALERTS
    // ========================================

    /**
     * Handle real-time H2H challenge alert
     */
    handleH2HChallengeAlert(allPending, newChallenges) {
        if (newChallenges.length > 0) {
            newChallenges.forEach(c => {
                this.showToast({
                    type: 'challenge',
                    title: '⚔️ New Challenge!',
                    message: `${c.fromDisplayName || 'Someone'} challenged you to a head-to-head!`,
                    duration: 8000
                });
            });

            // Refresh social data to update notification badges
            this.loadSocialData().then(() => {
                this.updateNotificationBadges();
                // Don't re-render if wizard is open
                if (this.state.currentView === 'practice' && !this.state.showBulkLogWizard && !this.state.showBulkLogModal) {
                    this.render();
                }
            });
        }
    },


    /**
     * Update active H2H challenges with new session data
     */
    async updateActiveH2HChallenges(session) {
        const user = userManager.getCurrentUser();
        if (!user) {
            console.log('❌ H2H update: No user');
            return;
        }

        console.log('🔄 Checking H2H challenges:', {
            h2hChallenges: this.state.h2hChallenges?.length || 0,
            session: session
        });

        const activeChallenges = (this.state.h2hChallenges || []).filter(c => c.status === 'active');
        console.log('🔄 Active H2H challenges:', activeChallenges.length);
        
        for (const challenge of activeChallenges) {
            console.log('🔄 Checking H2H challenge:', {
                challengeId: challenge.id,
                fromUserId: challenge.fromUserId,
                toUserId: challenge.toUserId,
                userId: user.id,
                isParticipant: challenge.fromUserId === user.id || challenge.toUserId === user.id
            });
            
            // Check if user is part of this challenge
            if (challenge.fromUserId === user.id || challenge.toUserId === user.id) {
                const sessionData = {
                    id: session.id || `session_${Date.now()}`,
                    date: session.date || getLocalDateString(),
                    distance: session.distance || 0,
                    makes: session.makes || 0,
                    attempts: session.attempts || 0,
                    points: session.points || 0
                };
                
                console.log('✅ Updating H2H challenge:', challenge.id, 'with session:', sessionData);
                const result = await storageManager.updateH2HChallengeScore(challenge.id, user.id, sessionData);
                
                // If challenge completed, handle win XP and revalidate achievements
                // for BOTH players — the loser may have invalid competition achievements
                if (result && result.winnerId) {
                    if (result.winnerId === user.id) {
                        console.log('🏆 User won H2H challenge! Awarding XP...');
                        await this.awardSeasonXp('winH2H');
                        this.showCustomAlert(`🏆 You won the H2H challenge! +${SEASON_CONFIG.xpRewards.winH2H} Season XP`, 'success');
                    }
                    // Revalidate achievements for current user (winner or loser) —
                    // competition achievements like Rising Star / Underdog Victory
                    // may no longer be valid after ELO changes
                    try {
                        const revokedFromH2H = await achievementManager.revalidateAchievements(
                            this.state.recentRoutines || [],
                            this.state.recentGames || []
                        );
                        if (revokedFromH2H?.length > 0) {
                            console.log(`🔻 Revoked ${revokedFromH2H.length} achievement(s) after H2H result:`, revokedFromH2H);
                            for (const ach of revokedFromH2H) {
                                await teamsLeaguesManager.removeSeasonXp(user.id, 'earnAchievement', null, null, `ach_${typeof ach === 'string' ? ach : ach?.id}`);
                            }
                        }
                    } catch (revalErr) {
                        console.warn('H2H achievement revalidation failed (non-critical):', revalErr);
                    }
                    // Reload ELO leaderboard to reflect changes
                    this.state.eloLeaderboard = await teamsLeaguesManager.getEloLeaderboard(50);
                }
            }
        }
    },


    /**
     * Delete/Cancel an H2H challenge
     */
    async deleteH2HChallenge(challengeId) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;

            // Delete the challenge from Firestore
            await window.firebase.firestore().collection('h2h_challenges').doc(challengeId).delete();
            
            // Remove from local state
            this.state.h2hChallenges = (this.state.h2hChallenges || []).filter(c => c.id !== challengeId);
            
            this.showCustomAlert('Challenge cancelled', 'info');
            this.render();
        } catch (error) {
            console.error('Error deleting H2H challenge:', error);
            this.showCustomAlert('Failed to cancel challenge: ' + error.message, 'error');
        }
    },


    /**
     * Render H2H challenge creation modal
     */
    renderH2HChallengeModal() {
        const target = this.state.h2hChallengeTarget;
        if (!target) return '';

        return `
            <div class="modal-overlay" id="h2hChallengeModalOverlay">
                <div class="modal h2h-challenge-modal">
                    <div class="modal-header">
                        <h2>⚔️ Challenge ${target.displayName}</h2>
                        <button class="modal-close" id="closeH2HModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <div class="h2h-opponent-card">
                            <div class="opponent-avatar">
                                ${target.profilePictureURL
                                    ? `<img src="${target.profilePictureURL}" alt="${target.displayName}">`
                                    : `<div class="avatar-placeholder">${(target.displayName || 'U')[0].toUpperCase()}</div>`
                                }
                            </div>
                            <div class="opponent-info">
                                <strong>${target.displayName}</strong>
                                <span>${target.totalPoints || 0} total points</span>
                            </div>
                        </div>

                        <div class="h2h-form">
                            <div class="form-group">
                                <label>Challenge Type</label>
                                <select id="h2hChallengeType" class="form-input">
                                    <option value="points">Most Points</option>
                                    <option value="accuracy">Best Accuracy %</option>
                                    <option value="sessions">Most Sessions</option>
                                </select>
                            </div>

                            <div class="form-group">
                                <label>Duration</label>
                                <select id="h2hChallengeDuration" class="form-input">
                                    <option value="3">3 Days</option>
                                    <option value="7" selected>1 Week</option>
                                    <option value="14">2 Weeks</option>
                                </select>
                            </div>

                            <div class="form-group">
                                <label>Message (optional)</label>
                                <input type="text" id="h2hChallengeMessage" class="form-input"
                                       placeholder="Think you can beat me? 😏">
                            </div>
                        </div>

                        <div class="h2h-stakes">
                            <h4>🏆 Prize</h4>
                            <p>Winner gets bragging rights and appears at the top of their friend's leaderboard!</p>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" id="cancelH2HChallenge">Cancel</button>
                        <button class="btn btn-primary" id="sendH2HChallenge">
                            ⚔️ Send Challenge
                        </button>
                    </div>
                </div>
            </div>
        `;
    },


    /**
     * Render active H2H challenges card
     */
    renderActiveH2HChallenges() {
        const currentUser = userManager.getCurrentUser();
        if (!currentUser) return '';

        const activeChallenges = (this.state.h2hChallenges || []).filter(c => c.status === 'active');
        if (activeChallenges.length === 0) return '';

        return activeChallenges.map(challenge => {
            const isFromUser = challenge.fromUserId === currentUser.id;
            const myScore = isFromUser ? challenge.fromScore : challenge.toScore;
            const theirScore = isFromUser ? challenge.toScore : challenge.fromScore;
            const opponentName = isFromUser ? challenge.toDisplayName : challenge.fromDisplayName;

            const expiresAt = new Date(challenge.expiresAt);

            const isWinning = myScore > theirScore;
            const isTied = myScore === theirScore;

            return `
                <div class="h2h-challenge-card ${isWinning ? 'winning' : isTied ? 'tied' : 'losing'}">
                    <div class="h2h-header">
                        <span class="h2h-icon">⚔️</span>
                        <span class="h2h-title">vs ${opponentName}</span>
                        <span class="h2h-timer" data-countdown-target="${challenge.expiresAt}">⏱️ ${this.formatCountdown(expiresAt)}</span>
                    </div>
                    <div class="h2h-scores">
                        <div class="h2h-score you">
                            <span class="score-label">You</span>
                            <span class="score-value">${myScore.toFixed(challenge.type === 'accuracy' ? 1 : 0)}</span>
                        </div>
                        <div class="h2h-vs">VS</div>
                        <div class="h2h-score them">
                            <span class="score-label">${opponentName.split(' ')[0]}</span>
                            <span class="score-value">${theirScore.toFixed(challenge.type === 'accuracy' ? 1 : 0)}</span>
                        </div>
                    </div>
                    <div class="h2h-type">
                        ${challenge.type === 'points' ? '💰 Most Points' :
                          challenge.type === 'accuracy' ? '🎯 Best Accuracy' :
                          '📊 Most Sessions'}
                    </div>
                </div>
            `;
        }).join('');
    },


    /**
     * Render active H2H challenges as styled cards for Achievements tab
     */
    renderActiveH2HChallengesCard() {
        const currentUser = userManager.getCurrentUser();
        if (!currentUser) return '';

        const activeChallenges = (this.state.h2hChallenges || []).filter(c => c.status === 'active');
        if (activeChallenges.length === 0) return '';

        return activeChallenges.map(challenge => {
            const isFromUser = challenge.fromUserId === currentUser.id;
            const myScore = isFromUser ? challenge.fromScore : challenge.toScore;
            const theirScore = isFromUser ? challenge.toScore : challenge.fromScore;
            const opponentName = isFromUser ? challenge.toDisplayName : challenge.fromDisplayName;

            const expiresAt = new Date(challenge.expiresAt);

            const isWinning = myScore > theirScore;
            const isTied = myScore === theirScore;

            const typeLabel = challenge.type === 'points' ? '💰 Most Points' :
                              challenge.type === 'accuracy' ? '🎯 Best Accuracy' :
                              '📊 Most Sessions';

            return `
                <div class="h2h-challenge-card-styled ${isWinning ? 'winning' : isTied ? 'tied' : 'losing'}">
                    <div class="challenge-header">
                        <h2>⚔️ Head-to-Head vs ${opponentName}</h2>
                        <div class="challenge-header-actions">
                            <div class="challenge-timer" data-countdown-target="${challenge.expiresAt}">⏱️ ${this.formatCountdown(expiresAt)}</div>
                            <button class="btn btn-sm btn-quit-challenge delete-h2h-btn" data-challenge-id="${challenge.id}" title="Quit Challenge">
                                🏳️ Quit
                            </button>
                        </div>
                    </div>

                    <div class="challenge-content">
                        <div class="challenge-description">${typeLabel}</div>

                        <div class="h2h-scores-styled">
                            <div class="h2h-score-box you">
                                <span class="score-name">You</span>
                                <span class="score-number">${myScore.toFixed(challenge.type === 'accuracy' ? 1 : 0)}</span>
                            </div>
                            <div class="h2h-vs-styled">${isWinning ? '🏆' : isTied ? '🤝' : '📈'}</div>
                            <div class="h2h-score-box them">
                                <span class="score-name">${opponentName.split(' ')[0]}</span>
                                <span class="score-number">${theirScore.toFixed(challenge.type === 'accuracy' ? 1 : 0)}</span>
                            </div>
                        </div>

                        <div class="h2h-status">
                            ${isWinning ? '🔥 You\'re winning! Keep it up!' : 
                              isTied ? '⚖️ It\'s tied! Pull ahead!' : 
                              '💪 You\'re behind! Time to practice!'}
                        </div>
                    </div>

                    <style>
                        .h2h-challenge-card-styled {
                            background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
                            color: white;
                            margin-bottom: 1.5rem;
                            border: none;
                            border-radius: 12px;
                            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
                            padding: 1.5rem;
                        }

                        .h2h-challenge-card-styled.winning {
                            background: linear-gradient(135deg, #10b981 0%, #059669 100%);
                        }

                        .h2h-challenge-card-styled.losing {
                            background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
                        }

                        .h2h-challenge-card-styled.tied {
                            background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                        }

                        .h2h-scores-styled {
                            display: flex;
                            justify-content: center;
                            align-items: center;
                            gap: 1.5rem;
                            margin: 1rem 0;
                            background: rgba(255, 255, 255, 0.15);
                            padding: 1rem;
                            border-radius: 0.5rem;
                        }

                        .h2h-score-box {
                            text-align: center;
                        }

                        .h2h-score-box .score-name {
                            display: block;
                            font-size: 0.875rem;
                            opacity: 0.9;
                            margin-bottom: 0.25rem;
                        }

                        .h2h-score-box .score-number {
                            display: block;
                            font-size: 2rem;
                            font-weight: 700;
                        }

                        .h2h-vs-styled {
                            font-size: 1.5rem;
                        }

                        .h2h-status {
                            text-align: center;
                            font-weight: 600;
                            margin-top: 0.5rem;
                        }
                    </style>
                </div>
            `;
        }).join('');
    },


    /**
     * Render pending H2H challenges that need response
     */
    renderPendingH2HChallenges() {
        const currentUser = userManager.getCurrentUser();
        if (!currentUser) return '';

        const pendingChallenges = (this.state.h2hChallenges || []).filter(
            c => c.status === 'pending' && c.toUserId === currentUser.id
        );

        if (pendingChallenges.length === 0) return '';

        return `
            <div class="pending-h2h-section">
                <h4>⚔️ Challenge Requests</h4>
                ${pendingChallenges.map(challenge => `
                    <div class="pending-h2h-card" data-challenge-id="${challenge.id}">
                        <div class="challenger-info">
                            <div class="challenger-avatar">
                                ${challenge.fromProfilePicture
                                    ? `<img src="${challenge.fromProfilePicture}" alt="${challenge.fromDisplayName}">`
                                    : `<div class="avatar-placeholder">${(challenge.fromDisplayName || 'U')[0]}</div>`
                                }
                            </div>
                            <div class="challenger-details">
                                <strong>${challenge.fromDisplayName}</strong>
                                <span>challenges you to ${
                                    challenge.type === 'points' ? 'score more points' :
                                    challenge.type === 'accuracy' ? 'better accuracy' :
                                    'more sessions'
                                }</span>
                            </div>
                        </div>
                        ${challenge.message ? `<p class="challenge-message">"${challenge.message}"</p>` : ''}
                        <div class="h2h-response-btns">
                            <button class="btn btn-success btn-small accept-h2h-btn" data-id="${challenge.id}">
                                ✓ Accept
                            </button>
                            <button class="btn btn-secondary btn-small decline-h2h-btn" data-id="${challenge.id}">
                                ✕ Decline
                            </button>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    },
};
