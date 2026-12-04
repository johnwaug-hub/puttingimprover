/**
 * Main Application Controller
 * Coordinates all modules and manages application state
 * 
 * © 2024-2027 Lock Jaw Disc Golf / John Waugaman. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL — Unauthorized copying, modification,
 * distribution, or use is strictly prohibited. Protected under DMCA
 * and US Copyright Law (17 U.S.C. §§ 101-810).
 * Contact: lockjawdiscgolf@gmail.com
 * 
 * Version: 10.11.0 (iOS app build, native Google sign-in plugin)
 * Last Updated: July 2026
 */

// Debug mode - set to false for production to disable console logging
const DEBUG_MODE = false;

// Override console methods when not in debug mode
if (!DEBUG_MODE) {
    const noop = () => {};
    console.log = noop;
    console.warn = noop;
    console.info = noop;
    // Keep console.error for critical issues
}

import { initializeFirebase } from './config/firebase.js';
import { authManager } from './modules/auth.js';
import { userManager } from './modules/user.js';
import { storageManager } from './modules/storage.js';
import { achievementManager } from './modules/achievements.js';
import { challengeManager } from './modules/challenges.js';
import { analyticsManager } from './modules/analytics.js';
import { RealTimeManager, realTimeManager } from './modules/realtime.js';
import { offlineQueueManager } from './modules/offlineQueue.js';
import { insightsManager } from './modules/insights.js';
import { teamsLeaguesManager, SEASON_CONFIG, ELO_DEFAULT, ELO_TIERS, TEAM_CONFIG } from './modules/teamsLeagues.js';
import * as tournamentEngine from './modules/tournament.js';
import { TUTORIAL_SCREENS, renderInteractiveTutorial, initializeHotspots } from './modules/tutorialVisual.js';
import { renderOnboarding, ONBOARDING_STEPS } from './modules/onboarding.js';
import { showBetterError, showValidationError, showNetworkError, showFirebaseError } from './modules/errors.js';
import { initErrorReporter } from './modules/errorReporter.js';
import { initAccessibility } from './modules/a11y.js';
import { pushManager } from './modules/push.js';
import { getDailyHeadline } from './utils/dailyGreeting.js';
import { routineTracker } from './modules/routineTracker.js';
import { gameTracker } from './modules/gameTracker.js';
import { putterRatingManager, RATING_TIERS, SCRATCH_BASELINES } from './modules/putterRating.js';
import { backgroundManager, BACKGROUNDS } from './modules/backgrounds.js';
import { routineBuilder } from './components/routineBuilder.js';
import { gameBuilder } from './components/gameBuilder.js';
import { coachingUI } from './components/coachingUI.js';
import { initializeCharts, destroyAllCharts } from './utils/charting.js';
import { MOTIVATIONAL_QUOTES, SUGGESTED_ROUTINES, PUTTING_GAMES, ACHIEVEMENTS_CONFIG } from './config/constants.js';
import { calculateRoutinePoints, calculateGamePoints } from './utils/calculations.js';
import {
    showSpinner,
    removeSpinner,
    setButtonLoading,
    removeButtonLoading,
    showConfirmModal,
    confirmDelete,
    confirmReject,
    renderEmptyState,
    emptyStates
} from './modules/phase2-utils.js';
import { getLocalDateString, getYesterdayLocalDateString, fetchWeatherForPlayer } from './utils/appHelpers.js';
import { showChoiceModal } from './modules/dialogs.js';
import { showWhatsNew, updateBadgeDot } from './modules/whatsNew.js';
import { bulkWizardMethods } from './views/bulkWizard.js';
import { liveTournamentMethods } from './views/liveTournament.js';
import { profileModalMethods } from './views/profileModal.js';
import { h2hChallengeMethods } from './views/h2hChallenges.js';
import { teamMethods } from './views/teams.js';







class App {
    constructor() {
        this.isRendering = false; // Guard against concurrent renders
        this.isProcessingGameAction = false; // Guard against rapid button clicks
        this.isProcessingAuth = false; // Guard against duplicate auth submissions
        this.state = {
            loading: true,
            error: null,
            showEmailAuth: false, // Toggle email/password form
            isSignUp: false, // Toggle between sign in and sign up
            currentView: 'home', // home, practice, routines, leaderboard, friends, achievements, games
            leaderboardCategory: 'points', // points, sessions, routines, games
            leaderboardGenderFilter: 'both', // male, female, both
            leaderboardFriendsOnly: false,
            leaderboardRatingTier: 'all', // all, Beginner, Amateur, Skilled, Expert, Elite
            showAddSession: false,
            showRoutines: false,
            currentQuote: this.getRandomQuote(),
            leaderboard: [],
            friends: [],
            activeRoutine: null,
            routineProgress: [],
            currentDrill: 0,
            selectedGame: null,
            showGameScoreModal: false,
            selectedGameForScore: null,
            showRoutineCompletionModal: false,
            selectedRoutineForCompletion: null,
            showProfileModal: false,
            isOpeningProfile: false,
            selectedUserProfile: null,
            profileActiveTab: 'info',
            recentRoutines: [],
            recentGames: [],
            searchedPlayer: null,
            customAlert: null,
            editingSession: null,
            editingRoutine: null,
            editingGame: null,
            showEditRoutineModal: false,
            showGameBuilder: false,
            showAchievementsInStats: false,
            showRecentPracticeInStats: false,
            showLeaderboardPlayerPractice: null, // Player ID whose practice to show
            showCharts: false, // Toggle charts display
            showEditGameModal: false,
            showFeedbackModal: false,
            showBulkLogWizard: false,
            bulkLogStep: 1, // 1=setup (players+activity), 3=score
            bulkLogPlayers: [], // Array of selected player IDs
            bulkLogActivity: null, // 'session', 'routine', 'game'
            bulkLogSessionDetails: {}, // distance, makes, attempts for session
            bulkActivityTab: 'session', // Active tab in step 2: 'session', 'routine', 'game'
            bulkLogActivePlayer: null, // Active player ID for quick score
            bulkLogSliderLocked: false, // Lock distance slider during scoring
            activeLiveSession: null, // Current live scoring session from realtime
            liveSessionId: null, // ID of live session this user is hosting
            showLiveScoreboard: false, // Whether to show the live scoreboard modal
            achievementSplash: null, // { id, name, icon, desc, points }
            showTutorial: false, // Show getting started tutorial
            tutorialStep: 1, // Current tutorial step (1-5)
            showOnboarding: false, // First-time user onboarding flow
            onboardingStep: 1, // Current onboarding step (1-4)
            onboardingData: {}, // { displayName, skillLevel }
            collapsedCategories: {
                // Achievement categories - all collapsed by default
                'Getting Started': true,
                'Accuracy': true,
                'Points & Sessions': true,
                'Streaks': true,
                'Distance': true,
                'Volume': true,
                'Routines': true,
                'Games': true,
                'Social & Competition': true,
                'Variety': true,
                'Dedication': true,
                'Time-Based': true,
                'Special Challenges': true,
                'Improvement & Progress': true,
                'Special': true,
                // Routine difficulty sections - all collapsed by default
                'routine-Beginner': true,
                'routine-Intermediate': true,
                'routine-Advanced': true,
                'routine-Expert': true
            },
            otherPlayerStats: null, // Cache for other player's calculated stats
            showBulkLogModal: false,
            bulkActivityType: 'session', // session, routine, or game
            bulkSelectedRoutine: null, // Selected routine for bulk logging
            bulkSelectedGame: null, // Selected game for bulk logging
            showPermissionsModal: false,
            bulkLogPlayers: [], // Players selected for bulk logging
            permissionRequests: [], // Pending permission requests
            customRoutines: [], // User's custom routines
            customGames: [], // User's custom games
            communityGames: [], // Community shared games
            communityRoutines: [], // Public community routines
            favoriteRoutineIds: [], // User's favorited routine IDs
            routineTab: 'suggested', // suggested, custom, community
            gameTab: 'built-in', // built-in, custom, community
            communityRoutineFilters: {
                level: null,
                sortBy: 'averageRating'
            },
            // Friends & Notifications
            showFriendsPanel: false,
            showNotificationsPanel: false,
            pendingFriendRequests: [],
            sentFriendRequests: [],
            unreadNotifications: [],
            allNotifications: [],
            friendActivity: [],
            friendSearchResults: [],
            showChallengeModal: false,
            challengeTarget: null,
            challenges: [],
            // Session timer state
            sessionTimerRunning: false,
            sessionTimerSeconds: 0,
            sessionTimerInterval: null,
            // Simple Scorer
            // Simple Scorer
            simpleScorer: false,
            simpleScorerScreen: 'distance', // distance, scoring, summary
            simpleScorerDistance: null,
            simpleScorerMakes: 0,
            simpleScorerMisses: 0,
            simpleScorerHistory: [], // [{type: 'make'|'miss'}]
            simpleScorerTimerRunning: false,
            simpleScorerTimerSeconds: 0,
            simpleScorerSavedSession: null, // saved session data for summary
            // Group Scorer state
            showGroupScorer: false,
            groupScorerStep: 1, // 1=player-select, 2=scoring, 3=summary
            groupScorerPlayers: [], // array of {id, displayName, photoURL}
            groupScorerPlayerScores: {}, // {playerId: {makes, misses, history:[]}}
            groupScorerActivePlayerId: null,
            groupScorerDistance: 20,
            groupScorerTimerRunning: false,
            groupScorerTimerSeconds: 0,
            groupScorerAutoAdvance: false,
            groupScorerSummaryData: null, // [{playerId, displayName, makes, misses, points}]
            groupScorerRequireApproval: true, // require friends to approve logged sessions
            // Routine timer state
            routineTimerRunning: false,
            routineTimerSeconds: 0,
            routineTimerInterval: null,
            // Dark mode
            darkMode: localStorage.getItem('darkMode') === 'true',
            // Daily challenge & insights
            dailyChallenge: null,
            showInsightsModal: false,
            // Phase 3: Social features
            showActivityFeed: false,
            activityFeed: [],
            showH2HChallengeModal: false,
            h2hChallengeTarget: null,
            h2hChallenges: [],
            selectedActivityId: null,
            showCommentsModal: false,
            // Phase 5: Teams, Leagues & Season
            currentSeason: null,
            seasonProgress: null,
            userTeam: null,
            publicTeams: [],
            teamLeaderboard: [],
            eloLeaderboard: [],
            seasonXpLeaderboard: [],
            putterRatingLeaderboard: [],
            showTeamModal: false,
            showCreateTeamModal: false,
            showSeasonModal: false,
            showBrowseTeamsModal: false,
            showTeamInviteModal: false,
            teamInvites: [],
            teamActivity: [],
            teamInviteTarget: null,
            leaderboardTab: 'points' // points, elo, seasonXp, rating, teams
        };

        this.newSession = {
            date: getLocalDateString(),
            distance: '10',
            makes: '',
            attempts: '',
            routineName: null
        };
    }

    /**
     * Initialize the application
     */
    async init() {
        try {

            // Add timeout wrapper to prevent hanging
            const initWithTimeout = Promise.race([
                this.initializeApp(),
                new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Initialization timeout after 15 seconds')), 15000)
                )
            ]);

            await initWithTimeout;

        } catch (error) {
            console.error('❌ Initialization error:', error);
            this.state.error = error.message;
            this.state.loading = false;

            // Force render even on error
            try {
                this.render();
            } catch (renderError) {
                console.error('Render error:', renderError);
                // Show basic error in DOM
                document.body.innerHTML = `
                    <div style="padding: 20px; text-align: center;">
                        <h1>Initialization Error</h1>
                        <p>${error.message}</p>
                        <button onclick="location.reload()">Reload Page</button>
                    </div>
                `;
            }

            // Show user-friendly error message
            setTimeout(() => {
                this.showCustomAlert(
                    'Failed to initialize app. Please refresh the page. If the problem persists, clear your browser cache.',
                    'error'
                );
            }, 100);
        }
    }

    /**
     * Perform the actual initialization
     */
    async initializeApp() {
        // Tag body for native Capacitor Android/iOS so CSS can apply safe-area overrides
        if (window.Capacitor?.isNativePlatform()) {
            document.body.classList.add('capacitor-native');
        }

        // Initialize Firebase (waits for SDK to load)
        await initializeFirebase();

        // Report uncaught errors to Firestore (rate-limited, never throws)
        initErrorReporter();

        // Accessible names, dialog focus handling, landmarks (DOM-observer based)
        initAccessibility();

        // Initialize Analytics
        analyticsManager.initialize();

        // Global delegated handler for wizard buttons - survives DOM rebuilds
        // This prevents the mobile freeze where real-time renders destroy wizard listeners
        document.addEventListener('click', (e) => {
            const target = e.target;
            const id = target.id || target.closest?.('[id]')?.id;

            if (!id) return;

            switch (id) {
                case 'closeBulkLogWizard':
                case 'closeBulkLogModal':
                    e.stopPropagation();
                    this.closeBulkLogWizard();
                    this.render();
                    break;
                case 'cancelBulkLog':
                    e.stopPropagation();
                    this.closeBulkLogWizard();
                    this.render();
                    break;
                case 'bulkLogNext':
                    if (!target.disabled) {
                        e.stopPropagation();
                        this.handleBulkLogNext();
                    }
                    break;
                case 'bulkLogBack':
                    e.stopPropagation();
                    if (this.state.bulkLogStep <= 1) break;
                    if (this.pokerTimerInterval) {
                        clearInterval(this.pokerTimerInterval);
                        this.pokerTimerInterval = null;
                    }
                    // Skip step 2 - go from scoring (3) back to setup (1)
                    this.state.bulkLogStep = 1;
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
                    this.render();
                    this.scheduleWizardListeners();
                    break;
            }
        });

        // Setup offline queue sync on reconnect
        window.addEventListener('online', async () => {
            const result = await offlineQueueManager.processQueue();
            if (result && result.count > 0) {
                this.showToast({
                    type: 'info',
                    title: '📶 Back Online',
                    message: `Syncing ${result.count} saved activities...`,
                    duration: 4000
                });
                await this.syncOfflineQueue(result.queue);
            }
            // Update offline indicator (skip if profile modal is open)
            if (!this.state.showProfileModal) {
                this.render();
            }
        });

        window.addEventListener('offline', () => {
            this.showToast({
                type: 'warning',
                title: '📵 You\'re Offline',
                message: 'Activities will be saved locally and synced when back online',
                duration: 5000
            });
            // Update offline indicator (skip if profile modal is open)
            if (!this.state.showProfileModal) {
                this.render();
            }
        });

        // Initialize auth manager with callback
        authManager.init(this.onAuthStateChange.bind(this));

        // On Capacitor (Android/iOS), check if returning from a Google/Apple redirect sign-in.
        // signInWithRedirect causes the app to reload; getRedirectResult() captures the user.
        // Must be called after init() so the onAuthStateChanged listener is already active.
        if (window.Capacitor && window.Capacitor.isNativePlatform()) {
            authManager.checkRedirectResult().catch(err => {
                console.warn('Redirect result check failed:', err);
            });
        }

        // Initial render
        this.render();
    }

    /**
     * Sync offline queue to Firebase
     */
    async syncOfflineQueue(queue) {
        // One sync at a time: the 'online' event, app start and the manual button can overlap,
        // and two runs over the same queue would save every activity twice.
        if (this._syncingOfflineQueue) return;
        this._syncingOfflineQueue = true;
        try {
            // Re-read so a second caller never works from a stale copy
            const fresh = offlineQueueManager.getQueue();
            await this._syncOfflineQueueInner(fresh.length ? fresh : queue);
        } finally {
            this._syncingOfflineQueue = false;
        }
    }

    /** Timestamp for a queued item: the original save time when present, else date + time, else now. */
    _offlineTimestamp(data) {
        const candidates = [
            data?.timestamp,
            (data?.date && data?.time) ? `${data.date}T${data.time}` : null,
            data?.date ? `${data.date}T12:00` : null
        ];
        for (const c of candidates) {
            if (!c) continue;
            const d = new Date(c);
            if (!isNaN(d.getTime())) return d.toISOString();
        }
        return new Date().toISOString();
    }

    /** XP is idempotent and secondary - a failure here must not make a saved activity retry. */
    async _safeAwardSeasonXp(...args) {
        try { return await this.awardSeasonXp(...args); }
        catch (e) { console.warn('Season XP award failed during offline sync (non-critical):', e); }
    }

    /** Sync anything saved while offline when the app starts online (the 'online' event never fires then). */
    async syncPendingOfflineOnStart() {
        try {
            if (!navigator.onLine || offlineQueueManager.getQueueCount() === 0) return;
            const result = await offlineQueueManager.processQueue();
            if (result && result.count > 0) {
                this.showToast({ type: 'info', title: '📶 Syncing', message: `Syncing ${result.count} saved activities...`, duration: 3000 });
                await this.syncOfflineQueue(result.queue);
            }
        } catch (e) {
            console.warn('Startup offline sync failed (will retry on next start):', e);
        }
    }

    async _syncOfflineQueueInner(queue) {
        let syncedCount = 0;
        let skippedCount = 0;
        let failedCount = 0;
        const currentUser = userManager.getCurrentUser();

        for (const item of queue) {
            // Items that keep failing stop retrying automatically (data is kept; the manual
            // "sync" action resets the counter) so one bad item can't spam errors forever.
            if ((item.attempts || 0) >= 5) { skippedCount++; continue; }
            try {
                if (item.type === 'session') {
                    const timestamp = this._offlineTimestamp(item.data);
                    await userManager.addSession({
                        distance: item.data.distance,
                        makes: item.data.makes,
                        attempts: item.data.attempts,
                        date: item.data.date,
                        timestamp,
                        duration: item.data.duration > 0 ? item.data.duration : null,
                        notes: item.data.notes || undefined,
                        disc: item.data.disc || undefined
                    });
                    // Award Season XP when offline session syncs back
                    await this._safeAwardSeasonXp('practiceSession');
                    offlineQueueManager.removeFromQueue(item.id);
                    syncedCount++;
                } else if (item.type === 'routine') {
                    // Sync routine completion
                    if (currentUser) {
                        await storageManager.saveRoutineCompletion(currentUser.id, item.data);
                        
                        // Increment routine's timesCompleted counter
                        if (item.data.routineId) {
                            await storageManager.incrementRoutineCompletion(item.data.routineId);
                        }
                        
                        currentUser.totalRoutines = (currentUser.totalRoutines || 0) + 1;
                        currentUser.totalPoints = (currentUser.totalPoints || 0) + (item.data.points || 0);
                        // Add makes/putts from routine
                        const routineMakes = item.data.totalStats?.totalMakes || item.data.drillScores?.reduce((sum, d) => sum + (d.makes || 0), 0) || 0;
                        const routineAttempts = item.data.totalStats?.totalAttempts || item.data.drillScores?.reduce((sum, d) => sum + (d.attempts || 0), 0) || 0;
                        currentUser.totalMakes = (currentUser.totalMakes || 0) + routineMakes;
                        currentUser.totalPutts = (currentUser.totalPutts || 0) + routineAttempts;
                        await storageManager.saveUser(currentUser);
                        // Award Season XP when offline routine syncs back
                        await this._safeAwardSeasonXp('completeRoutine');
                    }
                    offlineQueueManager.removeFromQueue(item.id);
                    syncedCount++;
                } else if (item.type === 'game') {
                    // Sync game completion
                    const game = PUTTING_GAMES.find(g => g.id === item.data.gameId);
                    if (game && currentUser) {
                        gameTracker.startGame(game);
                        await gameTracker.completeGame(item.data.scoreData, item.data.targetUserId);
                        // Award Season XP when offline game syncs back
                        await this._safeAwardSeasonXp('playGame');
                    }
                    offlineQueueManager.removeFromQueue(item.id);
                    syncedCount++;
                } else if (item.type === 'bulk_session') {
                    // Sync bulk/multiplayer session
                    const data = item.data;
                    const timestamp = this._offlineTimestamp(data);
                    const sessionData = {
                        distance: data.distance,
                        makes: data.makes,
                        attempts: data.attempts,
                        percentage: data.percentage,
                        points: data.points,
                        date: data.date,
                        timestamp,
                        duration: data.duration,
                        disc: data.disc,
                        notes: data.notes
                    };
                    
                    if (data.playerId === currentUser?.id) {
                        await userManager.addSession(sessionData);
                        // Award Season XP when offline bulk session syncs back
                        await this._safeAwardSeasonXp('practiceSession');
                    } else {
                        // Save for other player as pending
                        const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        
                        // Save to YOUR account (for your records, excluded from stats)
                        const yourRecord = {
                            id: sessionId,
                            userId: currentUser.id,
                            forUserId: data.playerId,
                            forUserName: data.playerName || 'User',
                            ...sessionData,
                            loggedBy: currentUser.id,
                            loggedByName: currentUser.displayName,
                            excludeFromStats: true
                        };
                        await storageManager.set(`users/${currentUser.id}/sessions`, sessionId, yourRecord);
                        
                        // Save to THEIR account as pending
                        const theirSession = {
                            id: sessionId,
                            userId: data.playerId,
                            ...sessionData,
                            loggedBy: data.loggedById || currentUser.id,
                            loggedByName: data.loggedByName || currentUser.displayName,
                            pending: true,
                            excludeFromStats: true
                        };
                        await storageManager.set(`users/${data.playerId}/sessions`, sessionId, theirSession);
                    }
                    offlineQueueManager.removeFromQueue(item.id);
                    syncedCount++;
                } else if (item.type === 'bulk_routine') {
                    // Sync bulk/multiplayer routine (simplified - saves for current user only when offline)
                    const data = item.data;
                    if (data.playerId === currentUser?.id) {
                        const timestamp = this._offlineTimestamp(data);
                        const completion = {
                            routineId: data.routineId,
                            routineName: data.routineName,
                            date: data.date,
                            timestamp,
                            duration: data.duration,
                            drills: data.drillScores,
                            disc: data.disc,
                            notes: data.notes,
                            completed: true
                        };
                        await storageManager.saveRoutineCompletion(currentUser.id, completion);
                        
                        // Increment routine's timesCompleted counter
                        if (data.routineId) {
                            await storageManager.incrementRoutineCompletion(data.routineId);
                        }
                        
                        currentUser.totalRoutines = (currentUser.totalRoutines || 0) + 1;
                        // Add makes/putts from routine drills
                        const routineMakes = data.drillScores?.reduce((sum, d) => sum + (d.makes || 0), 0) || 0;
                        const routineAttempts = data.drillScores?.reduce((sum, d) => sum + (d.attempts || 0), 0) || 0;
                        currentUser.totalMakes = (currentUser.totalMakes || 0) + routineMakes;
                        currentUser.totalPutts = (currentUser.totalPutts || 0) + routineAttempts;
                        await storageManager.saveUser(currentUser);
                        // Award Season XP when offline bulk routine syncs back
                        await this._safeAwardSeasonXp('completeRoutine');
                    }
                    offlineQueueManager.removeFromQueue(item.id);
                    syncedCount++;
                } else if (item.type === 'bulk_game') {
                    // Sync bulk/multiplayer game (simplified - saves for current user only when offline)
                    const data = item.data;
                    if (data.playerId === currentUser?.id) {
                        const game = PUTTING_GAMES.find(g => g.id === data.gameId);
                        if (game) {
                            gameTracker.startGame(game);
                            await gameTracker.completeGame({
                                score: data.score,
                                playerCount: data.playerCount,
                                notes: data.notes
                            });
                            // Award Season XP when offline bulk game syncs back
                            await this._safeAwardSeasonXp('playGame');
                        }
                    }
                    offlineQueueManager.removeFromQueue(item.id);
                    syncedCount++;
                }
            } catch (error) {
                console.error('Failed to sync item:', item, error);
                offlineQueueManager.markAttempt(item.id);
                failedCount++;
            }
        }

        if (syncedCount > 0) {
            this.showToast({
                type: 'success',
                title: '✅ Synced!',
                message: `${syncedCount} activities synced successfully`,
                duration: 4000
            });
            // Reload data
            await userManager.reloadCurrentUser();
            await userManager.loadSessions();
            await this.loadLeaderboard();
            this.render();
        }

        if (failedCount > 0) {
            this.showToast({
                type: 'error',
                title: 'Sync Failed',
                message: `${failedCount} activities failed to sync. Will retry later.`,
                duration: 5000
            });
        }
    }

    /**
     * Show toast notification
     * @param {Object} options - Toast configuration
     */
    showToast(optionsOrTitle, typeIfString = 'info') {
        // Handle both string and object arguments
        let options;
        if (typeof optionsOrTitle === 'string') {
            options = { title: optionsOrTitle, type: typeIfString };
        } else {
            options = optionsOrTitle || {};
        }

        const {
            type = 'info',
            title = 'Notification',
            message = '',
            duration = 4000,
            icon = null
        } = options;

        // Auto-select icon based on type if not provided
        const iconMap = {
            success: '✅',
            error: '❌',
            warning: '⚠️',
            info: 'ℹ️',
            achievement: '🏆',
            challenge: '⚔️',
            live: '🔴'
        };
        const displayIcon = icon || iconMap[type] || '📢';

        // Add to notifications list (persists in panel)
        const notification = {
            id: Date.now(),
            type: type,
            icon: displayIcon,
            text: title + (message ? `: ${message}` : ''),
            time: 'Just now',
            read: false,
            timestamp: new Date().toISOString()
        };

        // Add to beginning of notifications array
        if (!this.state.allNotifications) this.state.allNotifications = [];
        this.state.allNotifications.unshift(notification);

        // Update unread count
        this.state.unreadNotifications = this.state.allNotifications.filter(n => !n.read);

        // Keep only last 50 notifications
        if (this.state.allNotifications.length > 50) {
            this.state.allNotifications = this.state.allNotifications.slice(0, 50);
        }

        // Update badge counts in UI without full re-render
        this.updateNotificationBadges();

        // Still show brief toast for immediate feedback (shorter duration).
        // Errors and warnings also show their message: when signed out there is no
        // notification panel, so the title alone would hide the reason.
        const showMessage = (type === 'error' || type === 'warning') ? message : '';
        this.showBriefToast(displayIcon, title, type, showMessage, duration);
    }

    /**
     * Show a brief toast notification (visual feedback only)
     */
    showBriefToast(icon, title, type = 'info', message = '', duration = 2000) {
        // Create container if it doesn't exist
        let container = document.getElementById('toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }

        // Create toast
        const toast = document.createElement('div');
        toast.className = `toast ${type} brief${message ? ' has-message' : ''}`;
        toast.innerHTML = `
            <span class="toast-icon">${icon}</span>
            <span class="toast-title">${title}</span>
        `;
        if (message) {
            const msg = document.createElement('span');
            msg.className = 'toast-message';
            msg.textContent = String(message);
            toast.appendChild(msg);
            toast.setAttribute('role', 'alert');
        }

        // Add to container
        container.appendChild(toast);

        // Animate in
        setTimeout(() => toast.classList.add('show'), 50);

        // Animate out quickly (errors with a message stay long enough to read)
        const visibleMs = message ? Math.max(duration || 0, 5000) : 2000;
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, visibleMs);
    }

    /**
     * Update notification badge counts without full re-render
     */
    updateNotificationBadges() {
        const count = this.state.unreadNotifications?.length || 0;
        const badgeIds = [
            'notificationsBtn', 'notificationsBtnRoutines', 'notificationsBtnGames',
            'notificationsBtnLeaderboard', 'notificationsBtnAchievements', 'notificationsBtnStats'
        ];

        badgeIds.forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                let badge = btn.querySelector('.section-badge');
                if (count > 0) {
                    if (!badge) {
                        badge = document.createElement('span');
                        badge.className = 'section-badge';
                        btn.appendChild(badge);
                    }
                    badge.textContent = count > 9 ? '9+' : count;
                } else if (badge) {
                    badge.remove();
                }
            }
        });
    }

    /**
     * Handle authentication state changes
     * @param {Object} firebaseUser - Firebase user object
     */
    async onAuthStateChange(firebaseUser) {
        try {
            this.state.loading = true;
            this.render();

            if (firebaseUser) {
                // User is signed in - initialize user first
                await userManager.initializeUser(firebaseUser);

                // Apply saved background for this user
                const user = userManager.getCurrentUser();
                if (user) {
                    backgroundManager.init(user);
                }

                // Auto-detect timezone if not set
                if (user && !user.timezone) {
                    try {
                        user.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Phoenix';
                        await storageManager.updateUser(user.id, { timezone: user.timezone });
                        console.log(`🕐 Auto-detected timezone: ${user.timezone}`);
                    } catch (e) {
                        console.warn('Could not auto-detect timezone:', e);
                    }
                }

                // Initialize real-time updates
                realTimeManager.initialize(firebaseUser.uid, {
                    onPendingSessionsUpdate: (sessions) => this.handlePendingSessionsUpdate(sessions),
                    onPendingRoutinesUpdate: (routines) => this.handlePendingRoutinesUpdate(routines),
                    onPendingGamesUpdate: (games) => this.handlePendingGamesUpdate(games),
                    onLeaderboardUpdate: (leaderboard) => this.handleLeaderboardUpdate(leaderboard),
                    onH2HChallengesUpdate: (challenges, newOnes) => this.handleH2HChallengeAlert(challenges, newOnes),
                    onFriendChallengesUpdate: (challenges, newOnes) => this.handleFriendChallengeAlert(challenges, newOnes),
                    onFriendRequestsUpdate: (requests, newOnes) => this.handleFriendRequestAlert(requests, newOnes),
                    onLiveSessionUpdate: (session, isNew) => this.handleLiveSessionUpdate(session, isNew)
                });

                // Stop loading immediately, show app
                this.state.loading = false;
                this.state.error = null;
                this.render();

                // Check time-based achievements on every login (account-age gates
                // like "Committed" only fire here for users who aren't actively
                // logging sessions — this is the only reliable trigger for them).
                achievementManager.checkTimeBasedAchievements(user).catch(err => {
                    console.warn('Time-based achievement check failed (non-critical):', err);
                });

                // Load other data in background (don't await)
                this.loadDataInBackground()
                    .catch(err => {
                        console.error('Background data load error:', err);
                    })
                    .then(() => this.syncPendingOfflineOnStart())
                    .then(() => pushManager.syncNative())
                    .catch(() => { /* reminders refresh is best effort */ });

            } else {
                // User is signed out
                realTimeManager.cleanup();
                userManager.clearUser();
                this.state.leaderboard = [];
                this.state.friends = [];
                this.state.loading = false;
                this.render();
            }

        } catch (error) {
            console.error('❌ Auth state change error:', error);
            this.state.error = error.message;
            this.state.loading = false;
            this.render();
        }
    }

    /**
     * Load data in background without blocking UI
     */
    /**
     * Refresh date-bound data (daily/weekly challenge, season) when the local
     * calendar day changes while the app is open, e.g. over midnight on Dec 31
     * or at a quarter/season boundary. Without this, the app keeps showing the
     * previous day's challenge and the previous season until a manual reload.
     */
    startDayRolloverWatcher() {
        if (this._dayWatcherStarted) return;
        this._dayWatcherStarted = true;
        const dayKey = () => {
            const d = new Date();
            return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        };
        this._lastDayKey = dayKey();
        const check = async () => {
            try {
                if (!userManager.getCurrentUser()) return;
                const now = dayKey();
                if (now === this._lastDayKey) return;
                // Don't yank the UI out from under someone who is mid-score;
                // try again on the next tick instead.
                const busy = document.querySelector('.modal-overlay, .gs-overlay, .simple-scorer-overlay, .bulk-wizard-overlay');
                this._lastDayKey = now;
                await Promise.allSettled([
                    challengeManager.loadWeeklyChallenge(),
                    this.loadDailyChallenge(),
                    this.loadPhase5Data()
                ]);
                if (busy) {
                    this._pendingDayRender = true;
                } else {
                    this.render();
                }
            } catch (error) {
                console.error('Day rollover refresh failed:', error);
            }
        };
        const flushPending = () => {
            if (this._pendingDayRender && !document.querySelector('.modal-overlay, .gs-overlay, .simple-scorer-overlay, .bulk-wizard-overlay')) {
                this._pendingDayRender = false;
                this.render();
            }
        };
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) check();
        });
        setInterval(() => { check(); flushPending(); }, 60000);
    }

    async loadDataInBackground() {
        this.startDayRolloverWatcher();
        try {
            // Load in parallel with timeouts
            await Promise.allSettled([
                Promise.race([
                    challengeManager.loadWeeklyChallenge(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Challenge timeout')), 3000))
                ]),
                Promise.race([
                    this.loadLeaderboard(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Leaderboard timeout')), 3000))
                ]),
                Promise.race([
                    this.loadRecentPractice(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Practice timeout')), 3000))
                ]),
                Promise.race([
                    this.loadSocialData(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Social timeout')), 3000))
                ]),
                Promise.race([
                    this.loadCustomRoutines(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Custom routines timeout')), 3000))
                ]),
                Promise.race([
                    this.loadCustomGames(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Custom games timeout')), 3000))
                ]),
                Promise.race([
                    achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Achievements timeout')), 3000))
                ]),
                Promise.race([
                    this.loadDailyChallenge(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Daily challenge timeout')), 3000))
                ]),
                // Phase 5: Teams & Season
                Promise.race([
                    this.loadPhase5Data(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Phase 5 data timeout')), 3000))
                ]),
                // Coaching Engine
                Promise.race([
                    this.initCoachingUI(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Coaching UI timeout')), 5000))
                ])
            ]);

            // Check if new user and show onboarding flow
            const user = userManager.getCurrentUser();
            if (user && user.totalSessions === 0 && user.totalRoutines === 0 && user.totalGames === 0) {
                const hasTutorialAchievement = user.achievements?.includes('tutorial_complete');
                if (!hasTutorialAchievement) {
                    setTimeout(() => {
                        this.state.showOnboarding = true;
                        this.state.onboardingStep = 1;
                        this.state.onboardingData = { displayName: user.displayName || '' };
                        this.render();
                    }, 800);
                }
            }

            // Re-render after background data loads (but not if modal is open)
            if (!this.state.showProfileModal) {
                this.render();
            } else {
                console.log('⏭️ Skipping post-background-load render - profile modal is open');
            }
            
            // Sync user stats from all loaded activities (fixes stale totalMakes/totalPutts)
            await this.syncUserStatsFromActivities();
        } catch (error) {
            console.error('Background load error:', error);
        }
    }
    
    /**
     * Sync user's totalMakes and totalPutts from all loaded activities
     * This ensures the stored values include sessions, routines, and games
     */
    async syncUserStatsFromActivities() {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            
            const sessions = userManager.sessions || [];
            const routines = this.state.recentRoutines || [];
            const games = this.state.recentGames || [];
            
            let totalMakes = 0;
            let totalPutts = 0;
            
            // Count sessions (exclude those logged for others)
            sessions.forEach(s => {
                if (!s.excludeFromStats && !s.pending) {
                    totalMakes += s.makes || 0;
                    totalPutts += s.attempts || 0;
                }
            });
            
            // Count routines (exclude those logged for others)
            routines.forEach(r => {
                if (!r.excludeFromStats && !r.pending) {
                    if (r.totalStats) {
                        totalMakes += r.totalStats.totalMakes || 0;
                        totalPutts += r.totalStats.totalAttempts || 0;
                    } else if (r.drillScores) {
                        r.drillScores.forEach(d => {
                            totalMakes += d.makes || 0;
                            totalPutts += d.attempts || 0;
                        });
                    }
                }
            });
            
            // Count games (exclude those logged for others)
            games.forEach(g => {
                if (!g.excludeFromStats && !g.pending) {
                    totalMakes += g.totalMakes || 0;
                    totalPutts += g.totalAttempts || 0;
                }
            });
            
            // Check if stored values differ
            const storedMakes = user.totalMakes || 0;
            const storedPutts = user.totalPutts || 0;
            
            if (totalMakes !== storedMakes || totalPutts !== storedPutts) {
                console.log('🔄 Syncing user stats:', {
                    old: { makes: storedMakes, putts: storedPutts },
                    new: { makes: totalMakes, putts: totalPutts }
                });
                
                user.totalMakes = totalMakes;
                user.totalPutts = totalPutts;
                
                // Save to Firebase
                await storageManager.saveUser(user);
                
                // Re-render to show updated stats
                this.render();
            }
        } catch (error) {
            console.error('Error syncing user stats:', error);
        }
    }

    /**
     * Load daily challenge
     */
    async loadDailyChallenge() {
        try {
            this.state.dailyChallenge = await insightsManager.getDailyChallenge();
        } catch (error) {
            console.error('Error loading daily challenge:', error);
        }
    }

    /**
     * Load Phase 5 data: Season progress, Team, ELO leaderboard
     */
    async loadPhase5Data() {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;

            // Initialize teamsLeaguesManager with Firebase db
            if (window.firebase && window.firebase.firestore) {
                teamsLeaguesManager.setDb(window.firebase.firestore());
            }

            // Load season info and progress
            this.state.currentSeason = teamsLeaguesManager.getCurrentSeason();
            this.state.seasonProgress = await teamsLeaguesManager.getSeasonProgress(user.id);
            // Season level achievements read user.seasonXp; keep it in sync with the
            // current season's XP (it resets each quarter).
            user.seasonXp = this.state.seasonProgress?.xp || 0;

            // Load user's team
            this.state.userTeam = await teamsLeaguesManager.getUserTeam(user.id);

            // Load ELO leaderboard
            this.state.eloLeaderboard = await teamsLeaguesManager.getEloLeaderboard(50);
            // Track user's best ELO rank for achievements
            await this.updateBestLeaderboardRank('elo');

            // Load Season XP leaderboard
            this.state.seasonXpLeaderboard = await teamsLeaguesManager.getSeasonXpLeaderboard(50);
            // Track user's best Season rank for achievements
            await this.updateBestLeaderboardRank('season');

            // Load Putter Rating leaderboard
            this.state.putterRatingLeaderboard = await teamsLeaguesManager.getPutterRatingLeaderboard(50);

            // Load team leaderboard
            this.state.teamLeaderboard = await teamsLeaguesManager.getTeamLeaderboard(50);

            // Always load pending team invites (even if user has a team, they might have left)
            this.state.teamInvites = await teamsLeaguesManager.getTeamInvites(user.id);
            console.log('📬 Team invites loaded:', this.state.teamInvites);

            // Load public teams if user doesn't have a team
            if (!this.state.userTeam) {
                this.state.publicTeams = await teamsLeaguesManager.getPublicTeams(20);
            } else {
                // Load team activity
                this.state.teamActivity = await teamsLeaguesManager.getTeamActivity(this.state.userTeam.id);
            }

            console.log('✅ Phase 5 data loaded:', {
                season: this.state.currentSeason?.name,
                seasonLevel: this.state.seasonProgress?.level,
                team: this.state.userTeam?.name,
                eloLeaderboardCount: this.state.eloLeaderboard?.length,
                teamLeaderboardCount: this.state.teamLeaderboard?.length,
                teamInvites: this.state.teamInvites?.length || 0
            });
        } catch (error) {
            console.error('Error loading Phase 5 data:', error);
        }
    }

    /**
     * Load user's friends
     */
    async loadFriends() {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;

            this.state.friends = await storageManager.getFriends(user.id);
        } catch (error) {
            console.error('Error loading friends:', error);
            this.state.friends = [];
        }
    }

    /**
     * Load leaderboard data
     */
    async loadLeaderboard() {
        try {
            this.state.leaderboard = await storageManager.getLeaderboard();
            
            // Track user's best rank for achievements
            await this.updateBestLeaderboardRank('points');
        } catch (error) {
            console.error('Error loading leaderboard:', error);
        }
    }

    /**
     * Track user's best leaderboard rank for achievements
     * Updates bestPointsRank, bestEloRank, or bestSeasonRank when user achieves a new best
     */
    async updateBestLeaderboardRank(type = 'points') {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            
            // Get the appropriate leaderboard based on type
            let leaderboard;
            if (type === 'elo') {
                leaderboard = this.state.eloLeaderboard || [];
            } else if (type === 'season') {
                leaderboard = this.state.seasonXpLeaderboard || [];
            } else {
                leaderboard = this.state.leaderboard || [];
            }
            
            const userIndex = leaderboard.findIndex(p => p.id === user.id);
            
            if (userIndex === -1) return; // User not on leaderboard
            
            const currentRank = userIndex + 1;
            const fieldName = type === 'points' ? 'bestPointsRank' : 
                              type === 'elo' ? 'bestEloRank' : 'bestSeasonRank';
            
            const currentBest = user[fieldName] || 999999;
            
            if (currentRank < currentBest) {
                await storageManager.updateUser(user.id, { [fieldName]: currentRank });
                user[fieldName] = currentRank;
                console.log(`🏆 New best ${type} rank: #${currentRank}`);
                
                // Check for leaderboard achievements
                const { achievementManager } = await import('./modules/achievements.js');
                if (achievementManager) {
                    await achievementManager.checkLeaderboardAchievements(currentRank);
                }
            }
        } catch (error) {
            console.error('Error updating best leaderboard rank:', error);
        }
    }

    /**
     * Load recent practice activities (routines and games)
     */
    async loadRecentPractice() {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;

            // Load routines
            const routines = await storageManager.getRoutineCompletions(user.id);
            this.state.recentRoutines = routines || [];

            // DEBUG: Check for pending routines
            const pendingRoutines = (routines || []).filter(r => r.pending);
            const loggedByOtherRoutines = (routines || []).filter(r => r.loggedBy && r.loggedBy !== user.id);
            console.log('📋 Loaded routines:', {
                total: this.state.recentRoutines.length,
                pending: pendingRoutines.length,
                loggedByOther: loggedByOtherRoutines.length,
                pendingRoutines: pendingRoutines.map(r => ({
                    id: r.id,
                    name: r.routineName,
                    pending: r.pending,
                    loggedBy: r.loggedBy,
                    userId: r.userId,
                    forUserId: r.forUserId
                }))
            });

            // Load games
            const games = await storageManager.getGameCompletions(user.id);
            this.state.recentGames = games || [];

            // DEBUG: Check for pending games
            const pendingGames = (games || []).filter(g => g.pending);
            const loggedByOtherGames = (games || []).filter(g => g.loggedBy && g.loggedBy !== user.id);
            console.log('🎮 Loaded games:', {
                total: this.state.recentGames.length,
                pending: pendingGames.length,
                loggedByOther: loggedByOtherGames.length,
                pendingGames: pendingGames.map(g => ({
                    id: g.id,
                    name: g.gameName,
                    pending: g.pending,
                    loggedBy: g.loggedBy,
                    userId: g.userId,
                    forUserId: g.forUserId
                }))
            });

        } catch (error) {
            console.error('Error loading recent practice:', error);
            this.state.recentRoutines = [];
            this.state.recentGames = [];
        }
    }

    /**
     * Handle real-time pending sessions update
     */
    handlePendingSessionsUpdate(sessions) {
        const currentPending = (userManager.sessions || []).filter(s => s.pending);
        const newItems = sessions.filter(s => !currentPending.find(c => c.id === s.id));

        if (newItems.length > 0) {
            newItems.forEach(item => {
                this.showToast({
                    type: 'info',
                    title: '📬 New Activity',
                    message: `${item.loggedByName || 'Someone'} logged a session for you!`,
                    duration: 5000
                });
            });
        }

        userManager.sessions = [
            ...(userManager.sessions || []).filter(s => !s.pending),
            ...sessions
        ];

        // Don't re-render if profile modal is open to prevent freeze
        // Don't re-render if wizard is open - would destroy wizard event listeners
        if (this.state.currentView === 'practice' && !this.state.showProfileModal && !this.state.showBulkLogWizard && !this.state.showBulkLogModal) {
            this.render();
        }
    }

    /**
     * Handle real-time pending routines update
     */
    handlePendingRoutinesUpdate(routines) {
        const currentPending = this.state.recentRoutines.filter(r => r.pending);
        const newItems = routines.filter(r => !currentPending.find(c => c.id === r.id));

        if (newItems.length > 0) {
            newItems.forEach(item => {
                this.showToast({
                    type: 'info',
                    title: '📬 New Activity',
                    message: `${item.loggedByName || 'Someone'} logged a routine for you!`,
                    duration: 5000
                });
            });
        }

        this.state.recentRoutines = [
            ...this.state.recentRoutines.filter(r => !r.pending),
            ...routines
        ];

        // Don't re-render if profile modal is open to prevent freeze
        // Don't re-render if wizard is open - would destroy wizard event listeners
        if (this.state.currentView === 'practice' && !this.state.showProfileModal && !this.state.showBulkLogWizard && !this.state.showBulkLogModal) {
            this.render();
        }
    }

    /**
     * Handle real-time pending games update
     */
    handlePendingGamesUpdate(games) {
        const currentPending = this.state.recentGames.filter(g => g.pending);
        const newItems = games.filter(g => !currentPending.find(c => c.id === g.id));

        if (newItems.length > 0) {
            newItems.forEach(item => {
                this.showToast({
                    type: 'info',
                    title: '📬 New Activity',
                    message: `${item.loggedByName || 'Someone'} logged a game for you!`,
                    duration: 5000
                });
            });
        }

        this.state.recentGames = [
            ...this.state.recentGames.filter(g => !g.pending),
            ...games
        ];

        // Don't re-render if profile modal is open to prevent freeze
        // Don't re-render if wizard is open - would destroy wizard event listeners
        if (this.state.currentView === 'practice' && !this.state.showProfileModal && !this.state.showBulkLogWizard && !this.state.showBulkLogModal) {
            this.render();
        }
    }

    /**
     * Handle real-time leaderboard update
     */
    handleLeaderboardUpdate(leaderboard) {
        this.state.leaderboard = leaderboard;

        if (this.state.currentView === 'leaderboard') {
            this.render();
        }
    }

    /**
     * Handle real-time friend challenge alert
     */
    handleFriendChallengeAlert(allPending, newChallenges) {
        if (newChallenges.length > 0) {
            newChallenges.forEach(c => {
                this.showToast({
                    type: 'challenge',
                    title: '🎯 New Challenge!',
                    message: `${c.fromDisplayName || 'Someone'} challenged you: ${c.description || 'Beat my score!'}`,
                    duration: 8000
                });
            });

            this.loadSocialData().then(() => {
                this.updateNotificationBadges();
                if (this.state.currentView === 'practice' && !this.state.showBulkLogWizard && !this.state.showBulkLogModal) {
                    this.render();
                }
            });
        }
    }

    /**
     * Handle real-time friend request alert
     */
    handleFriendRequestAlert(allPending, newRequests) {
        if (newRequests.length > 0) {
            newRequests.forEach(r => {
                this.showToast({
                    type: 'info',
                    title: '👥 Friend Request!',
                    message: `${r.fromDisplayName || 'Someone'} wants to be your friend!`,
                    duration: 6000
                });
            });

            this.loadSocialData().then(() => {
                this.updateNotificationBadges();
                if (this.state.currentView === 'practice' && !this.state.showBulkLogWizard && !this.state.showBulkLogModal) {
                    this.render();
                }
            });
        }
    }

    /**
     * Get total pending count
     */
    getPendingCount() {
        const pendingSessions = (userManager.sessions || []).filter(s => s.pending).length;
        const pendingRoutines = this.state.recentRoutines.filter(r => r.pending).length;
        const pendingGames = this.state.recentGames.filter(g => g.pending).length;
        return pendingSessions + pendingRoutines + pendingGames;
    }

    /**
     * Handle user login with Google
     */
    async handleLogin() {
        try {
            const result = await authManager.signInWithGoogle();
            // null = user cancelled, not an error
            if (!result) return;
            // onAuthStateChange will handle the rest
        } catch (error) {
            console.error('Login error:', error);
            this.showCustomAlert('Login failed: ' + error.message, 'error');
        }
    }

    /**
     * Handle user login with Apple
     */
    async handleAppleLogin() {
        try {
            const result = await authManager.signInWithApple();
            // null = user cancelled, not an error
            if (!result) return;
            // onAuthStateChange will handle the rest
        } catch (error) {
            console.error('Apple login error:', error);
            this.showCustomAlert('Login failed: ' + error.message, 'error');
        }
    }

    /**
     * Handle email/password authentication
     */
    async handleEmailAuth(event) {
        event.preventDefault();

        // CRITICAL: Prevent duplicate submissions
        if (this.isProcessingAuth) {
            return;
        }

        this.isProcessingAuth = true;
        console.trace('Call stack:');

        try {
            const email = document.getElementById('emailInput').value;
            const password = document.getElementById('passwordInput').value;

            if (this.state.isSignUp) {
                const displayName = document.getElementById('displayNameInput').value;
                if (!displayName || displayName.trim().length < 2) {
                    throw new Error('Please enter a valid display name (at least 2 characters)');
                }
                await authManager.signUpWithEmail(email, password, displayName);
            } else {
                await authManager.signInWithEmail(email, password);
            }
            // onAuthStateChange will handle the rest
        } catch (error) {
            console.error('Email auth error:', error);
            this.showCustomAlert('Authentication failed: ' + error.message, 'error');
        } finally {
            // Release the lock after a delay to ensure Firebase has processed
            setTimeout(() => {
                this.isProcessingAuth = false;
                console.log('🔓 Auth processing flag released');
            }, 2000);
        }
    }

    /**
     * Handle user logout
     */
    async handleLogout() {
        try {
            await authManager.signOut();
            // onAuthStateChange will handle cleanup
        } catch (error) {
            console.error('Logout error:', error);
            this.showCustomAlert('Logout failed: ' + error.message, 'error');
        }
    }

    /**
     * Add a new practice session
     */
    async addSession() {
        try {
            await userManager.addSession(this.newSession);

            // Reload user to ensure consistency (even though addSession updates in-memory user)
            await userManager.reloadCurrentUser();

            // Award season XP for practice session
            await this.awardSeasonXp('practiceSession');

            // Check for challenge completion
            const latestSession = userManager.sessions[0];
            console.warn('=== CHALLENGE UPDATE START ===');
            console.warn('Session points:', latestSession?.points);
            
            try {
                await challengeManager.checkChallengeCompletion(latestSession);
            } catch (ccError) {
                console.error('Challenge completion error:', ccError);
            }

            // Update H2H challenges if any are active
            console.warn('H2H count:', this.state.h2hChallenges?.length || 0);
            console.warn('Friend challenges count:', this.state.challenges?.length || 0);
            
            try {
                await this.updateActiveH2HChallenges(latestSession);
            } catch (h2hError) {
                console.error('H2H update error:', h2hError);
            }

            // Update regular friend challenges if any are active
            try {
                await this.updateActiveFriendChallenges(latestSession);
            } catch (friendError) {
                console.error('Friend challenge error:', friendError);
            }
            
            console.warn('=== CHALLENGE UPDATE END ===');

            // Check for new achievements and show splash
            const prevAchievements = userManager.getCurrentUser()?.achievements ? [...(userManager.getCurrentUser().achievements)] : [];
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
            if (newAchievements && newAchievements.length > 0) {
                this.showAchievementSplash(newAchievements[0]);
                // Check if any new achievement unlocks a background
                const updatedUser = userManager.getCurrentUser();
                const newBgUnlocks = backgroundManager.checkNewUnlocks(updatedUser, prevAchievements);
                if (newBgUnlocks.length > 0) {
                    setTimeout(() => this.showBgUnlockToast(newBgUnlocks[0]), 3500);
                }
            }

            // Reload user again after achievements to ensure points are updated
            await userManager.reloadCurrentUser();

            // Reload leaderboard
            await this.loadLeaderboard();

            // Reload social data to get updated challenge scores
            await this.loadSocialData();

            // Reset form and close modal
            this.state.showAddSession = false;
            this.newSession = {
                date: getLocalDateString(),
                distance: '10',
                makes: '',
                attempts: '',
                routineName: null
            };

            this.render();

        } catch (error) {
            console.error('Error adding session:', error);
            showFirebaseError(this, error, 'add session');
        }
    }

    /**
     * Update active regular (friend) challenges with new session data
     */
    async updateActiveFriendChallenges(session) {
        const user = userManager.getCurrentUser();
        if (!user) {
            console.log('❌ Friend challenge update: No user');
            return;
        }

        console.log('🔄 updateActiveFriendChallenges called:', {
            userId: user.id,
            userName: user.displayName,
            challengesCount: this.state.challenges?.length || 0,
            session: session
        });

        const activeChallenges = (this.state.challenges || []).filter(c => c.status === 'active');
        console.log('🔄 Active friend challenges:', activeChallenges.length);
        
        if (activeChallenges.length === 0) {
            console.log('❌ No active friend challenges found');
            return;
        }
        
        for (const challenge of activeChallenges) {
            const isParticipant = challenge.fromUserId === user.id || challenge.toUserId === user.id;
            console.log('🔄 Checking friend challenge:', {
                challengeId: challenge.id,
                fromUserId: challenge.fromUserId,
                fromDisplayName: challenge.fromDisplayName,
                toUserId: challenge.toUserId,
                toDisplayName: challenge.toDisplayName,
                currentUserId: user.id,
                currentUserName: user.displayName,
                isParticipant,
                userIsFrom: challenge.fromUserId === user.id,
                userIsTo: challenge.toUserId === user.id
            });
            
            // Check if user is part of this challenge
            if (isParticipant) {
                const sessionData = {
                    id: session.id || `session_${Date.now()}`,
                    date: session.date || getLocalDateString(),
                    distance: session.distance || 0,
                    makes: session.makes || 0,
                    attempts: session.attempts || 0,
                    points: session.points || 0
                };
                
                console.log('✅ Updating friend challenge:', challenge.id, 'with session:', sessionData);
                const result = await storageManager.updateChallengeScore(challenge.id, user.id, sessionData);
                
                // If challenge completed, handle win XP and revalidate achievements
                // for current user (winner or loser) — competition achievements may
                // no longer be valid after the result is determined
                if (result && result.winnerId) {
                    if (result.winnerId === user.id) {
                        console.log('🏆 User won friend challenge! Awarding XP...');
                        await this.awardSeasonXp('winH2H');
                        this.showCustomAlert(`🏆 You won the challenge! +${SEASON_CONFIG.xpRewards.winH2H} Season XP`, 'success');
                    }
                    try {
                        const revokedFromChallenge = await achievementManager.revalidateAchievements(
                            this.state.recentRoutines || [],
                            this.state.recentGames || []
                        );
                        if (revokedFromChallenge?.length > 0) {
                            console.log(`🔻 Revoked ${revokedFromChallenge.length} achievement(s) after challenge result:`, revokedFromChallenge);
                            for (const ach of revokedFromChallenge) {
                                await teamsLeaguesManager.removeSeasonXp(user.id, 'earnAchievement', null, null, `ach_${typeof ach === 'string' ? ach : ach?.id}`);
                            }
                        }
                    } catch (revalErr) {
                        console.warn('Challenge achievement revalidation failed (non-critical):', revalErr);
                    }
                    // Reload ELO leaderboard to reflect changes
                    this.state.eloLeaderboard = await teamsLeaguesManager.getEloLeaderboard(50);
                }
            } else {
                console.log('❌ User not participant in challenge:', challenge.id);
            }
        }
        
        // Refresh challenges from server to get updated scores
        console.log('🔄 Refreshing challenges from server...');
        this.state.challenges = await storageManager.getChallenges(user.id);
        console.log('✅ Challenges refreshed:', this.state.challenges?.length || 0);
    }

    /**
     * Remove a session from all active friend challenges (when session is deleted)
     * @param {string} sessionId - Session ID to remove
     */
    async removeSessionFromChallenges(sessionId) {
        const user = userManager.getCurrentUser();
        if (!user) {
            console.log('❌ removeSessionFromChallenges: No user');
            return;
        }

        console.log('🗑️ removeSessionFromChallenges called:', {
            sessionId,
            userId: user.id,
            challengesCount: this.state.challenges?.length || 0
        });

        const activeChallenges = (this.state.challenges || []).filter(c => c.status === 'active');
        
        if (activeChallenges.length === 0) {
            console.log('ℹ️ No active friend challenges to update');
            return;
        }

        for (const challenge of activeChallenges) {
            if (challenge.fromUserId === user.id || challenge.toUserId === user.id) {
                console.log('🗑️ Removing session from challenge:', challenge.id);
                await storageManager.removeSessionFromChallenge(challenge.id, user.id, sessionId);
            }
        }

        // Refresh challenges from server to get updated scores
        this.state.challenges = await storageManager.getChallenges(user.id);
        console.log('✅ Challenges refreshed after session removal');
    }

    /**
     * Helper function to update all active challenges after any activity
     * @param {Object} activityData - Activity data with points, makes, attempts, date
     * @param {string} activityType - Type of activity: 'session', 'routine', 'game'
     */
    async updateChallengesAfterActivity(activityData, activityType = 'session') {
        try {
            const sessionLikeData = {
                id: activityData.id || `${activityType}_${Date.now()}`,
                date: activityData.date || getLocalDateString(),
                points: activityData.points || 0,
                makes: activityData.makes || 0,
                attempts: activityData.attempts || activityData.makes || 0,
                distance: activityData.distance || 0
            };
            
            console.warn(`=== ${activityType.toUpperCase()} CHALLENGE UPDATE ===`);
            console.warn('Points:', sessionLikeData.points);
            console.warn('H2H count:', this.state.h2hChallenges?.length || 0);
            console.warn('Friend challenges count:', this.state.challenges?.length || 0);
            
            await this.updateActiveH2HChallenges(sessionLikeData);
            await this.updateActiveFriendChallenges(sessionLikeData);
            
            // Check weekly challenge completion
            try {
                await challengeManager.checkChallengeCompletion(sessionLikeData);
            } catch (ccError) {
                console.error('Weekly challenge completion error:', ccError);
            }
            
            // Check daily challenge progress
            try {
                const dailyResult = await insightsManager.checkDailyChallengeProgress({
                    distance: sessionLikeData.distance,
                    makes: sessionLikeData.makes,
                    attempts: sessionLikeData.attempts,
                    percentage: sessionLikeData.attempts > 0 ? (sessionLikeData.makes / sessionLikeData.attempts) * 100 : 0
                });

                if (dailyResult?.completed) {
                    this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                    this.showCustomAlert(`🎯 Daily Challenge Complete! +${dailyResult.reward} points!`, 'success');
                    // Award season XP for daily challenge
                    await this.awardSeasonXp('dailyChallenge');
                } else {
                    this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                }
            } catch (error) {
                console.error('Error checking daily challenge:', error);
            }
            
            // Reload social data to refresh challenge scores in UI
            await this.loadSocialData();
            
            console.warn(`=== ${activityType.toUpperCase()} CHALLENGE UPDATE COMPLETE ===`);
        } catch (error) {
            console.error('Error updating challenges after activity:', error);
        }
    }

    /**
     * Delete a practice session
     * @param {string} sessionId - ID of session to delete
     */
    async deleteSession(sessionId) {
        try {
            // Find session
            const session = userManager.sessions.find(s => s.id === sessionId);
            if (!session) {
                throw new Error('Session not found');
            }

            // Show confirmation modal
            const sessionInfo = `${new Date(session.date).toLocaleDateString()} - ${session.distance}ft - ${session.makes}/${session.attempts}`;
            const confirmed = await confirmDelete(sessionInfo);

            if (!confirmed) {
                return;
            }

            // Show loading spinner
            showSpinner('Deleting session...');

            // Get activity date before deletion
            const activityDate = session.timestamp || session.date;

            // Remove session from any active friend challenges
            await this.removeSessionFromChallenges(sessionId);

            // Delete the session (removes points, makes, putts, count)
            await userManager.deleteSession(sessionId);

            // Remove Season XP if session wasn't pending
            if (!session.pending) {
                const user = userManager.getCurrentUser();
                await teamsLeaguesManager.removeSeasonXp(user.id, 'practiceSession', activityDate);
                
                // Reload practice data for revalidation
                await this.loadRecentPractice();
                
                // Recheck daily challenge - may uncomplete and remove points
                const dailyResult = await insightsManager.recheckDailyChallengeAfterDelete();
                if (dailyResult.wasCompleted && !dailyResult.isNowCompleted) {
                    console.log(`⚠️ Daily challenge uncompleted, removed ${dailyResult.pointsToRemove} points`);
                    await teamsLeaguesManager.removeSeasonXp(user.id, 'dailyChallenge', activityDate);
                    this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                }
                
                // Recheck weekly challenge - may uncomplete and remove points
                const weeklyResult = await challengeManager.recheckWeeklyChallengeAfterDelete(
                    userManager.sessions || [],
                    this.state.recentRoutines || [],
                    this.state.recentGames || []
                );
                if (weeklyResult.wasCompleted && !weeklyResult.isNowCompleted) {
                    console.log(`⚠️ Weekly challenge uncompleted, removed ${weeklyResult.pointsToRemove} points`);
                    // Remove the weekly challenge reward points
                    user.totalPoints = Math.max(0, (user.totalPoints || 0) - weeklyResult.pointsToRemove);
                    user.completedChallenges = Math.max(0, (user.completedChallenges || 0) - 1);
                    await storageManager.saveUser(user);
                    await teamsLeaguesManager.removeSeasonXp(user.id, 'weeklyChallenge', activityDate);
                }
                
                // Revalidate achievements (may revoke some)
                const revokedAchievements = await achievementManager.revalidateAchievements(
                    this.state.recentRoutines || [],
                    this.state.recentGames || []
                );
                
                // Remove XP for each revoked achievement
                for (const achievementId of revokedAchievements) {
                    await teamsLeaguesManager.removeSeasonXp(user.id, 'earnAchievement', activityDate, null, `ach_${achievementId}`);
                }
                
                // Build notification message
                let alertMessage = 'Session deleted successfully';
                const warnings = [];
                if (dailyResult.wasCompleted && !dailyResult.isNowCompleted) {
                    warnings.push('Daily challenge uncompleted');
                }
                if (weeklyResult.wasCompleted && !weeklyResult.isNowCompleted) {
                    warnings.push('Weekly challenge uncompleted');
                }
                if (revokedAchievements.length > 0) {
                    warnings.push(`${revokedAchievements.length} achievement(s) revoked`);
                }
                if (warnings.length > 0) {
                    alertMessage = `Session deleted. ${warnings.join(', ')}.`;
                }
            }

            // Reload current user to get updated totalPoints
            await userManager.reloadCurrentUser();

            // Reload leaderboard
            await this.loadLeaderboard();

            // Re-render
            this.render();

            removeSpinner();
            if (!session.pending) {
                this.showCustomAlert('Session deleted successfully', 'success');
            }

        } catch (error) {
            removeSpinner();
            console.error('Error deleting session:', error);
            showFirebaseError(this, error, 'delete session');
        }
    }

    /**
     * Accept a pending session
     */
    async acceptPendingSession(sessionId) {
        try {
            const user = userManager.getCurrentUser();
            const session = userManager.sessions.find(s => s.id === sessionId);

            if (!session) {
                throw new Error('Session not found');
            }

            if (!session.pending) {
                throw new Error('Session is not pending');
            }

            // Remove pending flag and excludeFromStats
            session.pending = false;
            session.excludeFromStats = false;

            // Update the session in Firebase
            await storageManager.set(`users/${user.id}/sessions`, sessionId, session);

            // Atomic stat increments — no race condition
            await storageManager.updateUser(user.id, {
                totalPoints: firebase.firestore.FieldValue.increment(session.points),
                totalSessions: firebase.firestore.FieldValue.increment(1),
                totalPutts: firebase.firestore.FieldValue.increment(session.attempts),
                totalMakes: firebase.firestore.FieldValue.increment(session.makes),
            });

            await userManager.reloadCurrentUser();

            // Update challenges
            await this.updateChallengesAfterActivity({
                id: session.id,
                date: session.date,
                points: session.points || 0,
                makes: session.makes || 0,
                attempts: session.attempts || 0,
                distance: session.distance || 0
            }, 'session');

            // Award Season XP
            await this.awardSeasonXp('practiceSession');

            // Check achievements
            try {
                const newAchievements = await achievementManager.checkAchievements(
                    this.state.recentRoutines || [], this.state.recentGames || []
                );
                if (newAchievements?.length > 0) this.showAchievementSplash(newAchievements[0]);
            } catch (e) { console.error('Achievement check error:', e); }

            await userManager.reloadCurrentUser();
            await this.loadLeaderboard();

            this.showCustomAlert('Session accepted! Points awarded.', 'success');
            this.render();

        } catch (error) {
            console.error('Error accepting session:', error);
            showFirebaseError(this, error, 'accept session');
        }
    }

    /**
     * Reject a pending session
     */
    async rejectPendingSession(sessionId) {
        try {
            const user = userManager.getCurrentUser();
            const session = userManager.sessions.find(s => s.id === sessionId);

            if (!session) {
                throw new Error('Session not found');
            }

            const confirmed = await confirmReject('this session');
            if (!confirmed) {
                return;
            }

            showSpinner('Rejecting session...');

            // Delete the session
            await storageManager.delete(`users/${user.id}/sessions`, sessionId);

            // Reload
            await userManager.loadSessions();

            removeSpinner();
            this.showCustomAlert('Session rejected and deleted.', 'success');
            this.render();

        } catch (error) {
            removeSpinner();
            console.error('Error rejecting session:', error);
            showFirebaseError(this, error, 'reject session');
        }
    }

    /**
     * Accept a pending routine
     */
    async acceptPendingRoutine(routineId) {
        try {
            const user = userManager.getCurrentUser();
            const routine = this.state.recentRoutines.find(r => r.id === routineId);

            if (!routine) {
                throw new Error('Routine not found');
            }

            if (!routine.pending) {
                throw new Error('Routine is not pending');
            }

            // Calculate points for routine if not already set
            if (!routine.points) {
                // Calculate routine points based on drills performance
                routine.points = routine.totalMakes || 100;
            }

            // Remove pending flag and excludeFromStats
            routine.pending = false;
            routine.excludeFromStats = false;
            delete routine.loggedBy;
            delete routine.loggedByName;

            // Update the routine in Firebase
            await storageManager.set(`users/${user.id}/routineCompletions`, routineId, routine);

            const totalMakes = routine.totalStats?.totalMakes || routine.drillScores?.reduce((sum, d) => sum + (d.makes || 0), 0) || 0;
            const totalAttempts = routine.totalStats?.totalAttempts || routine.drillScores?.reduce((sum, d) => sum + (d.attempts || 0), 0) || 0;

            // Atomic stat increments
            await storageManager.updateUser(user.id, {
                totalPoints: firebase.firestore.FieldValue.increment(routine.points),
                totalRoutines: firebase.firestore.FieldValue.increment(1),
                totalMakes: firebase.firestore.FieldValue.increment(totalMakes),
                totalPutts: firebase.firestore.FieldValue.increment(totalAttempts),
            });

            await userManager.reloadCurrentUser();

            // Update challenges
            await this.updateChallengesAfterActivity({
                id: routine.id,
                date: routine.date,
                points: routine.points || 0,
                makes: totalMakes,
                attempts: totalAttempts,
                distance: routine.drillScores?.[0]?.distance || 0
            }, 'routine');

            // Award Season XP
            await this.awardSeasonXp('completeRoutine');

            // Check achievements
            try {
                const newAchievements = await achievementManager.checkAchievements(
                    this.state.recentRoutines || [], this.state.recentGames || []
                );
                if (newAchievements?.length > 0) this.showAchievementSplash(newAchievements[0]);
            } catch (e) { console.error('Achievement check error:', e); }

            // Reload
            await userManager.reloadCurrentUser();
            await this.loadRecentPractice();
            await this.loadLeaderboard();

            this.showCustomAlert('Routine accepted! Points awarded.', 'success');
            this.render();

        } catch (error) {
            console.error('Error accepting routine:', error);
            showFirebaseError(this, error, 'accept routine');
        }
    }

    /**
     * Reject a pending routine
     */
    async rejectPendingRoutine(routineId) {
        try {
            const user = userManager.getCurrentUser();

            const confirmed = await confirmReject('this routine');
            if (!confirmed) {
                return;
            }

            showSpinner('Rejecting routine...');

            // Delete the routine
            await storageManager.delete(`users/${user.id}/routineCompletions`, routineId);

            // Reload
            await this.loadRecentPractice();

            removeSpinner();
            this.showCustomAlert('Routine rejected and deleted.', 'success');
            this.render();

        } catch (error) {
            removeSpinner();
            console.error('Error rejecting routine:', error);
            showFirebaseError(this, error, 'reject routine');
        }
    }

    /**
     * Accept a pending game
     */
    async acceptPendingGame(gameId) {
        try {
            const user = userManager.getCurrentUser();
            const game = this.state.recentGames.find(g => g.id === gameId);

            if (!game) {
                throw new Error('Game not found');
            }

            if (!game.pending) {
                throw new Error('Game is not pending');
            }

            // Remove pending flag and excludeFromStats
            game.pending = false;
            game.excludeFromStats = false;
            delete game.loggedBy;
            delete game.loggedByName;

            // Update the game in Firebase
            await storageManager.set(`users/${user.id}/gameCompletions`, gameId, game);

            const gameMakes = game.totalMakes || 0;
            const gameAttempts = game.totalAttempts || 0;

            // Atomic stat increments
            const gameUpdates = {
                totalPoints: firebase.firestore.FieldValue.increment(game.points || 0),
                totalGames: firebase.firestore.FieldValue.increment(1),
            };
            if (gameMakes > 0) gameUpdates.totalMakes = firebase.firestore.FieldValue.increment(gameMakes);
            if (gameAttempts > 0) gameUpdates.totalPutts = firebase.firestore.FieldValue.increment(gameAttempts);
            await storageManager.updateUser(user.id, gameUpdates);

            await userManager.reloadCurrentUser();

            // Update challenges
            await this.updateChallengesAfterActivity({
                id: game.id,
                date: game.date,
                points: game.points || 0,
                makes: gameMakes,
                attempts: gameAttempts,
                distance: game.distance || 0
            }, 'game');

            // Award Season XP
            await this.awardSeasonXp('playGame');

            // Check achievements
            try {
                const newAchievements = await achievementManager.checkAchievements(
                    this.state.recentRoutines || [], this.state.recentGames || []
                );
                if (newAchievements?.length > 0) this.showAchievementSplash(newAchievements[0]);
            } catch (e) { console.error('Achievement check error:', e); }

            // Reload
            await userManager.reloadCurrentUser();
            await this.loadRecentPractice();
            await this.loadLeaderboard();

            this.showCustomAlert('Game accepted! Points awarded.', 'success');
            this.render();

        } catch (error) {
            console.error('Error accepting game:', error);
            showFirebaseError(this, error, 'accept game');
        }
    }

    /**
     * Reject a pending game
     */
    async rejectPendingGame(gameId) {
        try {
            const user = userManager.getCurrentUser();

            if (!(await this.confirmAction('Are you sure you want to reject this game? It will be permanently deleted.', { title: 'Reject game', confirmText: 'Reject' }))) {
                return;
            }

            // Delete the game
            await storageManager.delete(`users/${user.id}/gameCompletions`, gameId);

            // Reload
            await this.loadRecentPractice();

            this.showCustomAlert('Game rejected and deleted.', 'success');
            this.render();

        } catch (error) {
            console.error('Error rejecting game:', error);
            showFirebaseError(this, error, 'reject game');
        }
    }

    /**
     * Edit a session
     * @param {string} sessionId - ID of session to edit
     */
    editSession(sessionId) {
        const session = userManager.sessions.find(s => s.id === sessionId);
        if (!session) {
            showBetterError(this, 'SESSION_NOT_FOUND');
            return;
        }

        // Set editing mode
        this.state.editingSession = sessionId;
        this.state.showAddSession = true;

        // Pre-fill form with session data
        this.newSession = {
            date: session.date,
            distance: session.distance.toString(),
            makes: session.makes.toString(),
            attempts: session.attempts.toString(),
            routineName: session.routineName
        };

        this.render();
    }

    /**
     * Delete a routine
     * @param {string} routineId - ID of routine to delete
     */
    async deleteRoutine(routineId) {
        try {
            const routine = this.state.recentRoutines.find(r => r.id === routineId);
            if (!routine) {
                throw new Error('Routine not found');
            }

            const scoreText = routine.totalStats
                ? `${routine.totalStats.totalMakes}/${routine.totalStats.totalAttempts} (${routine.totalStats.overallPercentage?.toFixed(1) || '0.0'}%)`
                : 'N/A';

            const confirmed = await this.confirmAction(
                `Are you sure you want to delete this routine?\n\n` +
                `Routine: ${routine.routineName}\n` +
                `Duration: ${routine.duration || 0} minutes\n` +
                `Score: ${scoreText}\n` +
                `Points: ${routine.points || 0}`
            );

            if (!confirmed) {
                return;
            }

            const user = userManager.getCurrentUser();
            const activityDate = routine.timestamp || routine.endTime || routine.date;

            // Remove routine from any active friend challenges
            await this.removeSessionFromChallenges(routineId);

            // Only remove points if routine wasn't pending
            if (!routine.pending) {
                user.totalPoints = Math.max(0, user.totalPoints - (routine.points || 0));
                user.totalRoutines = Math.max(0, (user.totalRoutines || 0) - 1);
                // Remove makes/putts from routine
                const routineMakes = routine.totalStats?.totalMakes || routine.drillScores?.reduce((sum, d) => sum + (d.makes || 0), 0) || 0;
                const routineAttempts = routine.totalStats?.totalAttempts || routine.drillScores?.reduce((sum, d) => sum + (d.attempts || 0), 0) || 0;
                user.totalMakes = Math.max(0, (user.totalMakes || 0) - routineMakes);
                user.totalPutts = Math.max(0, (user.totalPutts || 0) - routineAttempts);
                await storageManager.saveUser(user);
                
                // Remove Season XP
                await teamsLeaguesManager.removeSeasonXp(user.id, 'completeRoutine', activityDate);
            }

            // Delete routine
            await storageManager.deleteRoutineCompletion(user.id, routineId);

            // Reload current user to get updated totalPoints
            await userManager.reloadCurrentUser();

            // Reload data
            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Revalidate achievements if routine wasn't pending
            if (!routine.pending) {
                const revokedAchievements = await achievementManager.revalidateAchievements(
                    this.state.recentRoutines || [],
                    this.state.recentGames || []
                );
                
                // Remove XP for each revoked achievement
                for (const achievementId of revokedAchievements) {
                    await teamsLeaguesManager.removeSeasonXp(user.id, 'earnAchievement', activityDate, null, `ach_${achievementId}`);
                }
                
                if (revokedAchievements.length > 0) {
                    this.showCustomAlert(`Routine deleted. ${revokedAchievements.length} achievement(s) revoked.`, 'warning');
                } else {
                    this.showCustomAlert('Routine deleted successfully', 'success');
                }
            } else {
                this.showCustomAlert('Routine deleted successfully', 'success');
            }

            this.render();

        } catch (error) {
            console.error('Error deleting routine:', error);
            this.showCustomAlert('Failed to delete routine: ' + error.message, 'error');
        }
    }

    /**
     * Edit a routine
     * @param {string} routineId - ID of routine to edit
     */
    editRoutine(routineId) {
        const routine = this.state.recentRoutines.find(r => r.id === routineId);
        if (!routine) {
            this.showCustomAlert('Routine not found', 'error');
            return;
        }

        this.state.editingRoutine = routineId;
        this.state.showEditRoutineModal = true;
        this.render();
    }

    /**
     * Delete a game
     * @param {string} gameId - ID of game to delete
     */
    async deleteGame(gameId) {
        try {
            const game = this.state.recentGames.find(g => g.id === gameId);
            if (!game) {
                throw new Error('Game not found');
            }

            const confirmed = await this.confirmAction(
                `Are you sure you want to delete this game?\n\n` +
                `Game: ${game.gameName}\n` +
                `Score: ${game.score}\n` +
                `Points: ${game.points || 0}`
            );

            if (!confirmed) {
                return;
            }

            const user = userManager.getCurrentUser();
            const activityDate = game.timestamp || game.endTime || game.date;

            // Remove game from any active friend challenges
            await this.removeSessionFromChallenges(gameId);

            // Only remove points if game wasn't pending
            if (!game.pending) {
                user.totalPoints = Math.max(0, user.totalPoints - (game.points || 0));
                user.totalGames = Math.max(0, (user.totalGames || 0) - 1);
                // Remove makes/putts if game tracked them
                if (game.totalMakes !== undefined) {
                    user.totalMakes = Math.max(0, (user.totalMakes || 0) - (game.totalMakes || 0));
                    user.totalPutts = Math.max(0, (user.totalPutts || 0) - (game.totalAttempts || 0));
                }
                await storageManager.saveUser(user);
                
                // Remove Season XP
                await teamsLeaguesManager.removeSeasonXp(user.id, 'playGame', activityDate);
            }

            // Delete game
            await storageManager.deleteGameCompletion(user.id, gameId);

            // Reload current user to get updated totalPoints
            await userManager.reloadCurrentUser();

            // Reload data
            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Revalidate achievements if game wasn't pending
            if (!game.pending) {
                const revokedAchievements = await achievementManager.revalidateAchievements(
                    this.state.recentRoutines || [],
                    this.state.recentGames || []
                );
                
                // Remove XP for each revoked achievement
                for (const achievementId of revokedAchievements) {
                    await teamsLeaguesManager.removeSeasonXp(user.id, 'earnAchievement', activityDate, null, `ach_${achievementId}`);
                }
                
                if (revokedAchievements.length > 0) {
                    this.showCustomAlert(`Game deleted. ${revokedAchievements.length} achievement(s) revoked.`, 'warning');
                } else {
                    this.showCustomAlert('Game deleted successfully', 'success');
                }
            } else {
                this.showCustomAlert('Game deleted successfully', 'success');
            }

            this.render();

        } catch (error) {
            console.error('Error deleting game:', error);
            this.showCustomAlert('Failed to delete game: ' + error.message, 'error');
        }
    }

    /**
     * Edit a game
     * @param {string} gameId - ID of game to edit
     */
    editGame(gameId) {
        const game = this.state.recentGames.find(g => g.id === gameId);
        if (!game) {
            this.showCustomAlert('Game not found', 'error');
            return;
        }

        this.state.editingGame = gameId;
        this.state.showEditGameModal = true;
        this.render();
    }

    /**
     * Change current view
     * @param {string} view - View name
     */
    /**
     * Segmented control used to switch between related views that share a
     * bottom tab (Practice: Sessions/Routines, Play: Games/Challenges).
     */
    renderSegmented(active, items) {
        return `
            <div class="seg" role="tablist">
                ${items.map(([view, label]) => `
                    <button class="seg-btn ${view === active ? 'active' : ''}" data-seg-view="${view}" role="tab" aria-selected="${view === active}">${label}</button>
                `).join('')}
            </div>`;
    }

    async changeView(view) {
        this.state.currentView = view;

        // Reload data when switching to practice view
        if (view === 'practice') {
            await userManager.reloadCurrentUser(); // Reload user for fresh totalPoints
            await userManager.loadSessions(); // Reload sessions for fresh data
            await this.loadRecentPractice(); // Reload routines and games
        }

        // Reload data when switching to stats view
        if (view === 'stats') {
            await userManager.reloadCurrentUser(); // Reload user for fresh stats
            await userManager.loadSessions(); // Reload sessions for fresh data
            await this.loadRecentPractice(); // Reload routines and games
        }

        // NOTE: "Game On" achievement is now awarded when completing a game (not viewing tab)
        // This prevents false achievements for users who never complete a game

        this.render();
    }

    /**
     * Toggle add session modal
     */
    toggleAddSession() {
        this.state.showAddSession = !this.state.showAddSession;
        this.render();
    }

    /**
     * Toggle routines panel
     */
    toggleRoutines() {
        this.state.showRoutines = !this.state.showRoutines;
        this.render();
    }

    /**
     * Load user's custom routines
     */
    async loadCustomRoutines() {
        try {
            const user = userManager.getCurrentUser();
            if (user) {
                this.state.customRoutines = await storageManager.getUserCustomRoutines(user.id);
            }
        } catch (error) {
            console.error('Error loading custom routines:', error);
            this.state.customRoutines = [];
        }
    }

    /**
     * Load user's custom games
     */
    async loadCustomGames() {
        try {
            const user = userManager.getCurrentUser();
            if (user) {
                this.state.customGames = await storageManager.getUserCustomGames(user.id);
            }
        } catch (error) {
            console.error('Error loading custom games:', error);
            this.state.customGames = [];
        }
    }

    /**
     * Load community games
     */
    async loadCommunityGames() {
        try {
            const filters = this.state.communityGameFilters || {};
            const user = userManager.getCurrentUser();
            const userId = user?.uid || null;

            this.state.communityGames = await storageManager.getCommunityGames(filters, userId);
        } catch (error) {
            console.error('Error loading community games:', error);
            this.state.communityGames = [];
        }
    }

    /**
     * Load community routines
     */
    async loadCommunityRoutines() {
        try {
            const filters = this.state.communityRoutineFilters;
            this.state.communityRoutines = await storageManager.getCommunityRoutines(filters);

            // Load user's favorites
            const user = userManager.getCurrentUser();
            if (user) {
                this.state.favoriteRoutineIds = await storageManager.getUserFavoriteRoutines(user.id);
            }

        } catch (error) {
            console.error('Error loading community routines:', error);
            this.state.communityRoutines = [];
        }
    }

    /**
     * Delete a custom routine
     */
    async deleteCustomRoutine(routineId) {
        if (!(await this.confirmAction('Are you sure you want to delete this routine? This cannot be undone.', { title: 'Delete routine', confirmText: 'Delete' }))) {
            return;
        }

        try {
            const user = userManager.getCurrentUser();
            await storageManager.deleteCustomRoutine(user.id, routineId);

            // Remove from state
            this.state.customRoutines = this.state.customRoutines.filter(r => r.id !== routineId);

            this.render();
        } catch (error) {
            console.error('Error deleting custom routine:', error);
            showFirebaseError(this, error, 'delete routine');
        }
    }

    /**
     * Delete a custom game
     */
    async deleteCustomGame(gameId) {
        if (!(await this.confirmAction('Are you sure you want to delete this game? This cannot be undone.', { title: 'Delete game', confirmText: 'Delete' }))) {
            return;
        }

        try {
            const user = userManager.getCurrentUser();
            await storageManager.deleteCustomGame(user.id, gameId);

            // Remove from state
            this.state.customGames = this.state.customGames.filter(g => g.id !== gameId);

            this.showCustomAlert('Game deleted successfully', 'success');
            this.render();
        } catch (error) {
            console.error('Error deleting custom game:', error);
            this.showCustomAlert('Failed to delete game: ' + error.message, 'error');
        }
    }

    /**
     * Handle game builder form submission
     */
    async handleGameBuilderSubmit(e) {
        e.preventDefault();

        try {
            const formData = {
                name: document.getElementById('gameName').value,
                description: document.getElementById('gameDescription').value,
                difficulty: document.querySelector('input[name="gameLevel"]:checked')?.value || 'Easy',
                duration: document.getElementById('gameDuration').value,
                scoringType: document.querySelector('input[name="scoringType"]:checked')?.value || 'points',
                goal: document.getElementById('gameGoal').value,
                instructions: document.getElementById('gameInstructions').value,
                minPlayers: document.getElementById('minPlayers').value,
                maxPlayers: document.getElementById('maxPlayers').value,
                isPublic: document.getElementById('gameIsPublic').checked
            };

            // Validate
            const errors = gameBuilder.validate(formData);
            if (errors.length > 0) {
                this.showCustomAlert(errors.join('\n'), 'error');
                return;
            }

            // Submit
            const result = await gameBuilder.handleSubmit(formData);

            if (result.success) {
                this.showCustomAlert(result.message, 'success');
                this.state.showGameBuilder = false;
                await this.loadCustomGames();
                this.render();

                // Trigger event
                window.dispatchEvent(new Event('gamesSaved'));
            } else {
                this.showCustomAlert(result.message, 'error');
            }
        } catch (error) {
            console.error('Error saving game:', error);
            this.showCustomAlert('Failed to save game: ' + error.message, 'error');
        }
    }

    /**
     * Open custom game score modal
     */
    openCustomGameScoreModal(game) {
        // Open the bulk log wizard with this game pre-selected
        this.state.showBulkLogWizard = true;
        this.state.bulkLogStep = 1; // Start at player selection
        this.state.bulkLogActivity = 'game'; // Set activity type to game
        this.state.bulkSelectedGame = game; // Pre-select this game
        const currentUser = userManager.getCurrentUser();
        this.state.bulkLogPlayers = currentUser ? [currentUser.id] : [];
        this.state.bulkActivityTab = 'game';
        this.render();

        // Attach event listeners after render
        this.scheduleWizardListeners();
    }

    /**
     * Open routine completion modal for custom/community routine
     */
    async openCustomRoutineCompletionModal(routineId) {
        try {
            let routine = null;
            let activityType = null;

            // Try custom routines first (user's private routines)
            routine = await storageManager.getCustomRoutine(routineId);
            if (routine) {
                activityType = 'custom-routine';
            }

            // Then try community routines (public shared routines)
            if (!routine) {
                routine = this.state.communityRoutines.find(r => r.id === routineId);
                if (routine) {
                    activityType = 'community-routine';
                }
            }

            if (!routine) {
                this.showCustomAlert('Routine not found', 'error');
                return;
            }

            // Open the bulk log wizard with this routine pre-selected
            this.state.showBulkLogWizard = true;
            this.state.bulkLogStep = 1; // Start at player selection
            this.state.bulkLogActivity = activityType; // 'custom-routine' or 'community-routine'
            this.state.bulkSelectedRoutine = routine; // Pre-select this routine
            const currentUser2 = userManager.getCurrentUser();
            this.state.bulkLogPlayers = currentUser2 ? [currentUser2.id] : [];
            this.state.bulkActivityTab = 'routine';
            this.render();

            // Attach event listeners after render
            this.scheduleWizardListeners();
        } catch (error) {
            console.error('Error opening routine modal:', error);
            this.showCustomAlert('Failed to open routine: ' + error.message, 'error');
        }
    }

    /**
     * Rate a community routine
     */
    async rateRoutine(routineId) {
        const ratingNum = await showChoiceModal({
            title: 'Rate this routine',
            message: 'How many stars?',
            icon: '⭐',
            choices: [1, 2, 3, 4, 5].map(n => ({ value: n, label: '★'.repeat(n), sub: String(n) }))
        });
        if (!ratingNum) return;

        try {
            const user = userManager.getCurrentUser();
            await storageManager.rateRoutine(user.id, routineId, ratingNum);

            // Reload community routines to show updated rating
            await this.loadCommunityRoutines();

            this.render();
        } catch (error) {
            console.error('Error rating routine:', error);
            this.showCustomAlert('Failed to rate routine: ' + error.message, 'error');
        }
    }

    /**
     * Toggle favorite for a routine
     */
    async toggleFavoriteRoutine(routineId, favorite) {
        try {
            const user = userManager.getCurrentUser();
            await storageManager.toggleFavoriteRoutine(user.id, routineId, favorite);

            // Update state
            if (favorite) {
                this.state.favoriteRoutineIds.push(routineId);
            } else {
                this.state.favoriteRoutineIds = this.state.favoriteRoutineIds.filter(id => id !== routineId);
            }

            // Reload to show updated count
            await this.loadCommunityRoutines();

            this.render();
        } catch (error) {
            console.error('Error toggling favorite:', error);
            this.showCustomAlert('Failed to update favorite: ' + error.message, 'error');
        }
    }

    /**
     * Get random motivational quote
     * @returns {string} Random quote
     */
    getRandomQuote() {
        return MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)];
    }

    /**
     * Rotate to new quote
     */
    rotateQuote() {
        this.state.currentQuote = this.getRandomQuote();
        this.render();
    }

    /**
     * Show iOS installation instructions
     */
    showIOSInstructions() {
        const message = `
            <div style="text-align: left;">
                <h3 style="margin-bottom: 1rem;">📱 Install on iPhone/iPad</h3>
                <ol style="line-height: 1.8; padding-left: 1.5rem;">
                    <li>Tap the <strong>Share</strong> button <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="display: inline; vertical-align: text-bottom;"><path d="M16 5l-1.42 1.42-1.59-1.59V16h-1.98V4.83L9.42 6.42 8 5l4-4 4 4zm4 5v11c0 1.1-.9 2-2 2H6c-1.1 0-2-.9-2-2V10c0-1.1.9-2 2-2h3v2H6v11h12V10h-3V8h3c1.1 0 2 .9 2 2z"/></svg> (in Safari's toolbar)</li>
                    <li>Scroll down and tap <strong>"Add to Home Screen"</strong></li>
                    <li>Tap <strong>"Add"</strong> in the top right</li>
                    <li>The app icon will appear on your home screen!</li>
                </ol>
                <p style="margin-top: 1rem; color: var(--text-primary, #e5e7eb); font-size: 0.9rem;">
                    <strong>Note:</strong> This only works in Safari browser, not Chrome or other browsers.
                </p>
            </div>
        `;

        this.showCustomAlert(message, 'info');
    }

    /**
     * Main render function
     * Updates the entire UI based on current state
     */
    render() {
        // Prevent concurrent renders
        if (this.isRendering) {
            console.warn('⚠️ Render already in progress, skipping...');
            return;
        }

        this.isRendering = true;
        console.log('🎨 Render started', { showProfileModal: this.state.showProfileModal, currentView: this.state.currentView });

        try {
            const appContainer = document.getElementById('app');
            if (!appContainer) {
                console.error('❌ App container not found');
                return;
            }

            // Show loading state
            if (this.state.loading) {
                appContainer.innerHTML = this.renderLoading();
                return;
            }

            // Show error state
            if (this.state.error) {
                appContainer.innerHTML = this.renderError();
                return;
            }

            // Show login if not authenticated
            if (!authManager.isAuthenticated()) {
                appContainer.innerHTML = this.renderLogin();
                this.attachLoginListeners();
                return;
            }

            // Show main app
            appContainer.innerHTML = this.renderApp();
            this.attachEventListeners();
            this.startChallengeCountdownTimer();

            // Re-insert live banner after DOM rebuild (it lives outside render tree)
            if (this.state.activeLiveSession) {
                this.updateLiveBanner();
            }

            // Re-attach wizard listeners if wizard is open (DOM was just rebuilt)
            if (this.state.showBulkLogWizard || this.state.showBulkLogModal) {
                this.scheduleWizardListeners();
            }
        } catch (error) {
            console.error('❌ Render error:', error);
            this.state.error = error.message;
        } finally {
            this.isRendering = false;
            this.applyMobileNavStyles();
        }
    }

    /**
     * Force mobile bottom nav styles via JS — CSS cascade cannot be
     * reliably won due to multiple stylesheet conflicts in the WebView.
     * Inline JS styles beat all CSS regardless of specificity or order.
     */
    applyMobileNavStyles() {
        const tabs = document.getElementById('main-tabs');
        if (!tabs) return;
        const isMobile = window.innerWidth <= 640;

        if (isMobile) {
            // Move tabs out of main to after #app's last child (bottom of app shell)
            const appEl = document.getElementById('app');
            if (appEl && tabs.parentElement !== appEl) {
                appEl.appendChild(tabs);
            }

            // App shell: fills viewport as flex column
            if (appEl) appEl.style.cssText = 'display:flex;flex-direction:column;height:100dvh;height:100vh;overflow:hidden';

            // Header never scrolls
            const header = document.querySelector('.app-header');
            if (header) header.style.cssText = 'flex-shrink:0';

            // Main scrolls internally
            const main = document.querySelector('.main-content');
            if (main) main.style.cssText = 'flex:1;overflow-y:auto;overflow-x:hidden;min-height:0;-webkit-overflow-scrolling:touch';

            // Tab bar look is handled by css/redesign.css (.tabs-mobile); clear any
            // legacy inline styles so the stylesheet wins.
            tabs.style.cssText = 'flex-shrink:0';
            tabs.classList.add('tabs-mobile');
            tabs.querySelectorAll('.tab, .tab-icon, .tab-label').forEach(el => { el.style.cssText = ''; });

        } else {
            // Desktop: move tabs back inside main at the top if they got displaced
            const main = document.querySelector('.main-content');
            if (main && tabs.parentElement !== main) {
                main.insertBefore(tabs, main.firstChild);
            }
            // Clear any mobile inline styles
            tabs.style.cssText = '';
            tabs.classList.remove('tabs-mobile');
            tabs.querySelectorAll('.tab').forEach(btn => {
                btn.style.cssText = '';
                const icon = btn.querySelector('.tab-icon');
                const label = btn.querySelector('.tab-label');
                if (icon) icon.style.cssText = '';
                if (label) label.style.cssText = '';
            });
            const appEl = document.getElementById('app');
            if (appEl) appEl.style.cssText = '';
            const header = document.querySelector('.app-header');
            if (header) header.style.cssText = '';
            const mainEl = document.querySelector('.main-content');
            if (mainEl) mainEl.style.cssText = '';
        }
    }
    renderLoading() {
        return `
            <div style="display: flex; justify-content: center; align-items: center; min-height: 100vh;">
                <div style="text-align: center;">
                    <div style="font-size: 3rem; margin-bottom: 1rem;">🥏</div>
                    <div style="font-size: 1.5rem; color: var(--text-primary, #e5e7eb);">Loading Putting Improver...</div>
                </div>
            </div>
        `;
    }

    /**
     * Render error state
     * @returns {string} HTML string
     */
    renderError() {
        return `
            <div style="display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 2rem;">
                <div class="card" style="max-width: 500px; text-align: center;">
                    <div style="font-size: 3rem; margin-bottom: 1rem;">⚠️</div>
                    <h2 style="margin-bottom: 1rem; color: #dc2626;">Error</h2>
                    <p style="color: var(--text-primary, #e5e7eb); margin-bottom: 1.5rem;">${this.state.error}</p>
                    <button class="btn btn-primary" onclick="location.reload()">Reload Page</button>
                </div>
            </div>
        `;
    }

    /**
     * Render login screen
     * @returns {string} HTML string
     */
    renderLogin() {
        // Detect iOS
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        const isInStandaloneMode = ('standalone' in window.navigator) && (window.navigator.standalone);

        return `
            <div style="display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 2rem;">
                <!-- PWA Install Button (Non-iOS) -->
                <button id="pwaInstallBtnLogin" class="btn btn-primary" style="display: none; position: fixed; top: 20px; right: 20px; z-index: 1000; padding: 0.75rem 1.25rem; font-size: 0.95rem;">
                    📱 Install App
                </button>

                <!-- iOS Install Instructions -->
                ${isIOS && !isInStandaloneMode ? `
                <div id="iosInstallPrompt" class="ios-install-banner">
                    <div class="ios-install-content">
                        <span class="ios-install-icon">📱</span>
                        <div class="ios-install-text">
                            <strong>Install this app:</strong>
                            <span>Tap <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="display: inline; vertical-align: text-bottom;"><path d="M16 5l-1.42 1.42-1.59-1.59V16h-1.98V4.83L9.42 6.42 8 5l4-4 4 4zm4 5v11c0 1.1-.9 2-2 2H6c-1.1 0-2-.9-2-2V10c0-1.1.9-2 2-2h3v2H6v11h12V10h-3V8h3c1.1 0 2 .9 2 2z"/></svg> then "Add to Home Screen"</span>
                        </div>
                        <button class="ios-install-close" onclick="document.getElementById('iosInstallPrompt').style.display='none'">×</button>
                    </div>
                </div>

                <style>
                    .ios-install-banner {
                        position: fixed;
                        bottom: 20px;
                        left: 50%;
                        transform: translateX(-50%);
                        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
                        color: white;
                        padding: 16px 20px;
                        border-radius: 12px;
                        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                        max-width: 90%;
                        width: auto;
                        z-index: 10000;
                        animation: slideUp 0.3s ease-out;
                    }

                    @keyframes slideUp {
                        from {
                            opacity: 0;
                            transform: translateX(-50%) translateY(20px);
                        }
                        to {
                            opacity: 1;
                            transform: translateX(-50%) translateY(0);
                        }
                    }

                    .ios-install-content {
                        display: flex;
                        align-items: center;
                        gap: 12px;
                    }

                    .ios-install-icon {
                        font-size: 24px;
                        flex-shrink: 0;
                    }

                    .ios-install-text {
                        display: flex;
                        flex-direction: column;
                        font-size: 14px;
                        line-height: 1.4;
                    }

                    .ios-install-text strong {
                        font-weight: 600;
                    }

                    .ios-install-close {
                        background: transparent;
                        border: none;
                        color: white;
                        font-size: 24px;
                        cursor: pointer;
                        padding: 0 4px;
                        opacity: 0.8;
                        flex-shrink: 0;
                    }

                    .ios-install-close:hover {
                        opacity: 1;
                    }

                    @media (max-width: 640px) {
                        .ios-install-banner {
                            bottom: 10px;
                            max-width: 95%;
                        }

                        .ios-install-text {
                            font-size: 13px;
                        }
                    }
                </style>
                ` : ''}

                <div class="card" style="max-width: 500px; text-align: center;">
                    <div class="logo-container">
                        <img src="logo.jpg" alt="Lock Jaw Disc Golf">
                    </div>
                    <h1 style="font-size: 2.5rem; margin-bottom: 0.5rem; background: linear-gradient(135deg, #FF6B35 0%, #D9534F 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">
                        Putting Improver
                    </h1>
                    <p style="color: var(--text-primary, #e5e7eb); margin-bottom: 2rem; font-size: 1.1rem;">
                        Track your disc golf putting practice and compete with friends
                    </p>

                    <!-- Email/Password Form -->
                    <div id="emailAuthForm" style="display: ${this.state.showEmailAuth ? 'block' : 'none'}; margin-bottom: 1.5rem;">
                        <form id="authForm" style="text-align: left;">
                            ${this.state.isSignUp ? '<div class="form-group"><input type="text" id="displayNameInput" placeholder="Display Name" required style="width: 100%; padding: 0.75rem; margin-bottom: 1rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 1rem;"></div>' : ''}
                            <div class="form-group">
                                <input type="email" id="emailInput" placeholder="Email" required style="width: 100%; padding: 0.75rem; margin-bottom: 1rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 1rem;">
                            </div>
                            <div class="form-group">
                                <input type="password" id="passwordInput" placeholder="Password (min 6 characters)" required style="width: 100%; padding: 0.75rem; margin-bottom: 1rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 1rem;">
                            </div>
                            ${!this.state.isSignUp ? `
                            <p style="text-align: right; margin: -0.5rem 0 1rem; font-size: 0.85rem;">
                                <a href="#" id="forgotPasswordLink" style="color: #FF6B35; text-decoration: none; font-weight: 600;">Forgot password?</a>
                            </p>` : ''}
                            <button type="submit" class="btn btn-primary" style="width: 100%; padding: 0.875rem;">
                                ${this.state.isSignUp ? 'Create Account' : 'Sign In'}
                            </button>
                            <p style="text-align: center; margin-top: 1rem; color: var(--text-primary, #e5e7eb); font-size: 0.875rem;">
                                ${this.state.isSignUp ? 'Already have an account?' : "Don't have an account?"}
                                <a href="#" id="toggleAuthMode" style="color: #FF6B35; text-decoration: none; font-weight: 600;">
                                    ${this.state.isSignUp ? 'Sign In' : 'Sign Up'}
                                </a>
                            </p>
                        </form>
                        <div style="margin: 1.5rem 0; display: flex; align-items: center; gap: 1rem;">
                            <div style="flex: 1; height: 1px; background: #e5e7eb;"></div>
                            <span style="color: var(--text-primary, #e5e7eb); font-size: 0.875rem;">or</span>
                            <div style="flex: 1; height: 1px; background: #e5e7eb;"></div>
                        </div>
                    </div>

                    <!-- Apple Sign In -->
                    <button id="appleSignInBtn" style="width: 100%; padding: 1rem; font-size: 1.1rem; display: flex; align-items: center; justify-content: center; gap: 0.5rem; background: #000000; color: #ffffff; border: none; border-radius: 8px; cursor: pointer; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif; font-weight: 500;">
                        <svg width="20" height="24" viewBox="0 0 17 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M13.2 10.55c-.02-2.1 1.73-3.12 1.81-3.17-1-1.44-2.53-1.64-3.07-1.66-1.29-.14-2.54.77-3.2.77-.67 0-1.68-.76-2.77-.74-1.41.02-2.73.83-3.45 2.1-1.49 2.57-.38 6.36 1.05 8.44.72 1.02 1.56 2.16 2.66 2.12 1.08-.04 1.48-.69 2.78-.69 1.29 0 1.66.69 2.78.66 1.15-.02 1.87-1.03 2.57-2.06.82-1.17 1.16-2.32 1.17-2.38-.03-.01-2.24-.85-2.26-3.39h-.07zM11.12 4.08c.57-.72.96-1.7.86-2.7-.83.04-1.85.57-2.45 1.27-.53.62-1 1.63-.88 2.59.93.07 1.89-.47 2.47-1.16z" fill="#ffffff"/>
                        </svg>
                        Sign in with Apple
                    </button>

                    <!-- Google Sign In -->
                    <button id="googleSignInBtn" class="btn btn-primary" style="width: 100%; padding: 1rem; margin-top: 0.75rem; font-size: 1.1rem; display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                        Sign in with Google
                    </button>

                    ${!this.state.showEmailAuth ? `
                        <button id="showEmailAuthBtn" class="btn btn-secondary" style="width: 100%; padding: 1rem; margin-top: 0.75rem; font-size: 1.1rem;">
                            Sign in with Email
                        </button>
                    ` : ''}

                    <p style="margin-top: 1.5rem; color: var(--text-primary, #e5e7eb); font-size: 0.875rem;">
                        By signing in, you agree to our terms of service
                    </p>
                </div>
            </div>
        `;
    }

    /**
     * Render main application
     * @returns {string} HTML string
     */
    renderApp() {
        const user = userManager.getCurrentUser();
        const stats = userManager.getStatistics(this.state.recentGames, this.state.recentRoutines);
        const sessions = userManager.sessions;

        return `
            <!-- Header -->
            <header class="app-header">
                <div class="container">
                    <div class="header-content">
                        <div class="header-left">
                            <img src="logo.jpg" alt="Lock Jaw Disc Golf" class="header-logo">
                        </div>
                        <div class="header-center">
                            <h1 class="app-title">Putting Improver</h1>
                        </div>
                        <div class="header-right">
                            ${!offlineQueueManager.checkOnline() ? '<div class="offline-indicator">📵 Offline Mode</div>' : ''}
                            <button id="pwaInstallBtn" class="btn btn-secondary" style="display: none; margin-right: 0.5rem;">
                                📱 Install App
                            </button>
                            <button id="pwaInstallBtnIOS" class="btn btn-secondary" style="display: none; margin-right: 0.5rem;">
                                📱 Install App
                            </button>
                            <div class="header-user-profile">
                                <div class="header-profile-pic">
                                    ${user.profilePictureURL
                                        ? `<img src="${user.profilePictureURL}" alt="${user.displayName}">`
                                        : `<div class="header-profile-placeholder">${(user.displayName || 'U')[0].toUpperCase()}</div>`
                                    }
                                </div>
                                <span class="user-name clickable" id="headerUsername">${user.displayName}</span>
                            </div>
                            <button id="logoutBtn" class="btn btn-secondary">Logout</button>
                        </div>
                    </div>
                </div>
            </header>

            <!-- Main Content -->
            <main class="container main-content">
                <!-- Navigation Tabs — desktop: shown here at top; mobile JS moves them below main -->
                <div class="tabs" id="main-tabs">
                    <button class="tab ${this.state.currentView === 'home' ? 'active' : ''}" data-view="home">
                        <span class="tab-icon"><svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg></span><span class="tab-label">Home</span>
                    </button>
                    <button class="tab ${['practice', 'routines'].includes(this.state.currentView) ? 'active' : ''}" data-view="practice">
                        <span class="tab-icon"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg></span><span class="tab-label">Practice${this.getPendingCount() > 0 ? ` <span class="pending-badge">${this.getPendingCount()}</span>` : ''}</span>
                    </button>
                    <button class="tab ${['games', 'achievements'].includes(this.state.currentView) ? 'active' : ''}" data-view="games">
                        <span class="tab-icon"><svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="11" rx="4"/><path d="M8 10v5M5.5 12.5h5M16 11h.01M18 14h.01"/></svg></span><span class="tab-label">Play</span>
                    </button>
                    <button class="tab ${this.state.currentView === 'leaderboard' ? 'active' : ''}" data-view="leaderboard">
                        <span class="tab-icon"><svg viewBox="0 0 24 24"><path d="M6 4h12v4a6 6 0 0 1-12 0zM9 20h6M12 14v6"/></svg></span><span class="tab-label">Compete</span>
                    </button>
                    <button class="tab ${this.state.currentView === 'stats' ? 'active' : ''}" data-view="stats">
                        <span class="tab-icon"><svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg></span><span class="tab-label">Progress</span>
                    </button>
                </div>

                ${this.state.currentView === 'practice' && !this.state.showAddSession ? `
                <button class="fab-log" id="fabLogBtn" aria-label="Log putts">
                    <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>Log</span>
                </button>` : ''}

                <!-- Home View -->
                <div class="view ${this.state.currentView === 'home' ? 'active' : ''}" id="home-view">
                    <div class="home-greeting">
                        <div class="home-hello">Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${((userManager.getCurrentUser() || {}).displayName || (userManager.getCurrentUser() || {}).name || 'Putter').split(' ')[0]}</div>
                        <h2 class="home-title">${getDailyHeadline()}</h2>
                    </div>

                    <!-- Statistics Cards -->
                    <div class="stats-grid">
                        <div class="stat-card">
                            <div class="stat-value">${(stats.totalPoints || 0).toLocaleString()}</div>
                            <div class="stat-label">Total Points</div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-value">${(stats.totalActivities || 0).toLocaleString()}</div>
                            <div class="stat-label">Activities</div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-value">${(stats.totalMakes || 0).toLocaleString()}</div>
                            <div class="stat-label">Makes</div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-value">${(() => {
                                if (stats.accuracy !== undefined && stats.accuracy !== null) {
                                    const val = typeof stats.accuracy === 'number' ? stats.accuracy : parseFloat(stats.accuracy);
                                    return (!isNaN(val) && isFinite(val)) ? val.toFixed(1) : '0.0';
                                }
                                return '0.0';
                            })()}%</div>
                            <div class="stat-label">Accuracy</div>
                        </div>
                    </div>

                    <!-- Streak Warning Banner -->
                    ${this.renderStreakWarning()}

                    <!-- Smart Insight -->
                    <div class="insights-row">
                        ${this.renderSmartInsight()}
                    </div>

                    <button class="btn btn-primary home-log-btn" id="homeLogBtn">➕ Log putts</button>
                    <div class="home-quick-links">
                        <button class="home-link" data-view="routines"><span>Routines</span><small>Guided drills</small></button>
                        <button class="home-link" data-view="games"><span>Games</span><small>Play and compete</small></button>
                        <button class="home-link" data-view="achievements"><span>Challenges</span><small>Daily and weekly</small></button>
                        <button class="home-link" data-view="stats"><span>Progress</span><small>Stats and charts</small></button>
                    </div>
                </div>

                <!-- Practice View -->
                <div class="view ${this.state.currentView === 'practice' ? 'active' : ''}" id="practice-view">
                    ${this.renderSegmented('practice', [['practice', 'Sessions'], ['routines', 'Routines']])}

                    <!-- Session Form (for editing sessions and routine drills) -->
                    ${this.state.showAddSession ? this.renderAddSessionForm() : ''}

                    <!-- Recent Sessions -->
                    <div class="card">
                        <div class="header-flex">
                            <div class="title-with-icons">
                                <h2>Recent Practice</h2>
                                <div class="section-icons">
                                    ${offlineQueueManager.getQueueCount() > 0 ? `
                                        <button class="section-icon-btn pending-sync-btn" id="syncPendingBtn" title="Sync ${offlineQueueManager.getQueueCount()} pending items. Pending items sync automatically when online.">
                                            ⏳
                                            <span class="section-badge">${offlineQueueManager.getQueueCount()}</span>
                                        </button>
                                    ` : ''}
                                    ${this.renderSocialIcons('')}
                                </div>
                                <p class="subtitle-small">(Last 20)</p>
                            </div>
                            <div class="header-actions">
                                <button id="groupScorerBtn" class="btn btn-secondary btn-small" style="background:linear-gradient(135deg,#1e3a5f,#2563eb);border-color:#2563eb;">
                                    👥 Group
                                </button>
                                <button id="addSessionBtn" class="btn btn-primary">
                                    ➕ Add Session
                                </button>
                            </div>
                        </div>
                        <div class="sessions-list">
                            ${this.renderRecentPractice()}
                        </div>
                    </div>
                </div>

                <!-- Routines View -->
                <div class="view ${this.state.currentView === 'routines' ? 'active' : ''}" id="routines-view">
                    ${this.renderSegmented('routines', [['practice', 'Sessions'], ['routines', 'Routines']])}
                    ${this.renderRoutines()}
                </div>

                <!-- Stats View -->
                <div class="view ${this.state.currentView === 'stats' ? 'active' : ''}" id="stats-view">
                    ${this.renderStatsView()}
                </div>

                <!-- Leaderboard View -->
                <div class="view ${this.state.currentView === 'leaderboard' ? 'active' : ''}" id="leaderboard-view">
                    <div class="card">
                        <div class="title-with-icons">
                            <h2>🏆 Leaderboards</h2>
                            <div class="section-icons">
                                ${this.renderSocialIcons('Leaderboard')}
                            </div>
                        </div>

                        <!-- Main Leaderboard Type Tabs (Points/ELO/Season/Teams) -->
                        <div class="leaderboard-type-tabs">
                            <button class="leaderboard-type-tab ${this.state.leaderboardTab === 'points' ? 'active' : ''}"
                                    data-lb-type="points"
                                    title="All-time total points earned through practice sessions, routines, games, and achievements">
                                📊 Points
                            </button>
                            <button class="leaderboard-type-tab ${this.state.leaderboardTab === 'elo' ? 'active' : ''}"
                                    data-lb-type="elo"
                                    title="ELO Rating: A skill-based ranking system. Win H2H challenges against higher-rated players to gain more points, lose less when beaten by stronger opponents">
                                ⚔️ ELO
                            </button>
                            <button class="leaderboard-type-tab ${this.state.leaderboardTab === 'seasonXp' ? 'active' : ''}"
                                    data-lb-type="seasonXp"
                                    title="${this.getSeasonTooltip()}">
                                ⭐ Season
                            </button>
                            <button class="leaderboard-type-tab ${this.state.leaderboardTab === 'rating' ? 'active' : ''}"
                                    data-lb-type="rating"
                                    title="Putter Rating: Performance-based rating relative to community scratch rates. Factors in distance, accuracy, and weather conditions.">
                                🎯 Rating
                            </button>

                        </div>

                        ${this.state.leaderboardTab === 'points' ? `
                        <!-- Leaderboard Category Tabs -->
                        <div class="leaderboard-tabs">
                            <button class="leaderboard-tab ${!this.state.leaderboardCategory || this.state.leaderboardCategory === 'points' ? 'active' : ''}"
                                    data-category="points">
                                💰 Points Leader
                            </button>
                            <button class="leaderboard-tab ${this.state.leaderboardCategory === 'sessions' ? 'active' : ''}"
                                    data-category="sessions">
                                🎯 Sessions Leader
                            </button>
                            <button class="leaderboard-tab ${this.state.leaderboardCategory === 'routines' ? 'active' : ''}"
                                    data-category="routines">
                                📋 Routines Leader
                            </button>
                            <button class="leaderboard-tab ${this.state.leaderboardCategory === 'games' ? 'active' : ''}"
                                    data-category="games">
                                🎮 Games Leader
                            </button>
                        </div>

                        ${this.renderGenderFilter()}

                        <div class="leaderboard-list">
                            ${this.renderLeaderboardList()}
                        </div>
                        ` : ''}

                        ${this.state.leaderboardTab === 'elo' ? `
                        <div class="elo-leaderboard">
                            ${this.renderEloLeaderboard()}
                        </div>
                        ` : ''}

                        ${this.state.leaderboardTab === 'seasonXp' ? `
                        <div class="season-xp-leaderboard">
                            ${this.renderSeasonXpLeaderboard()}
                        </div>
                        ` : ''}

                        ${this.state.leaderboardTab === 'rating' ? `
                        <div class="putter-rating-leaderboard">
                            ${this.renderPutterRatingLeaderboard()}
                        </div>
                        ` : ''}


                    </div>
                </div>

                <!-- Achievements View -->
                <div class="view ${this.state.currentView === 'achievements' ? 'active' : ''}" id="achievements-view">
                    ${this.renderSegmented('achievements', [['games', 'Games'], ['achievements', 'Challenges']])}
                    ${this.renderActiveFriendChallenges()}
                    ${this.renderActiveH2HChallengesCard()}
                    ${this.renderDailyChallenge()}
                    ${this.renderWeeklyChallengeCard()}

                    <div class="card">
                        <div class="title-with-icons">
                            <h2>🏅 Your Achievements <span style="font-size: 0.7em; opacity: 0.8;">(${userManager.getCurrentUser()?.achievements?.length || 0}/${ACHIEVEMENTS_CONFIG.length})</span></h2>
                            <div class="section-icons">
                                ${this.renderSocialIcons('Achievements')}
                            </div>
                        </div>
                        <div class="achievements-grid">
                            ${this.renderAchievements()}
                        </div>
                    </div>
                </div>

                <!-- Games View -->
                <div class="view ${this.state.currentView === 'games' ? 'active' : ''}" id="games-view">
                    ${this.renderSegmented('games', [['games', 'Games'], ['achievements', 'Challenges']])}
                    ${this.renderGames()}
                </div>

                <!-- Footer scrolls with content inside main -->
                <footer class="app-footer">
                    <div class="container">
                        <div class="footer-content-centered">
                            <p>&copy; 2004 Lock Jaw Disc Golf - Tucson, AZ</p>
                            <p>Made with WAUGS for disc golf enthusiasts</p>
                            <p style="margin-top: 0.5rem;">
                                <a href="privacy.html" target="_blank" class="footer-privacy-link" style="color: #8b5cf6; text-decoration: none;">Privacy Policy</a>
                            </p>
                            <div style="display: flex; gap: 0.5rem; justify-content: center; margin-top: 0.5rem;">
                                <button id="tutorialBtn" class="btn btn-feedback">
                                    📖 Getting Started
                                </button>
                                <button id="feedbackBtn" class="btn btn-feedback">
                                    💬 Send Feedback
                                </button>
                            </div>
                        </div>
                    </div>
                </footer>
            </main>

            <!-- Getting Started Button (only show if tutorial not completed) -->
            ${!userManager.getCurrentUser()?.achievements?.includes('tutorial_complete') ? `
                <button class="getting-started-btn" id="gettingStartedBtn" title="Learn how to use the app">
                    Getting Started
                </button>
            ` : ''}

            <!-- Footer in Bottom Section -->
            <!-- Game Score Modal -->
            ${this.state.showGameScoreModal ? this.renderGameScoreModal() : ''}

            <!-- Routine Completion Modal -->
            ${this.state.showRoutineCompletionModal ? this.renderRoutineCompletionModal() : ''}

            <!-- Permissions Modal -->
            ${this.state.showPermissionsModal ? this.renderPermissionsModal() : ''}

            <!-- Profile Modal -->
            ${this.state.showProfileModal ? this.renderProfileModal() : ''}

            <!-- Friends Panel -->
            ${this.state.showFriendsPanel ? this.renderFriendsPanel() : ''}

            <!-- Notifications Panel -->
            ${this.state.showNotificationsPanel ? this.renderNotificationsPanel() : ''}

            <!-- Challenge Modal -->
            ${this.state.showChallengeModal ? this.renderChallengeModal() : ''}

            <!-- Edit Routine Modal -->
            ${this.state.showEditRoutineModal ? this.renderEditRoutineModal() : ''}

            <!-- Edit Game Modal -->
            ${this.state.showEditGameModal ? this.renderEditGameModal() : ''}

            <!-- Game Builder Modal -->
            ${this.state.showGameBuilder ? gameBuilder.render() : ''}

            <!-- Bulk Log Wizard -->
            ${this.state.showBulkLogWizard ? this.renderBulkLogWizard() : ''}

            <!-- Achievement Splash -->
            ${this.state.achievementSplash ? this.renderAchievementSplash() : ''}

            <!-- Custom Alert -->
            ${this.state.customAlert ? this.renderCustomAlert() : ''}

            <!-- Player Recent Practice Modal -->
            ${this.state.showLeaderboardPlayerPractice ? this.renderPlayerRecentPracticeModal() : ''}

            <!-- Feedback Modal -->
            ${this.state.showFeedbackModal ? this.renderFeedbackModal() : ''}
            ${this.state.simpleScorer ? this.renderSimpleScorer() : ''}
            <!-- Insights Modal -->
            ${this.state.showInsightsModal ? this.renderInsightsModal() : ''}

            <!-- H2H Challenge Modal -->
            ${this.state.showH2HChallengeModal ? this.renderH2HChallengeModal() : ''}

            <!-- Comments Modal -->
            ${this.state.showCommentsModal ? this.renderCommentsModal() : ''}

            <!-- Season Pass Modal -->
            ${this.state.showSeasonModal ? this.renderSeasonModal() : ''}

            <!-- Team Modal -->


            <!-- Create Team Modal -->


            <!-- Browse Teams Modal -->


            <!-- Team Invite Modal -->


            <!-- Getting Started Tutorial -->
            ${this.state.showTutorial ? this.renderTutorial() : ''}

            <!-- First-Time Onboarding Flow -->
            ${this.state.showOnboarding ? renderOnboarding(this.state.onboardingStep, this.state.onboardingData) : ''}
        `;
    }

    /**
     * Render player recent practice modal
     */
    renderPlayerRecentPracticeModal() {
        const playerId = this.state.showLeaderboardPlayerPractice;
        const playerData = this.state.leaderboard.find(p => p.id === playerId);

        if (!playerData || !this.state.otherPlayerStats || this.state.otherPlayerStats.playerId !== playerId) {
            return `
                <div class="modal-overlay">
                    <div class="modal">
                        <div class="modal-header">
                            <h2>Loading...</h2>
                            <button class="modal-close" onclick="app.state.showLeaderboardPlayerPractice = null; app.render();">&times;</button>
                        </div>
                        <div class="modal-body">
                            <p>Loading player data...</p>
                        </div>
                    </div>
                </div>
            `;
        }

        const games = this.state.otherPlayerStats.games || [];
        const routines = this.state.otherPlayerStats.routines || [];
        const sessions = this.state.otherPlayerStats.sessions || [];

        const combined = [...sessions, ...games, ...routines]
            .sort((a, b) => new Date(b.endTime || b.timestamp || b.date) - new Date(a.endTime || a.timestamp || a.date));

        return `
            <div class="modal-overlay" id="playerPracticeModalOverlay">
                <div class="modal" style="max-width: 700px;">
                    <div class="modal-header">
                        <h2>📊 ${playerData.displayName}'s Recent Practice</h2>
                        <button class="modal-close" id="closePlayerPracticeModal">&times;</button>
                    </div>
                    <div class="modal-body">
                        ${combined.length === 0 ? `
                            <p class="empty-state">No recent practice found.</p>
                        ` : `
                            <div style="margin-bottom: 0.5rem; color: var(--text-primary, #e5e7eb); font-size: 0.875rem;">
                                Showing ${combined.length} recent activit${combined.length !== 1 ? 'ies' : 'y'}
                            </div>
                            <div class="recent-practice-scroll" style="max-height: 400px; overflow-y: auto; display: grid; gap: 1rem; padding-right: 0.5rem; border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 1rem; background: white;">
                                ${combined.map(item => {
                                    const isGame = item.gameName && item.gameName !== null;
                                    const isRoutine = item.routineName && item.routineName !== null;
                                    const isSession = !isGame && !isRoutine;
                                    const date = new Date(item.endTime || item.timestamp || item.date).toLocaleDateString();
                                    const points = item.points || 0;

                                    if (isSession) {
                                        return `
                                            <div class="recent-practice-item" style="padding: 1rem; background: #f9fafb; border-radius: 0.5rem; border: 1px solid #e5e7eb;">
                                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                                    <div>
                                                        <div style="font-weight: 600; color: #111827;">🎯 Practice Session</div>
                                                        <div style="font-size: 0.875rem; color: var(--text-primary, #e5e7eb); margin-top: 0.25rem;">
                                                            ${item.distance}ft • ${item.makes}/${item.attempts} (${item.percentage?.toFixed(1) || '0.0'}%)
                                                        </div>
                                                    </div>
                                                    <div style="text-align: right;">
                                                        <div style="font-weight: 600; color: #8b5cf6;">${points} pts</div>
                                                        <div style="font-size: 0.75rem; color: var(--text-primary, #e5e7eb);">${date}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        `;
                                    } else if (isGame) {
                                        return `
                                            <div class="recent-practice-item" style="padding: 1rem; background: #f9fafb; border-radius: 0.5rem; border: 1px solid #e5e7eb;">
                                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                                    <div>
                                                        <div style="font-weight: 600; color: #111827;">🎮 ${item.gameName}</div>
                                                        <div style="font-size: 0.875rem; color: var(--text-primary, #e5e7eb); margin-top: 0.25rem;">
                                                            Score: ${item.score} ${item.totalMakes !== undefined ? `• ${item.totalMakes}/${item.totalAttempts} (${item.percentage?.toFixed(1) || '0.0'}%)` : ''}
                                                        </div>
                                                    </div>
                                                    <div style="text-align: right;">
                                                        <div style="font-weight: 600; color: #8b5cf6;">${points} pts</div>
                                                        <div style="font-size: 0.75rem; color: var(--text-primary, #e5e7eb);">${date}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        `;
                                    } else {
                                        return `
                                            <div class="recent-practice-item" style="padding: 1rem; background: #f9fafb; border-radius: 0.5rem; border: 1px solid #e5e7eb;">
                                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                                    <div>
                                                        <div style="font-weight: 600; color: #111827;">📋 ${item.routineName || item.gameName || 'Practice Session'}</div>
                                                        <div style="font-size: 0.875rem; color: var(--text-primary, #e5e7eb); margin-top: 0.25rem;">
                                                            ${item.totalStats ? `${item.totalStats.totalMakes}/${item.totalStats.totalAttempts} (${item.totalStats.overallPercentage?.toFixed(1) || '0.0'}%)` : ''}${item.duration ? ` • ${item.duration} min` : ''}
                                                        </div>
                                                    </div>
                                                    <div style="text-align: right;">
                                                        <div style="font-weight: 600; color: #8b5cf6;">${points} pts</div>
                                                        <div style="font-size: 0.75rem; color: var(--text-primary, #e5e7eb);">${date}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        `;
                                    }
                                }).join('')}
                            </div>
                        `}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render achievement splash screen
     */
    renderAchievementSplash() {
        const { icon, name, desc, points } = this.state.achievementSplash;

        return `
            <div class="achievement-splash-overlay">
                <div class="achievement-splash">
                    <div class="achievement-splash-glow"></div>
                    <div class="achievement-splash-content">
                        <div class="achievement-splash-header">
                            <div class="achievement-splash-badge">🏆</div>
                            <h2 class="achievement-splash-title">Achievement Unlocked!</h2>
                        </div>
                        <div class="achievement-splash-icon">${icon}</div>
                        <h3 class="achievement-splash-name">${name}</h3>
                        <p class="achievement-splash-desc">${desc}</p>
                        <div class="achievement-splash-points">+${points} points</div>
                    </div>
                    <div class="achievement-splash-sparkles">
                        <span class="sparkle">✨</span>
                        <span class="sparkle">✨</span>
                        <span class="sparkle">✨</span>
                        <span class="sparkle">✨</span>
                        <span class="sparkle">✨</span>
                        <span class="sparkle">✨</span>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render custom alert
     */
    renderCustomAlert() {
        const { message, type } = this.state.customAlert;
        const icons = {
            success: '✅',
            error: '❌',
            warning: '⚠️',
            info: 'ℹ️'
        };

        return `
            <div class="custom-alert ${type}">
                <span class="alert-icon">${icons[type] || icons.info}</span>
                <span class="alert-message">${message}</span>
            </div>
        `;
    }


    // ==========================================
    // DISTANCE SLIDER COMPONENT
    // ==========================================

    /**
     * Render a distance slider component
     * @param {number} selectedDist - currently selected distance
     * @param {string} id - unique ID prefix for this slider instance
     * @returns {string} HTML string
     */
    renderDistanceSlider(selectedDist, id) {
        const DISTANCES = [10, 15, 20, 25, 30, 33, 35, 40, 45, 50];
        const zone = this.getSimpleScorerZone(selectedDist);
        const thumbPct = ((selectedDist - 10) / 40) * 100;
        const clampedPct = Math.max(0, Math.min(100, thumbPct));

        return `
            <div class="dist-slider-wrap" id="${id}Wrap">
                <div class="dist-slider-track-area" id="${id}Track">
                    <div class="dist-slider-rail"></div>
                    <div class="dist-slider-fill" id="${id}Fill" style="width:${clampedPct}%;box-shadow:0 0 10px ${zone.color}40;"></div>
                    ${DISTANCES.map(d => {
                        const pct = ((d - 10) / 40) * 100;
                        const isActive = d <= selectedDist;
                        const isCurrent = d === selectedDist;
                        const z = this.getSimpleScorerZone(d);
                        return `
                            <div class="dist-slider-tick ${isActive ? 'active' : ''} ${isCurrent ? 'current' : ''}" style="left:${pct}%">
                                <div class="dist-slider-tick-mark" style="${isCurrent ? 'background:' + z.color : ''}"></div>
                                <div class="dist-slider-tick-label" style="${isCurrent ? 'color:' + z.color : ''}">${d === 33 ? 'C1' : d}</div>
                            </div>
                        `;
                    }).join('')}
                    <div class="dist-slider-thumb" id="${id}Thumb" style="left:${clampedPct}%;background:${zone.color};box-shadow:0 0 0 3px ${zone.color}40,0 2px 8px rgba(0,0,0,0.4);"></div>
                </div>
                <div class="dist-slider-info">
                    <span class="dist-slider-value" id="${id}Value" style="color:${zone.color}">${selectedDist}ft</span>
                    <div class="dist-slider-zone" id="${id}Zone" style="background:${zone.color}15;border:1px solid ${zone.color}30;">
                        <div class="dist-slider-zone-dot" style="background:${zone.color}"></div>
                        <span style="color:${zone.color}">${zone.label}</span>
                    </div>
                </div>
                <button type="button" class="dist-slider-custom-toggle" id="${id}CustomToggle">+ Custom Distance</button>
                <div class="dist-slider-custom-row" id="${id}CustomRow" style="display:none;">
                    <input type="number" class="dist-slider-custom-input" id="${id}CustomInput" min="5" max="100" placeholder="5–100 ft">
                    <button type="button" class="dist-slider-custom-btn" id="${id}CustomSet" style="background:${zone.color}">Set</button>
                    <button type="button" class="dist-slider-custom-cancel" id="${id}CustomCancel">✕</button>
                </div>
            </div>
        `;
    }

    /**
     * Initialize distance slider event handling
     * @param {string} id - unique ID prefix matching renderDistanceSlider
     * @param {function} onChange - callback(distance) called when value changes
     * @param {number} initialDist - starting distance
     */
    initDistanceSlider(id, onChange, initialDist) {
        const DISTANCES = [10, 15, 20, 25, 30, 33, 35, 40, 45, 50];
        const track = document.getElementById(`${id}Track`);
        if (!track) return;

        let currentDist = initialDist || 20;
        let isDragging = false;

        const snapToNearest = (val) => {
            const clamped = Math.max(10, Math.min(50, val));
            let closest = DISTANCES[0];
            let minDiff = Math.abs(clamped - closest);
            for (const d of DISTANCES) {
                const diff = Math.abs(clamped - d);
                if (diff < minDiff) { minDiff = diff; closest = d; }
            }
            return closest;
        };

        const getValFromX = (clientX) => {
            const rect = track.getBoundingClientRect();
            const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            return snapToNearest(10 + pct * 40);
        };

        const updateUI = (dist) => {
            const zone = this.getSimpleScorerZone(dist);
            const pct = Math.max(0, Math.min(100, ((dist - 10) / 40) * 100));
            const fill = document.getElementById(`${id}Fill`);
            const thumb = document.getElementById(`${id}Thumb`);
            const valEl = document.getElementById(`${id}Value`);
            const zoneEl = document.getElementById(`${id}Zone`);

            if (fill) {
                fill.style.width = `${pct}%`;
                fill.style.boxShadow = `0 0 10px ${zone.color}40`;
                if (isDragging) fill.classList.add('dragging');
                else fill.classList.remove('dragging');
            }
            if (thumb) {
                thumb.style.left = `${pct}%`;
                thumb.style.background = zone.color;
                thumb.style.boxShadow = `0 0 0 3px ${zone.color}40,0 2px 8px rgba(0,0,0,0.4)`;
                if (isDragging) thumb.classList.add('dragging');
                else thumb.classList.remove('dragging');
            }
            if (valEl) {
                valEl.textContent = `${dist}ft`;
                valEl.style.color = zone.color;
            }
            if (zoneEl) {
                zoneEl.style.background = `${zone.color}15`;
                zoneEl.style.border = `1px solid ${zone.color}30`;
                zoneEl.innerHTML = `<div class="dist-slider-zone-dot" style="background:${zone.color}"></div><span style="color:${zone.color}">${zone.label}</span>`;
            }

            // Update ticks
            track.querySelectorAll('.dist-slider-tick').forEach((tick, i) => {
                const d = DISTANCES[i];
                const z = this.getSimpleScorerZone(d);
                tick.classList.toggle('active', d <= dist);
                tick.classList.toggle('current', d === dist);
                const mark = tick.querySelector('.dist-slider-tick-mark');
                const label = tick.querySelector('.dist-slider-tick-label');
                if (mark) mark.style.background = d === dist ? z.color : '';
                if (label) label.style.color = d === dist ? z.color : '';
            });

            // Update custom set button color
            const setBtn = document.getElementById(`${id}CustomSet`);
            if (setBtn) setBtn.style.background = zone.color;
        };

        const setValue = (dist) => {
            currentDist = dist;
            updateUI(dist);
            if (onChange) onChange(dist);
        };

        const onPointerDown = (e) => {
            e.preventDefault();
            isDragging = true;
            setValue(getValFromX(e.clientX));

            const onMove = (ev) => { if (isDragging) setValue(getValFromX(ev.clientX)); };
            const onUp = () => {
                isDragging = false;
                updateUI(currentDist);
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        };

        track.addEventListener('pointerdown', onPointerDown);

        // Custom distance toggle
        const toggleBtn = document.getElementById(`${id}CustomToggle`);
        const customRow = document.getElementById(`${id}CustomRow`);
        const customInput = document.getElementById(`${id}CustomInput`);
        const customSet = document.getElementById(`${id}CustomSet`);
        const customCancel = document.getElementById(`${id}CustomCancel`);

        if (toggleBtn && customRow) {
            toggleBtn.addEventListener('click', () => {
                toggleBtn.style.display = 'none';
                customRow.style.display = 'flex';
                if (customInput) customInput.focus();
            });
        }
        if (customSet && customInput) {
            customSet.addEventListener('click', () => {
                const val = parseInt(customInput.value);
                if (val >= 5 && val <= 100) {
                    setValue(val);
                    if (toggleBtn) toggleBtn.style.display = 'block';
                    if (customRow) customRow.style.display = 'none';
                    customInput.value = '';
                }
            });
        }
        if (customCancel) {
            customCancel.addEventListener('click', () => {
                if (toggleBtn) toggleBtn.style.display = 'block';
                if (customRow) customRow.style.display = 'none';
                if (customInput) customInput.value = '';
            });
        }
        if (customInput) {
            customInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    if (customSet) customSet.click();
                }
            });
        }
    }

    // ==========================================
    // SIMPLE SCORER
    // ==========================================

    /**
     * Get zone info for a distance
     */
    getSimpleScorerZone(dist) {
        if (dist <= 11) return { label: 'Tap-in', color: '#10b981' };
        if (dist <= 22) return { label: 'C1 Inner', color: '#3b82f6' };
        if (dist <= 33) return { label: 'Circle 1', color: '#f59e0b' };
        if (dist <= 66) return { label: 'Circle 2', color: '#ef4444' };
        return { label: 'Long Range', color: '#7c3aed' };
    }

    /**
     * Render the full-screen Simple Scorer overlay
     */
    renderSimpleScorer() {
        const screen = this.state.simpleScorerScreen;
        const dist = this.state.simpleScorerDistance || 20;
        const makes = this.state.simpleScorerMakes;
        const misses = this.state.simpleScorerMisses;
        const total = makes + misses;
        const accuracy = total > 0 ? ((makes / total) * 100).toFixed(1) : '0.0';
        const history = this.state.simpleScorerHistory;
        const zone = this.getSimpleScorerZone(dist);
        const timerSec = this.state.simpleScorerTimerSeconds;
        const timerStr = `${Math.floor(timerSec / 60)}:${(timerSec % 60).toString().padStart(2, '0')}`;

        if (screen === 'distance' || screen === 'scoring') {
            const accColor = parseFloat(accuracy) >= 70 ? '#10b981' : parseFloat(accuracy) >= 50 ? '#f59e0b' : '#ef4444';
            return `
                <div class="simple-scorer-overlay" id="simpleScorerOverlay">
                    <div class="ss-flash" id="ssFlash"></div>

                    <div class="ss-header" style="position:relative;z-index:2;">
                        <button class="ss-header-btn" id="ssCancel">✕ Cancel</button>
                        <button class="ss-timer-btn ${this.state.simpleScorerTimerRunning ? 'running' : ''}" id="ssTimerToggle">
                            ⏱️ ${timerStr}
                        </button>
                        <button class="ss-header-btn ${history.length === 0 ? 'disabled' : ''}" id="ssUndo">↩ Undo</button>
                    </div>

                    <div class="ss-scoring-body">
                        <!-- Distance Slider -->
                        <div id="ssSliderContainer" class="${total > 0 ? 'dist-slider-locked' : ''}" style="margin-bottom: 0.75rem;">
                            ${this.renderDistanceSlider(dist, 'ssSlider')}
                        </div>

                        <!-- Score display (tap to edit) -->
                        <div class="ss-score-display" id="ssScoreDisplay" title="Tap to edit">
                            <div class="ss-score-big" id="ssScoreBig">
                                ${makes}<span class="ss-score-slash">/</span>${total}
                            </div>
                            <div class="ss-score-pct" style="color:${accColor}">${accuracy}%</div>
                        </div>

                        <!-- Inline edit (hidden by default) -->
                        <div class="ss-inline-edit" id="ssInlineEdit" style="display:none;">
                            <div class="ss-inline-row">
                                <input type="number" id="ssEditMakes" min="0" max="500" value="${makes}" class="ss-inline-input">
                                <span class="ss-inline-slash">/</span>
                                <input type="number" id="ssEditAttempts" min="0" max="500" value="${total}" class="ss-inline-input">
                            </div>
                            <div class="ss-inline-actions">
                                <button class="ss-inline-cancel" id="ssEditCancel">Cancel</button>
                                <button class="ss-inline-apply" id="ssEditApply">Apply</button>
                            </div>
                        </div>

                        <!-- Putt tracker dots -->
                        ${total > 0 ? `
                            <div class="ss-putt-dots">
                                ${history.map(h => `<div class="ss-dot" style="background:${h.type === 'make' ? '#10b981' : '#ef4444'}"></div>`).join('')}
                            </div>
                        ` : ''}

                        <!-- Make / Miss buttons -->
                        <div class="ss-buttons-grid">
                            <button class="ss-make-btn" id="ssMakeBtn">
                                <span class="ss-btn-emoji">✅</span>
                                <span class="ss-btn-label">MAKE</span>
                                <span class="ss-btn-count">${makes}</span>
                            </button>
                            <button class="ss-miss-btn" id="ssMissBtn">
                                <span class="ss-btn-emoji">❌</span>
                                <span class="ss-btn-label">MISS</span>
                                <span class="ss-btn-count">${misses}</span>
                            </button>
                        </div>
                    </div>

                    <!-- Bottom actions -->
                    <div class="ss-bottom-actions">
                        <button class="ss-reset-btn" id="ssReset">🔄 Reset</button>
                        <button class="ss-submit-btn ${total === 0 ? 'disabled' : ''}" id="ssSubmit">
                            Submit Session (${makes}/${total})
                        </button>
                    </div>
                </div>
            `;
        }

        if (screen === 'summary') {
            const saved = this.state.simpleScorerSavedSession;
            const pts = saved?.points || 0;
            const emoji = parseFloat(accuracy) >= 70 ? '🔥' : parseFloat(accuracy) >= 50 ? '👍' : '💪';
            return `
                <div class="simple-scorer-overlay" id="simpleScorerOverlay">
                    <div class="ss-summary-content">
                        <div class="ss-summary-emoji">${emoji}</div>
                        <h2 class="ss-summary-title">Session Complete!</h2>
                        <p class="ss-summary-sub">${dist}ft • ${timerStr}</p>

                        <div class="ss-summary-card">
                            <div class="ss-summary-big">${makes}<span class="ss-score-slash">/</span>${total}</div>
                            <div class="ss-score-pct" style="color:${parseFloat(accuracy) >= 70 ? '#10b981' : parseFloat(accuracy) >= 50 ? '#f59e0b' : '#ef4444'}">${accuracy}%</div>

                            <div class="ss-summary-stats">
                                <div>
                                    <div class="ss-stat-val" style="color:#10b981">${makes}</div>
                                    <div class="ss-stat-label">Makes</div>
                                </div>
                                <div>
                                    <div class="ss-stat-val" style="color:#ef4444">${misses}</div>
                                    <div class="ss-stat-label">Misses</div>
                                </div>
                                <div>
                                    <div class="ss-stat-val" style="color:#f59e0b">${pts}</div>
                                    <div class="ss-stat-label">Points</div>
                                </div>
                            </div>
                        </div>

                        <!-- Putt tracker replay -->
                        <div class="ss-putt-dots" style="margin-bottom:2rem">
                            ${history.map(h => `<div class="ss-dot" style="background:${h.type === 'make' ? '#10b981' : '#ef4444'};width:16px;height:16px"></div>`).join('')}
                        </div>

                        <div class="ss-summary-actions">
                            <button class="ss-new-session-btn" id="ssNewSession">🎯 New Session</button>
                            <button class="ss-done-btn" id="ssDone">✅ Done</button>
                        </div>
                    </div>
                </div>
            `;
        }

        return '';
    }

    /**
     * Open Simple Scorer
     */
    openSimpleScorer(presetDistance) {
        this.state.simpleScorer = true;
        this.state.simpleScorerScreen = 'scoring';
        this.state.simpleScorerDistance = presetDistance || 20;
        this.state.simpleScorerMakes = 0;
        this.state.simpleScorerMisses = 0;
        this.state.simpleScorerHistory = [];
        this.state.simpleScorerTimerRunning = false;
        this.state.simpleScorerTimerSeconds = 0;
        this.state.simpleScorerSavedSession = null;
        if (this._simpleScorerTimerInterval) {
            clearInterval(this._simpleScorerTimerInterval);
            this._simpleScorerTimerInterval = null;
        }
        this.render();
        // Auto-start timer immediately when scorer opens
        this.simpleScorerStartTimer();
    }

    /**
     * Close Simple Scorer
     */
    closeSimpleScorer() {
        if (this._simpleScorerTimerInterval) {
            clearInterval(this._simpleScorerTimerInterval);
            this._simpleScorerTimerInterval = null;
        }
        this.state.simpleScorer = false;
        this.state.simpleScorerTimerRunning = false;
        this.state.simpleScorerTimerSeconds = 0;
        this.render();
    }

    // ==================== GROUP SCORER ====================

    /**
     * Open Group Scorer - player select step
     */
    openGroupScorer() {
        const currentUser = userManager.getCurrentUser();
        if (!currentUser) {
            this.showCustomAlert('Please sign in to use Group Scorer.', 'error');
            return;
        }
        // Build self entry for player list
        const selfEntry = {
            id: currentUser.id,
            displayName: currentUser.displayName || 'Me',
            photoURL: currentUser.photoURL || currentUser.profilePictureURL || null
        };
        this.state.showGroupScorer = true;
        this.state.groupScorerStep = 1;
        this.state.groupScorerPlayers = [selfEntry]; // start with self selected
        this.state.groupScorerPlayerScores = {};
        this.state.groupScorerActivePlayerId = currentUser.id;
        this.state.groupScorerDistance = 20;
        this.state.groupScorerTimerRunning = false;
        this.state.groupScorerTimerSeconds = 0;
        this.state.groupScorerAutoAdvance = false;
        this.state.groupScorerSummaryData = null;
        if (this._groupScorerTimerInterval) { clearInterval(this._groupScorerTimerInterval); this._groupScorerTimerInterval = null; }
        this.render();
    }

    /**
     * Close Group Scorer overlay
     */
    closeGroupScorer() {
        if (this._groupScorerTimerInterval) { clearInterval(this._groupScorerTimerInterval); this._groupScorerTimerInterval = null; }
        this.state.showGroupScorer = false;
        this.state.groupScorerTimerRunning = false;
        this.render();
    }

    /**
     * Start Group Scorer scoring step after player selection
     */
    groupScorerStartScoring() {
        const players = this.state.groupScorerPlayers;
        if (players.length < 2) {
            this.showCustomAlert('Add at least one friend to start a group session.', 'error');
            return;
        }
        // Initialise score state for every player
        const scores = {};
        players.forEach(p => { scores[p.id] = { makes: 0, misses: 0, history: [] }; });
        this.state.groupScorerPlayerScores = scores;
        this.state.groupScorerActivePlayerId = players[0].id;
        this.state.groupScorerStep = 2;
        this.render();
        this.groupScorerStartTimer();
    }

    /** Start/resume group scorer timer */
    groupScorerStartTimer() {
        this.state.groupScorerTimerRunning = true;
        this._groupScorerTimerStart = Date.now() - (this.state.groupScorerTimerSeconds * 1000);
        if (this._groupScorerTimerInterval) clearInterval(this._groupScorerTimerInterval);
        this._groupScorerTimerInterval = setInterval(() => {
            this.state.groupScorerTimerSeconds = Math.floor((Date.now() - this._groupScorerTimerStart) / 1000);
            const sec = this.state.groupScorerTimerSeconds;
            const el = document.getElementById('gsTimerToggle');
            if (el) el.textContent = `⏱️ ${Math.floor(sec/60)}:${(sec%60).toString().padStart(2,'0')}`;
        }, 1000);
    }

    /** Pause group scorer timer */
    groupScorerPauseTimer() {
        this.state.groupScorerTimerRunning = false;
        if (this._groupScorerTimerInterval) { clearInterval(this._groupScorerTimerInterval); this._groupScorerTimerInterval = null; }
    }

    /** Record a make for the active player */
    groupScorerMake() {
        const pid = this.state.groupScorerActivePlayerId;
        if (!pid) return;
        const s = this.state.groupScorerPlayerScores[pid];
        if (!s) return;
        s.makes++;
        s.history.push('make');
        // Flash green
        const flash = document.getElementById('gsFlash');
        if (flash) { flash.style.background = 'rgba(16,185,129,0.25)'; flash.style.opacity = '1'; setTimeout(() => { flash.style.opacity = '0'; }, 220); }
        if (this.state.groupScorerAutoAdvance) this.groupScorerAdvancePlayer();
        this._groupScorerUpdateUI();
    }

    /** Record a miss for the active player */
    groupScorerMiss() {
        const pid = this.state.groupScorerActivePlayerId;
        if (!pid) return;
        const s = this.state.groupScorerPlayerScores[pid];
        if (!s) return;
        s.misses++;
        s.history.push('miss');
        // Flash red
        const flash = document.getElementById('gsFlash');
        if (flash) { flash.style.background = 'rgba(239,68,68,0.25)'; flash.style.opacity = '1'; setTimeout(() => { flash.style.opacity = '0'; }, 220); }
        if (this.state.groupScorerAutoAdvance) this.groupScorerAdvancePlayer();
        this._groupScorerUpdateUI();
    }

    /** Undo last putt for the active player */
    groupScorerUndo() {
        const pid = this.state.groupScorerActivePlayerId;
        if (!pid) return;
        const s = this.state.groupScorerPlayerScores[pid];
        if (!s || s.history.length === 0) return;
        const last = s.history.pop();
        if (last === 'make') s.makes--; else s.misses--;
        this._groupScorerUpdateUI();
    }

    /** Advance active player to next in list */
    groupScorerAdvancePlayer() {
        const players = this.state.groupScorerPlayers;
        const idx = players.findIndex(p => p.id === this.state.groupScorerActivePlayerId);
        this.state.groupScorerActivePlayerId = players[(idx + 1) % players.length].id;
    }

    /** Set active player directly (pill tap) */
    groupScorerSetActivePlayer(playerId) {
        this.state.groupScorerActivePlayerId = playerId;
        this._groupScorerUpdateUI();
    }

    /** Update just the dynamic parts of the group scorer without full re-render */
    _groupScorerUpdateUI() {
        const pid = this.state.groupScorerActivePlayerId;
        const scores = this.state.groupScorerPlayerScores;
        const dist = this.state.groupScorerDistance;

        // Update each player pill
        this.state.groupScorerPlayers.forEach(p => {
            const s = scores[p.id] || { makes: 0, misses: 0, history: [] };
            const total = s.makes + s.misses;
            const pct = total > 0 ? ((s.makes/total)*100).toFixed(0) : '-';
            const el = document.querySelector(`.gs-pill[data-pid="${p.id}"]`);
            if (el) {
                el.classList.toggle('active', p.id === pid);
                const scoreEl = el.querySelector('.gs-pill-score');
                if (scoreEl) scoreEl.textContent = `${s.makes}/${total} (${pct}%)`;
            }
        });

        // Update main score display for active player
        const s = scores[pid] || { makes: 0, misses: 0, history: [] };
        const total = s.makes + s.misses;
        const accuracy = total > 0 ? ((s.makes/total)*100).toFixed(1) : '0.0';
        const accColor = parseFloat(accuracy) >= 70 ? '#10b981' : parseFloat(accuracy) >= 50 ? '#f59e0b' : '#ef4444';

        const bigEl = document.getElementById('gsScoreBig');
        if (bigEl) bigEl.innerHTML = `${s.makes}<span class="ss-score-slash">/</span>${total}`;
        const pctEl = document.getElementById('gsScorePct');
        if (pctEl) { pctEl.textContent = `${accuracy}%`; pctEl.style.color = accColor; }

        // Update make/miss counts
        const makeCountEl = document.getElementById('gsMakeCount');
        if (makeCountEl) makeCountEl.textContent = s.makes;
        const missCountEl = document.getElementById('gsMissCount');
        if (missCountEl) missCountEl.textContent = s.misses;

        // Update undo button
        const undoBtn = document.getElementById('gsUndo');
        if (undoBtn) undoBtn.classList.toggle('disabled', s.history.length === 0);

        // Update putt dots for active player
        const dotsEl = document.getElementById('gsPuttDots');
        if (dotsEl) {
            dotsEl.innerHTML = s.history.map(h =>
                `<div class="ss-dot" style="background:${h === 'make' ? '#10b981' : '#ef4444'}"></div>`
            ).join('');
        }

        // Update submit button
        const hasScores = Object.values(scores).some(sc => (sc.makes + sc.misses) > 0);
        const submitBtn = document.getElementById('gsSubmit');
        if (submitBtn) submitBtn.classList.toggle('disabled', !hasScores);
    }

    /**
     * Render the full Group Scorer overlay (all steps)
     */
    renderGroupScorer() {
        const step = this.state.groupScorerStep;

        if (step === 1) return this._renderGroupScorerStep1();
        if (step === 2) return this._renderGroupScorerStep2();
        if (step === 3) return this._renderGroupScorerStep3();
        return '';
    }

    /** Step 1: Player selection */
    _renderGroupScorerStep1() {
        const currentUser = userManager.getCurrentUser();
        const currentUserId = currentUser?.id || '';
        const selectedIds = new Set(this.state.groupScorerPlayers.map(p => p.id));

        // Build player list: self + friends
        const friends = this.state.friends || [];
        const allPlayers = [];
        if (currentUser) {
            allPlayers.push({
                id: currentUserId,
                displayName: currentUser.displayName || 'Me',
                photoURL: currentUser.photoURL || currentUser.profilePictureURL || null,
                isSelf: true
            });
        }
        friends.forEach(f => {
            if (f.id !== currentUserId) allPlayers.push({ ...f, isSelf: false });
        });

        const canStart = selectedIds.size >= 2;

        return `
            <div class="gs-overlay" id="groupScorerOverlay">
                <div class="gs-setup">
                    <div class="gs-setup-header">
                        <button class="gs-close-btn" id="gsClose">✕</button>
                        <h2 class="gs-setup-title">👥 Group Session</h2>
                        <div style="width:40px"></div>
                    </div>
                    <p class="gs-setup-sub">Select players to score together. You are always included.</p>

                    <div class="gs-player-list">
                        ${allPlayers.map(p => {
                            const selected = selectedIds.has(p.id);
                            const avatar = p.photoURL
                                ? `<img src="${p.photoURL}" class="gs-avatar" alt="${p.displayName}">`
                                : `<div class="gs-avatar gs-avatar-initials">${(p.displayName||'?')[0].toUpperCase()}</div>`;
                            return `
                                <div class="gs-player-row ${selected ? 'selected' : ''} ${p.isSelf ? 'self' : ''}"
                                     data-gs-player-id="${p.id}"
                                     data-gs-player-name="${p.displayName}"
                                     data-gs-player-photo="${p.photoURL || ''}"
                                     data-gs-is-self="${p.isSelf}">
                                    ${avatar}
                                    <span class="gs-player-name">${p.displayName}${p.isSelf ? ' <span class="gs-you-badge">you</span>' : ''}</span>
                                    <div class="gs-check ${selected ? 'checked' : ''}">
                                        ${selected ? '✓' : ''}
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>

                    ${allPlayers.length <= 1 ? `
                        <div class="gs-no-friends">
                            <p>Add friends to score together!</p>
                            <p style="font-size:0.85rem;color: var(--text-primary, #e5e7eb);">Go to the Leaderboard tab to find and add friends.</p>
                        </div>
                    ` : ''}

                    <label class="gs-auto-label" style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.75rem;font-size:0.85rem;color: var(--text-primary, #e5e7eb);">
                        <input type="checkbox" id="gsRequireApproval" ${this.state.groupScorerRequireApproval ? 'checked' : ''}>
                        Require friends to approve their sessions
                    </label>

                    <button class="gs-start-btn ${canStart ? '' : 'disabled'}" id="gsStartScoring" ${canStart ? '' : 'disabled'}>
                        ▶ Start Scoring (${selectedIds.size} player${selectedIds.size !== 1 ? 's' : ''})
                    </button>
                </div>
            </div>`;
    }

    /** Step 2: Scoring */
    _renderGroupScorerStep2() {
        const players = this.state.groupScorerPlayers;
        const scores = this.state.groupScorerPlayerScores;
        const activePid = this.state.groupScorerActivePlayerId;
        const dist = this.state.groupScorerDistance;
        const timerSec = this.state.groupScorerTimerSeconds;
        const timerStr = `${Math.floor(timerSec/60)}:${(timerSec%60).toString().padStart(2,'0')}`;
        const total2 = (players.length > 0) ? '' : '';

        const activeScore = scores[activePid] || { makes: 0, misses: 0, history: [] };
        const totalActive = activeScore.makes + activeScore.misses;
        const accActive = totalActive > 0 ? ((activeScore.makes/totalActive)*100).toFixed(1) : '0.0';
        const accColor = parseFloat(accActive) >= 70 ? '#10b981' : parseFloat(accActive) >= 50 ? '#f59e0b' : '#ef4444';
        const activePlayer = players.find(p => p.id === activePid);
        const hasAnyScores = Object.values(scores).some(s => (s.makes + s.misses) > 0);

        return `
            <div class="gs-overlay" id="groupScorerOverlay">
                <div class="ss-flash" id="gsFlash"></div>

                <!-- Header -->
                <div class="ss-header" style="position:relative;z-index:2;">
                    <button class="ss-header-btn" id="gsCancel">✕ Cancel</button>
                    <button class="ss-timer-btn ${this.state.groupScorerTimerRunning ? 'running' : ''}" id="gsTimerToggle">
                        ⏱️ ${timerStr}
                    </button>
                    <button class="ss-header-btn ${activeScore.history.length === 0 ? 'disabled' : ''}" id="gsUndo">↩ Undo</button>
                </div>

                <!-- Player pill row -->
                <div class="gs-pills-row">
                    ${players.map(p => {
                        const s = scores[p.id] || { makes: 0, misses: 0 };
                        const tot = s.makes + s.misses;
                        const pct = tot > 0 ? ((s.makes/tot)*100).toFixed(0) : '-';
                        const avatar = p.photoURL
                            ? `<img src="${p.photoURL}" class="gs-pill-avatar" alt="${p.displayName}">`
                            : `<div class="gs-pill-avatar gs-avatar-initials">${(p.displayName||'?')[0].toUpperCase()}</div>`;
                        return `
                            <div class="gs-pill ${p.id === activePid ? 'active' : ''}" data-pid="${p.id}">
                                ${avatar}
                                <div class="gs-pill-info">
                                    <span class="gs-pill-name">${p.displayName.split(' ')[0]}</span>
                                    <span class="gs-pill-score">${s.makes}/${tot} (${pct}%)</span>
                                </div>
                            </div>`;
                    }).join('')}
                </div>

                <!-- Active player label -->
                <div class="gs-active-label">
                    Scoring for <strong>${activePlayer?.displayName || ''}</strong>
                    <label class="gs-auto-label">
                        <input type="checkbox" id="gsAutoAdvance" ${this.state.groupScorerAutoAdvance ? 'checked' : ''}>
                        Auto-advance
                    </label>
                </div>

                <div class="ss-scoring-body" style="padding-top:0.25rem">
                    <!-- Distance slider (locks after first putt) -->
                    <div id="gsSliderContainer" class="${hasAnyScores ? 'dist-slider-locked' : ''}" style="margin-bottom:0.75rem;">
                        ${this.renderDistanceSlider(dist, 'gsSlider')}
                    </div>

                    <!-- Score display -->
                    <div class="ss-score-display">
                        <div class="ss-score-big" id="gsScoreBig">
                            ${activeScore.makes}<span class="ss-score-slash">/</span>${totalActive}
                        </div>
                        <div class="ss-score-pct" id="gsScorePct" style="color:${accColor}">${accActive}%</div>
                    </div>

                    <!-- Putt history dots for active player -->
                    <div class="ss-putt-dots" id="gsPuttDots">
                        ${activeScore.history.map(h =>
                            `<div class="ss-dot" style="background:${h === 'make' ? '#10b981' : '#ef4444'}"></div>`
                        ).join('')}
                    </div>

                    <!-- Make / Miss buttons -->
                    <div class="ss-buttons-grid">
                        <button class="ss-make-btn" id="gsMakeBtn">
                            <span class="ss-btn-emoji">✅</span>
                            <span class="ss-btn-label">MAKE</span>
                            <span class="ss-btn-count" id="gsMakeCount">${activeScore.makes}</span>
                        </button>
                        <button class="ss-miss-btn" id="gsMissBtn">
                            <span class="ss-btn-emoji">❌</span>
                            <span class="ss-btn-label">MISS</span>
                            <span class="ss-btn-count" id="gsMissCount">${activeScore.misses}</span>
                        </button>
                    </div>
                </div>

                <!-- Bottom actions -->
                <div class="ss-bottom-actions">
                    <button class="ss-reset-btn" id="gsNextPlayer">→ Next Player</button>
                    <button class="ss-submit-btn ${hasAnyScores ? '' : 'disabled'}" id="gsSubmit">
                        Save Group Session
                    </button>
                </div>
            </div>`;
    }

    /** Step 3: Group summary */
    _renderGroupScorerStep3() {
        const summary = this.state.groupScorerSummaryData || [];
        const timerSec = this.state.groupScorerTimerSeconds;
        const timerStr = `${Math.floor(timerSec/60)}:${(timerSec%60).toString().padStart(2,'0')}`;
        const dist = this.state.groupScorerDistance;

        const sorted = [...summary].sort((a,b) => (b.makes/(b.makes+b.misses)||0) - (a.makes/(a.makes+a.misses)||0));

        return `
            <div class="gs-overlay" id="groupScorerOverlay">
                <div class="ss-summary-content" style="padding-top:2rem">
                    <div class="ss-summary-emoji">🏆</div>
                    <h2 class="ss-summary-title">Group Session Complete!</h2>
                    <p class="ss-summary-sub">${dist}ft • ${timerStr} • ${summary.length} players</p>

                    <div class="gs-results-list">
                        ${sorted.map((p, idx) => {
                            const total = p.makes + p.misses;
                            const pct = total > 0 ? ((p.makes/total)*100).toFixed(1) : '0.0';
                            const color = parseFloat(pct) >= 70 ? '#10b981' : parseFloat(pct) >= 50 ? '#f59e0b' : '#ef4444';
                            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx+1}.`;
                            return `
                                <div class="gs-result-row">
                                    <span class="gs-result-rank">${medal}</span>
                                    <span class="gs-result-name">${p.displayName}</span>
                                    <span class="gs-result-score" style="color:${color}">${p.makes}/${total}</span>
                                    <span class="gs-result-pct" style="color:${color}">${pct}%</span>
                                    <span class="gs-result-pts">+${p.points}pts</span>
                                    ${p.newAchievements && p.newAchievements.length > 0
                                        ? `<span class="gs-result-achievements" title="${p.newAchievements.join(', ')}">🏅×${p.newAchievements.length}</span>`
                                        : ''}
                                </div>`;
                        }).join('')}
                    </div>

                    <div class="ss-summary-actions">
                        <button class="ss-done-btn" id="gsDone">✅ Done</button>
                    </div>
                </div>
            </div>`;
    }

    /**
     * Submit Group Scorer — save each player, award XP + achievements
     */
    async groupScorerSubmit() {
        const players = this.state.groupScorerPlayers;
        const scores = this.state.groupScorerPlayerScores;
        const dist = this.state.groupScorerDistance;
        const currentUser = userManager.getCurrentUser();
        const currentUserId = currentUser?.id;

        // Check at least one player has putts
        const hasScores = Object.values(scores).some(s => (s.makes + s.misses) > 0);
        if (!hasScores) {
            this.showCustomAlert('Please record some putts before saving.', 'error');
            return;
        }

        this.groupScorerPauseTimer();

        // Check online
        if (!offlineQueueManager.checkOnline()) {
            this.showCustomAlert('Group sessions require an internet connection.', 'error');
            return;
        }

        showSpinner('Saving group session…');

        try {
            const { calculateSessionPoints } = await import('./utils/calculations.js');
            const now = new Date();
            const date = getLocalDateString(now);
            const timestamp = now.toISOString();
            const durationMinutes = this.state.groupScorerTimerSeconds > 0
                ? Math.max(1, Math.ceil(this.state.groupScorerTimerSeconds / 60)) : null;

            const summaryData = [];

            for (const player of players) {
                const sc = scores[player.id];
                if (!sc) continue;
                const makes = sc.makes;
                const total = makes + sc.misses;
                if (total === 0) continue; // skip players with no putts

                const { points, percentage } = calculateSessionPoints(makes, total, dist);

                const sessionData = {
                    distance: dist,
                    makes,
                    attempts: total,
                    percentage,
                    points,
                    date,
                    timestamp,
                    duration: durationMinutes,
                    notes: 'Group Session'
                };

                let newAchievements = [];

                if (player.id === currentUserId) {
                    // ── Current user: use normal save pipeline ──────────────────
                    await userManager.addSession(sessionData);
                    await userManager.reloadCurrentUser();
                    await this.awardSeasonXp('practiceSession');
                    await userManager.loadSessions();

                    // Challenges (H2H + friend) for current user only
                    const latestSession = userManager.sessions[0];
                    try { await this.updateActiveH2HChallenges(latestSession); } catch(e) {}
                    try { await this.updateActiveFriendChallenges(latestSession); } catch(e) {}

                    // Daily challenge for current user
                    try {
                        const dailyResult = await insightsManager.checkDailyChallengeProgress({ distance: dist, makes, attempts: total, percentage });
                        if (dailyResult?.completed) {
                            this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                            this.showCustomAlert(`🎯 Daily Challenge Complete! +${dailyResult.reward} points!`, 'success');
                            await this.awardSeasonXp('dailyChallenge');
                        } else {
                            this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                        }
                    } catch(e) { console.error('Daily challenge error:', e); }

                    // Achievements for current user
                    try {
                        newAchievements = await achievementManager.checkAchievements(
                            this.state.recentRoutines || [], this.state.recentGames || []
                        );
                        if (newAchievements && newAchievements.length > 0) {
                            this.showAchievementSplash(newAchievements[0]);
                        }
                    } catch(e) { console.error('Achievement check error:', e); }

                    await userManager.reloadCurrentUser();

                } else {
                    // ── Other players: direct Firestore write + XP + achievements ──
                    const sessionId = `gs_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                    // Write session to their account — active immediately (no pending)
                    const theirSession = {
                        id: sessionId,
                        userId: player.id,
                        ...sessionData,
                        loggedBy: currentUserId,
                        loggedByName: currentUser?.displayName || 'Group Session'
                    };
                    await storageManager.set(`users/${player.id}/sessions`, sessionId, theirSession);

                    // Season XP for them
                    await this.awardSeasonXpForUser(player.id, 'practiceSession');

                    // Achievements for them
                    try {
                        newAchievements = await achievementManager.checkAchievementsForUser(player.id);
                    } catch(e) { console.error(`Achievement check error for ${player.id}:`, e); }
                }

                summaryData.push({
                    playerId: player.id,
                    displayName: player.displayName,
                    makes,
                    misses: sc.misses,
                    points,
                    percentage,
                    newAchievements
                });
            }

            // Reload leaderboard + social
            await this.loadLeaderboard();
            await this.loadRecentPractice();
            await this.loadSocialData();

            removeSpinner();

            // Show summary screen
            this.state.groupScorerSummaryData = summaryData;
            this.state.groupScorerStep = 3;
            this.render();

        } catch (error) {
            removeSpinner();
            console.error('Group scorer submit error:', error);
            this.showCustomAlert('Error saving group session: ' + error.message, 'error');
        }
    }

    /**
     * Simple Scorer: Select distance and move to scoring     */
    simpleScorerSelectDistance(dist) {
        this.state.simpleScorerDistance = dist;
        this.state.simpleScorerScreen = 'scoring';
        this.state.simpleScorerMakes = 0;
        this.state.simpleScorerMisses = 0;
        this.state.simpleScorerHistory = [];
        this.state.simpleScorerTimerRunning = false;
        this.state.simpleScorerTimerSeconds = 0;
        this.render();
    }

    /**
     * Simple Scorer: Record a make
     */
    simpleScorerMake() {
        this.state.simpleScorerMakes++;
        this.state.simpleScorerHistory.push({ type: 'make' });
        this.simpleScorerAutoStartTimer();
        this.simpleScorerFlash('make');
        this.simpleScorerUpdateDOM();
    }

    /**
     * Simple Scorer: Record a miss
     */
    simpleScorerMiss() {
        this.state.simpleScorerMisses++;
        this.state.simpleScorerHistory.push({ type: 'miss' });
        this.simpleScorerAutoStartTimer();
        this.simpleScorerFlash('miss');
        this.simpleScorerUpdateDOM();
    }

    /**
     * Simple Scorer: Undo last putt
     */
    simpleScorerUndo() {
        if (this.state.simpleScorerHistory.length === 0) return;
        const last = this.state.simpleScorerHistory.pop();
        if (last.type === 'make') this.state.simpleScorerMakes = Math.max(0, this.state.simpleScorerMakes - 1);
        else this.state.simpleScorerMisses = Math.max(0, this.state.simpleScorerMisses - 1);
        this.simpleScorerUpdateDOM();
    }

    /**
     * Simple Scorer: Update DOM without full re-render for performance
     */
    simpleScorerUpdateDOM() {
        const makes = this.state.simpleScorerMakes;
        const misses = this.state.simpleScorerMisses;
        const total = makes + misses;
        const accuracy = total > 0 ? ((makes / total) * 100).toFixed(1) : '0.0';
        const accColor = parseFloat(accuracy) >= 70 ? '#10b981' : parseFloat(accuracy) >= 50 ? '#f59e0b' : '#ef4444';

        const scoreBig = document.querySelector('.ss-score-big');
        if (scoreBig) scoreBig.innerHTML = `${makes}<span class="ss-score-slash">/</span>${total}`;

        const pct = document.querySelector('.ss-score-pct');
        if (pct) { pct.textContent = `${accuracy}%`; pct.style.color = accColor; }

        const makeCount = document.querySelector('#ssMakeBtn .ss-btn-count');
        if (makeCount) makeCount.textContent = makes;

        const missCount = document.querySelector('#ssMissBtn .ss-btn-count');
        if (missCount) missCount.textContent = misses;

        const submitBtn = document.getElementById('ssSubmit');
        if (submitBtn) {
            submitBtn.textContent = `Submit Session (${makes}/${total})`;
            submitBtn.classList.toggle('disabled', total === 0);
        }

        const undoBtn = document.getElementById('ssUndo');
        if (undoBtn) undoBtn.classList.toggle('disabled', this.state.simpleScorerHistory.length === 0);

        // Update dots
        const dotsContainer = document.querySelector('.ss-putt-dots');
        if (dotsContainer) {
            dotsContainer.innerHTML = this.state.simpleScorerHistory.map(h =>
                `<div class="ss-dot" style="background:${h.type === 'make' ? '#10b981' : '#ef4444'}"></div>`
            ).join('');
        } else if (total > 0) {
            // Need to add dots container - do a full render
            this.render();
        }

        // Lock/unlock distance slider based on scoring state
        const sliderContainer = document.getElementById('ssSliderContainer');
        if (sliderContainer) {
            sliderContainer.classList.toggle('dist-slider-locked', total > 0);
        }
    }

    /**
     * Simple Scorer: Flash green/red on make/miss
     */
    simpleScorerFlash(type) {
        const flash = document.getElementById('ssFlash');
        if (!flash) return;
        flash.style.background = type === 'make' ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)';
        setTimeout(() => { flash.style.background = 'transparent'; }, 250);
    }

    /**
     * Simple Scorer: Auto-start timer on first putt
     */
    simpleScorerAutoStartTimer() {
        if (!this.state.simpleScorerTimerRunning && this.state.simpleScorerTimerSeconds === 0) {
            this.simpleScorerStartTimer();
        }
    }

    /**
     * Simple Scorer: Toggle timer
     */
    simpleScorerToggleTimer() {
        if (this.state.simpleScorerTimerRunning) {
            this.simpleScorerPauseTimer();
        } else {
            this.simpleScorerStartTimer();
        }
    }

    /**
     * Simple Scorer: Start/resume timer
     */
    simpleScorerStartTimer() {
        this.state.simpleScorerTimerRunning = true;
        this._simpleScorerTimerStart = Date.now() - (this.state.simpleScorerTimerSeconds * 1000);

        if (this._simpleScorerTimerInterval) clearInterval(this._simpleScorerTimerInterval);
        this._simpleScorerTimerInterval = setInterval(() => {
            this.state.simpleScorerTimerSeconds = Math.floor((Date.now() - this._simpleScorerTimerStart) / 1000);
            const sec = this.state.simpleScorerTimerSeconds;
            const str = `⏱️ ${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`;
            const timerBtn = document.getElementById('ssTimerToggle');
            if (timerBtn) {
                timerBtn.textContent = str;
                timerBtn.classList.add('running');
            }
        }, 1000);
    }

    /**
     * Simple Scorer: Pause timer
     */
    simpleScorerPauseTimer() {
        this.state.simpleScorerTimerRunning = false;
        if (this._simpleScorerTimerInterval) {
            clearInterval(this._simpleScorerTimerInterval);
            this._simpleScorerTimerInterval = null;
        }
        const timerBtn = document.getElementById('ssTimerToggle');
        if (timerBtn) timerBtn.classList.remove('running');
    }

    /**
     * Simple Scorer: Reset to scoring screen fresh
     */
    simpleScorerReset() {
        this.simpleScorerPauseTimer();
        this.state.simpleScorerMakes = 0;
        this.state.simpleScorerMisses = 0;
        this.state.simpleScorerHistory = [];
        this.state.simpleScorerTimerSeconds = 0;
        this.render();
    }

    /**
     * Simple Scorer: Submit session through the full save pipeline
     */
    async simpleScorerSubmit() {
        const makes = this.state.simpleScorerMakes;
        const misses = this.state.simpleScorerMisses;
        const total = makes + misses;
        const distance = this.state.simpleScorerDistance;

        if (total === 0 || !distance) return;

        // Stop timer
        this.simpleScorerPauseTimer();
        const durationMinutes = Math.ceil(this.state.simpleScorerTimerSeconds / 60);

        const now = new Date();

        // Build session data matching what userManager.addSession expects
        const sessionData = {
            distance: distance,
            makes: makes,
            attempts: total,
            date: getLocalDateString(now),
            timestamp: now.toISOString(),
            duration: durationMinutes > 0 ? durationMinutes : null,
            notes: 'Simple Score',
            disc: null
        };

        // Check if offline
        if (!offlineQueueManager.checkOnline()) {
            offlineQueueManager.addToQueue('session', sessionData);
            this.showToast({ type: 'warning', title: '📵 Offline Mode', message: 'Session saved locally. Will sync when online.', duration: 5000 });
            this.closeSimpleScorer();
            return;
        }

        try {
            showSpinner('Saving session...');

            // Save through userManager (handles points, weather, storage)
            await userManager.addSession(sessionData);

            // Reload user for fresh stats
            await userManager.reloadCurrentUser();

            // Award season XP
            await this.awardSeasonXp('practiceSession');

            // Reload sessions
            await userManager.loadSessions();

            // Get latest session for challenge updates
            const latestSession = userManager.sessions[0];

            // Update H2H challenges
            try { await this.updateActiveH2HChallenges(latestSession); } catch (e) { console.error('H2H update error:', e); }

            // Update friend challenges
            try { await this.updateActiveFriendChallenges(latestSession); } catch (e) { console.error('Friend challenge error:', e); }

            // Reload leaderboard and social data
            await this.loadLeaderboard();
            await this.loadRecentPractice();
            await this.loadSocialData();

            // Check daily challenge
            try {
                const dailyResult = await insightsManager.checkDailyChallengeProgress({
                    distance, makes, attempts: total,
                    percentage: (makes / total) * 100
                });
                if (dailyResult?.completed) {
                    this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                    this.showCustomAlert(`🎯 Daily Challenge Complete! +${dailyResult.reward} points!`, 'success');
                    await this.awardSeasonXp('dailyChallenge');
                } else {
                    this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                }
            } catch (e) { console.error('Daily challenge error:', e); }

            // Check achievements
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
            if (newAchievements && newAchievements.length > 0) {
                this.showAchievementSplash(newAchievements[0]);
            }

            // Reload user after achievements
            await userManager.reloadCurrentUser();

            removeSpinner();

            // Store saved session info for summary screen
            this.state.simpleScorerSavedSession = latestSession;
            this.state.simpleScorerScreen = 'summary';
            this.render();

        } catch (error) {
            removeSpinner();
            console.error('Error saving Simple Score session:', error);
            this.showCustomAlert('Failed to save session: ' + error.message, 'error');
        }
    }

    /**
     * Simple Scorer: Start a new session from summary
     */
    simpleScorerNewSession() {
        this.state.simpleScorerScreen = 'scoring';
        this.state.simpleScorerDistance = 20;
        this.state.simpleScorerMakes = 0;
        this.state.simpleScorerMisses = 0;
        this.state.simpleScorerHistory = [];
        this.state.simpleScorerTimerRunning = false;
        this.state.simpleScorerTimerSeconds = 0;
        this.state.simpleScorerSavedSession = null;
        this.render();
    }

    /**
     * Render feedback modal with form
     */
    renderFeedbackModal() {
        return `
            <div class="modal-overlay" id="feedbackModal">
                <div class="modal feedback-modal">
                    <div class="modal-header">
                        <h3>💬 Send Feedback</h3>
                        <button type="button" class="close-modal-btn" id="closeFeedbackModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <p class="modal-description">Help us improve Putting Improver! Your feedback is valuable.</p>

                        <form id="feedbackForm" action="https://formsubmit.co/johnwaug@hotmail.com" method="POST">
                            <!-- FormSubmit config -->
                            <input type="hidden" name="_subject" value="Putting Improver Feedback">
                            <input type="hidden" name="_captcha" value="false">
                            <input type="hidden" name="_template" value="box">

                            <div class="form-group">
                                <label for="feedbackName">Your Name (optional)</label>
                                <input type="text"
                                       id="feedbackName"
                                       name="name"
                                       class="form-input"
                                       placeholder="Your name"
                                       value="${userManager.getCurrentUser()?.displayName || ''}">
                            </div>

                            <div class="form-group">
                                <label for="feedbackEmail">Your Email (optional)</label>
                                <input type="email"
                                       id="feedbackEmail"
                                       name="email"
                                       class="form-input"
                                       placeholder="your@email.com">
                                <p class="form-hint">If you'd like a response</p>
                            </div>

                            <div class="form-group">
                                <label for="feedbackType">Feedback Type</label>
                                <select id="feedbackType" name="type" class="form-input" required>
                                    <option value="">Choose type...</option>
                                    <option value="Bug Report">🐛 Bug Report</option>
                                    <option value="Feature Request">💡 Feature Request</option>
                                    <option value="General Feedback">💬 General Feedback</option>
                                    <option value="Question">❓ Question</option>
                                </select>
                            </div>

                            <div class="form-group">
                                <label for="feedbackMessage">Message *</label>
                                <textarea id="feedbackMessage"
                                          name="message"
                                          rows="6"
                                          class="form-input"
                                          placeholder="Tell us what's on your mind..."
                                          required></textarea>
                            </div>

                            <div class="form-actions">
                                <button type="button" class="btn btn-secondary" id="cancelFeedback">Cancel</button>
                                <button type="submit" class="btn btn-primary">📤 Send Feedback</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render Getting Started Tutorial
     */
    renderTutorial() {
        return renderInteractiveTutorial(this.state.tutorialStep);
    }

    renderHorseScorer(players, game) {
        // Initialize game state if not exists
        if (!this.state.horseState) {
            this.state.horseState = {
                currentPlayerIdx: 0,
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    letters: [false, false, false, false, false], // H-O-R-S-E
                    isOut: false
                })),
                startTime: Date.now()
            };
        }

        const gameState = this.state.horseState;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const activePlayers = gameState.playerProgress.filter(p => !p.isOut);
        const allComplete = activePlayers.length === 1;
        const letterLabels = ['H', 'O', 'R', 'S', 'E'];

        return `
            <div class="wizard-step-content">
                <h4>🐴 HORSE - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${game.name}</h5>
                        <p class="game-info">${game.description}</p>
                        <p class="game-rules">Get a letter when you miss. Spell HORSE and you're out. Last player standing wins!</p>
                    </div>
                </div>

                ${!allComplete ? `
                <div class="current-player-turn">
                    <h5>Current Turn:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="horse-letters-tracker">
                    <h5>Letters Collected:</h5>
                    <div class="horse-letters-grid">
                        ${currentPlayer.letters.map((hasLetter, idx) => `
                            <div class="horse-letter-spot ${hasLetter ? 'has-letter' : ''}">
                                <div class="horse-letter">${letterLabels[idx]}</div>
                            </div>
                        `).join('')}
                    </div>
                    <p class="horse-count">
                        ${currentPlayer.letters.filter(l => l).length} / 5 letters
                    </p>
                </div>

                <div class="chance-buttons">
                    <h5>Did they miss the challenge?</h5>
                    <div class="chance-button-group">
                        <button type="button" class="btn btn-success btn-large" id="btnHorseNo">
                            ✓ NO - They Made It
                        </button>
                        <button type="button" class="btn btn-danger btn-large" id="btnHorseYes">
                            ✗ YES - They Missed
                        </button>
                    </div>
                    ${players.length > 1 ? `
                    <div class="next-player-section">
                        <button type="button" class="btn btn-primary btn-medium" id="btnNextPlayerHorse">
                            Next Player →
                        </button>
                        <p class="next-player-hint">Click after turn is complete</p>
                    </div>
                    ` : ''}
                </div>
                ` : `
                <div class="game-complete">
                    <h3>🎉 Game Complete!</h3>
                    <p>We have a winner! Review the results below.</p>
                </div>
                `}

                <div class="player-progress-summary">
                    <h5>Player Status:</h5>
                    ${gameState.playerProgress.map((player, idx) => `
                        <div class="player-progress-row ${idx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''} ${player.isOut ? 'eliminated' : activePlayers.length === 1 && !player.isOut ? 'winner' : ''}">
                            <div class="player-progress-info">
                                <img src="${players[idx]?.photoURL || 'default-avatar.png'}"
                                     class="player-avatar-tiny"
                                     alt="${player.playerName}">
                                <span>${player.playerName}</span>
                            </div>
                            <div class="horse-mini-letters">
                                ${player.letters.map((hasLetter, letterIdx) => `
                                    <span class="horse-mini-letter ${hasLetter ? 'has' : ''}">${letterLabels[letterIdx]}</span>
                                `).join('')}
                            </div>
                            <div class="player-progress-status">
                                ${player.isOut ?
                                    `<span class="status-out">OUT 🚫</span>` :
                                    activePlayers.length === 1 && !player.isOut ?
                                    `<span class="status-winner">Winner! 🏆</span>` :
                                    `<span class="status-playing">${player.letters.filter(l => l).length}/5</span>`
                                }
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitHorse" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGameHorse">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    renderLadderScorer(players, game) {
        // Initialize game state if not exists
        if (!this.state.ladderState) {
            this.state.ladderState = {
                currentPlayerIdx: 0,
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    currentLevel: 0, // 0-9 (10 levels)
                    scores: Array(10).fill(null), // Scores for each level (0-3)
                    isComplete: false,
                    maxDistance: 10 // Starting distance
                })),
                startTime: Date.now()
            };
        }

        const gameState = this.state.ladderState;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const completedPlayers = gameState.playerProgress.filter(p => p.isComplete);
        const allComplete = completedPlayers.length === players.length;
        const distances = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55]; // 10 levels

        return `
            <div class="wizard-step-content">
                <h4>🪜 Distance Ladder Challenge - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${game.name}</h5>
                        <p class="game-info">${game.description}</p>
                        <p class="game-rules">Start at 10ft. Make 1-3 putts to advance. Miss all 3 and you're done!</p>
                    </div>
                </div>

                ${!allComplete ? `
                <div class="current-player-turn">
                    <h5>Current Turn:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="ladder-current-level">
                    <h5>Current Distance:</h5>
                    <div class="distance-display">
                        <span class="distance-number">${distances[currentPlayer.currentLevel]}</span>
                        <span class="distance-unit">feet</span>
                    </div>
                    <p class="level-info">Level ${currentPlayer.currentLevel + 1} of 10</p>
                </div>

                <div class="ladder-scoring">
                    <h5>How many did they make? (out of 3)</h5>
                    <div class="score-button-grid">
                        <button type="button" class="btn btn-danger btn-score" id="btnLadder0">
                            0 Makes<br><span class="score-result">Game Over</span>
                        </button>
                        <button type="button" class="btn btn-success btn-score" id="btnLadder1">
                            1 Make<br><span class="score-result">Advance!</span>
                        </button>
                        <button type="button" class="btn btn-success btn-score" id="btnLadder2">
                            2 Makes<br><span class="score-result">Advance!</span>
                        </button>
                        <button type="button" class="btn btn-success btn-score" id="btnLadder3">
                            3 Makes<br><span class="score-result">Advance!</span>
                        </button>
                    </div>
                </div>

                <div class="ladder-progress">
                    <h5>Progress:</h5>
                    <div class="ladder-levels-grid">
                        ${distances.map((dist, idx) => `
                            <div class="ladder-level ${idx < currentPlayer.currentLevel ? 'completed' : idx === currentPlayer.currentLevel ? 'current' : 'locked'}">
                                <div class="level-distance">${dist}ft</div>
                                <div class="level-score">
                                    ${currentPlayer.scores[idx] !== null ?
                                        `${currentPlayer.scores[idx]}/3` :
                                        idx < currentPlayer.currentLevel ? '✓' : '○'}
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>

                ${players.length > 1 ? `
                <div class="next-player-section">
                    <button type="button" class="btn btn-primary btn-medium" id="btnNextPlayerLadder">
                        Next Player →
                    </button>
                    <p class="next-player-hint">Click after player is done</p>
                </div>
                ` : ''}
                ` : `
                <div class="game-complete">
                    <h3>🎉 Game Complete!</h3>
                    <p>All players have finished. Review the results below.</p>
                </div>
                `}

                <div class="player-progress-summary">
                    <h5>Player Results:</h5>
                    ${gameState.playerProgress.map((player, idx) => `
                        <div class="player-progress-row ${idx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''} ${player.isComplete ? 'completed' : ''}">
                            <div class="player-progress-info">
                                <img src="${players[idx]?.photoURL || 'default-avatar.png'}"
                                     class="player-avatar-tiny"
                                     alt="${player.playerName}">
                                <span>${player.playerName}</span>
                            </div>
                            <div class="ladder-mini-progress">
                                Max Distance: <strong>${player.maxDistance}ft</strong>
                            </div>
                            <div class="player-progress-status">
                                ${player.isComplete ?
                                    `<span class="status-complete">Done ✓</span>` :
                                    `<span class="status-playing">Level ${player.currentLevel + 1}/10</span>`
                                }
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitLadder" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGameLadder">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    renderParGameScorer(players, game) {
        // Initialize game state if not exists
        if (!this.state.parGameState) {
            this.state.parGameState = {
                currentPlayerIdx: 0,
                currentHole: 0, // 0-8 (9 holes)
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    scores: Array(9).fill(null), // Score for each hole (1-15)
                    totalScore: 0,
                    isComplete: false
                })),
                startTime: Date.now()
            };
        }

        const gameState = this.state.parGameState;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const allPlayersCompleteHole = gameState.playerProgress.every(p => p.scores[gameState.currentHole] !== null);
        const allComplete = gameState.playerProgress.every(p => p.isComplete);
        const scoreNames = {
            1: 'Birdie 🐦',
            2: 'Par ⛳',
            3: 'Bogey 😐',
            4: 'Double Bogey 😬',
            5: 'Triple Bogey 😭'
        };

        return `
            <div class="wizard-step-content">
                <h4>⛳ Par Game - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${game.name}</h5>
                        <p class="game-info">${game.description}</p>
                        <p class="game-rules">9 holes. Par is 2 putts. Lowest score wins!</p>
                    </div>
                </div>

                ${!allComplete ? `
                <div class="par-game-header">
                    <div class="hole-indicator">
                        <h3>Hole ${gameState.currentHole + 1}</h3>
                        <p class="hole-progress">${gameState.currentHole + 1} of 9</p>
                    </div>
                </div>

                <div class="current-player-turn">
                    <h5>Current Player:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="par-scoring">
                    <h5>How many putts to make it?</h5>
                    <div class="par-score-grid">
                        ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(score => `
                            <button type="button" class="btn btn-score ${score <= 2 ? 'btn-success' : score === 3 ? 'btn-warning' : 'btn-danger'}"
                                    id="btnPar${score}">
                                ${score}
                                ${scoreNames[score] ? `<br><span class="score-label">${scoreNames[score]}</span>` : ''}
                            </button>
                        `).join('')}
                    </div>
                </div>

                ${allPlayersCompleteHole && gameState.currentHole < 8 ? `
                <div class="next-hole-section">
                    <button type="button" class="btn btn-primary btn-large" id="btnNextHole">
                        Next Hole (${gameState.currentHole + 2}/9) →
                    </button>
                </div>
                ` : ''}
                ` : `
                <div class="game-complete">
                    <h3>🎉 Game Complete!</h3>
                    <p>Final scores are in. See results below.</p>
                </div>
                `}

                <div class="player-progress-summary">
                    <h5>Scorecard:</h5>
                    <div class="par-scorecard">
                        <div class="scorecard-header">
                            <div class="scorecard-cell">Player</div>
                            ${Array.from({length: 9}, (_, i) => `
                                <div class="scorecard-cell hole-cell ${i === gameState.currentHole ? 'current-hole' : ''}">${i + 1}</div>
                            `).join('')}
                            <div class="scorecard-cell total-cell">Total</div>
                        </div>
                        ${gameState.playerProgress.map((player, idx) => `
                            <div class="scorecard-row ${idx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''}">
                                <div class="scorecard-cell player-cell">
                                    <img src="${players[idx]?.photoURL || 'default-avatar.png'}"
                                         class="player-avatar-tiny"
                                         alt="${player.playerName}">
                                    <span>${player.playerName}</span>
                                </div>
                                ${player.scores.map((score, holeIdx) => `
                                    <div class="scorecard-cell score-cell ${holeIdx === gameState.currentHole ? 'current-hole' : ''} ${
                                        score === null ? '' :
                                        score === 1 ? 'birdie' :
                                        score === 2 ? 'par' :
                                        score === 3 ? 'bogey' :
                                        'over'
                                    }">
                                        ${score !== null ? score : '-'}
                                    </div>
                                `).join('')}
                                <div class="scorecard-cell total-cell">
                                    <strong>${player.totalScore || 0}</strong>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitPar" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGamePar">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    renderPerfect10Scorer(players, game) {
        // Initialize game state if not exists
        if (!this.state.perfect10State) {
            this.state.perfect10State = {
                currentPlayerIdx: 0,
                selectedDistance: null, // Will be selected by user
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    attempts: Array(10).fill(null), // 10 attempts, scores 0-10
                    tens: 0, // Number of perfect 10s
                    isComplete: false,
                    totalAttempts: 0
                })),
                startTime: Date.now()
            };
        }

        const gameState = this.state.perfect10State;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const completedPlayers = gameState.playerProgress.filter(p => p.isComplete);
        const allComplete = completedPlayers.length === players.length;

        // If distance not selected yet, show distance selector
        if (!gameState.selectedDistance) {
            return `
                <div class="wizard-step-content">
                    <h4>🎯 Perfect 10 Challenge - Select Distance</h4>

                    <div class="bulk-log-summary">
                        <div class="summary-section">
                            <h5>Game: ${game.name}</h5>
                            <p class="game-info">${game.description}</p>
                            <p class="game-rules">Choose your distance. Make 10 perfect putts to win!</p>
                        </div>
                    </div>

                    <div style="margin: 1rem 0;">
                        ${this.renderDistanceSlider(20, 'p10Slider')}
                        <input type="hidden" id="p10DistanceValue" value="20">
                    </div>

                    <div class="wizard-actions">
                        <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                        <button type="button" class="btn btn-primary" id="p10ConfirmDistance">Start at <span id="p10DistLabel">20</span>ft →</button>
                    </div>
                </div>
            `;
        }

        return `
            <div class="wizard-step-content">
                <h4>🎯 Perfect 10 Challenge - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${game.name}</h5>
                        <p class="game-info">${game.description}</p>
                        <p class="game-rules">Make 10 perfect putts. Each attempt scored 0-10. Get a 10 to advance!</p>
                    </div>
                </div>

                ${!allComplete ? `
                <div class="perfect10-header">
                    <div class="distance-badge">
                        <span class="distance-number">${gameState.selectedDistance}</span>
                        <span class="distance-label">feet</span>
                    </div>
                </div>

                <div class="current-player-turn">
                    <h5>Current Player:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="perfect10-progress">
                    <h5>Perfect 10s: ${currentPlayer.tens} / 10</h5>
                    <div class="tens-grid">
                        ${Array.from({length: 10}, (_, i) => `
                            <div class="ten-spot ${i < currentPlayer.tens ? 'achieved' : ''}">
                                ${i < currentPlayer.tens ? '🎯' : '○'}
                            </div>
                        `).join('')}
                    </div>
                </div>

                <div class="perfect10-scoring">
                    <h5>Score this attempt:</h5>
                    <div class="score-buttons-perfect10">
                        ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(score => `
                            <button type="button" class="btn btn-score ${score === 10 ? 'btn-success btn-perfect' : score >= 7 ? 'btn-primary' : 'btn-secondary'}"
                                    id="btnPerfect10_${score}">
                                ${score}
                                ${score === 10 ? '<br><span class="perfect-label">PERFECT!</span>' : ''}
                            </button>
                        `).join('')}
                    </div>
                </div>

                ${currentPlayer.tens > 0 && currentPlayer.tens < 10 ? `
                <div class="move-back-message">
                    <div class="message-box success">
                        <strong>🎉 Nice! Move back 5 feet!</strong>
                        <p>Current distance: ${gameState.selectedDistance}ft → Next: ${gameState.selectedDistance + 5}ft</p>
                    </div>
                </div>
                ` : ''}

                ${players.length > 1 ? `
                <div class="next-player-section">
                    <button type="button" class="btn btn-primary btn-medium" id="btnNextPlayerPerfect10">
                        Next Player →
                    </button>
                    <p class="next-player-hint">Click after player is done</p>
                </div>
                ` : ''}
                ` : `
                <div class="game-complete">
                    <h3>🎉 Game Complete!</h3>
                    <p>Perfect 10 champions crowned! See results below.</p>
                </div>
                `}

                <div class="player-progress-summary">
                    <h5>Player Progress:</h5>
                    ${gameState.playerProgress.map((player, idx) => `
                        <div class="player-progress-row ${idx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''} ${player.isComplete ? 'completed' : ''}">
                            <div class="player-progress-info">
                                <img src="${players[idx]?.photoURL || 'default-avatar.png'}"
                                     class="player-avatar-tiny"
                                     alt="${player.playerName}">
                                <span>${player.playerName}</span>
                            </div>
                            <div class="perfect10-mini-progress">
                                🎯 ${player.tens}/10 perfect shots
                            </div>
                            <div class="player-progress-status">
                                ${player.isComplete ?
                                    `<span class="status-complete">Complete! ✓</span>` :
                                    `<span class="status-playing">${player.totalAttempts} attempts</span>`
                                }
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitPerfect10" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGamePerfect10">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    renderPointsPokerScorer(players, game) {
        // Initialize game state if not exists
        if (!this.state.pointsPokerState) {
            this.state.pointsPokerState = {
                currentPlayerIdx: 0,
                timeLimit: 30, // 30 minutes default
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    score: 0,
                    lastThree: [], // Track last 3 shots for streak bonus
                    shots: [], // All shots: {distance: 'inside'|'20'|'30'|'40', points: X, bonus: bool}
                    streaks: 0, // Number of 3-in-a-row streaks achieved
                    isComplete: false
                })),
                startTime: Date.now(),
                timerStarted: false
            };
        }

        const gameState = this.state.pointsPokerState;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const allComplete = gameState.playerProgress.every(p => p.isComplete);

        // Calculate time remaining if timer started
        let timeRemaining = null;
        if (gameState.timerStarted) {
            const elapsed = Math.floor((Date.now() - gameState.startTime) / 1000);
            const totalSeconds = gameState.timeLimit * 60;
            timeRemaining = Math.max(0, totalSeconds - elapsed);

            // Auto-complete if time runs out
            if (timeRemaining === 0 && !currentPlayer.isComplete) {
                currentPlayer.isComplete = true;
            }
        }

        const formatTime = (seconds) => {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        return `
            <div class="wizard-step-content">
                <h4>🃏 Points Poker - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${game.name}</h5>
                        <p class="game-info">${game.description}</p>
                        <p class="game-rules">30 minutes. Score points by making putts. 3 in a row = 2x bonus!</p>
                    </div>
                </div>

                ${!allComplete ? `
                ${gameState.timerStarted ? `
                <div class="poker-timer ${timeRemaining <= 60 ? 'timer-warning' : ''}">
                    <h3>${formatTime(timeRemaining)}</h3>
                    <p>Time Remaining</p>
                </div>
                ` : `
                <div class="poker-timer-setup">
                    <button type="button" class="btn btn-success btn-large" id="btnStartPokerTimer">
                        ⏱️ Start ${gameState.timeLimit} Minute Timer
                    </button>
                </div>
                `}

                <div class="current-player-turn">
                    <h5>Current Player:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="poker-score-display">
                    <div class="poker-score-big">${currentPlayer.score}</div>
                    <div class="poker-score-label">Points ${currentPlayer.score >= 100 ? '🎯' : ''}</div>
                    ${currentPlayer.streaks > 0 ? `
                    <div class="poker-streaks">🔥 ${currentPlayer.streaks} Streak${currentPlayer.streaks > 1 ? 's' : ''}</div>
                    ` : ''}
                </div>

                <div class="poker-last-three">
                    <h5>Last 3 Shots:</h5>
                    <div class="last-three-grid">
                        ${Array.from({length: 3}, (_, i) => {
                            const shot = currentPlayer.lastThree[i];
                            return `
                            <div class="last-shot ${shot ? 'has-shot' : ''}">
                                ${shot ? shot.distance : '○'}
                            </div>
                        `;
                        }).join('')}
                    </div>
                    ${currentPlayer.lastThree.length === 3 &&
                      currentPlayer.lastThree[0].distance === currentPlayer.lastThree[1].distance &&
                      currentPlayer.lastThree[1].distance === currentPlayer.lastThree[2].distance ? `
                    <div class="streak-ready">
                        <strong>🔥 STREAK READY!</strong>
                        <p>Next ${currentPlayer.lastThree[0].distance} shot = 2x points!</p>
                    </div>
                    ` : ''}
                </div>

                <div class="poker-scoring">
                    <h5>Log a made putt:</h5>
                    <div class="poker-distance-buttons">
                        <button type="button" class="btn btn-poker inside" id="btnPokerInside">
                            <span class="distance-name">Inside Circle</span>
                            <span class="points-value">1 pt</span>
                        </button>
                        <button type="button" class="btn btn-poker twenty" id="btnPoker20">
                            <span class="distance-name">20 feet</span>
                            <span class="points-value">2 pts</span>
                        </button>
                        <button type="button" class="btn btn-poker thirty" id="btnPoker30">
                            <span class="distance-name">30 feet</span>
                            <span class="points-value">3 pts</span>
                        </button>
                        <button type="button" class="btn btn-poker forty" id="btnPoker40">
                            <span class="distance-name">40+ feet</span>
                            <span class="points-value">5 pts</span>
                        </button>
                    </div>
                </div>

                <div class="poker-controls">
                    <button type="button" class="btn btn-secondary" id="btnPokerFinish">
                        ✓ Finish (${currentPlayer.score} pts)
                    </button>
                    ${players.length > 1 ? `
                    <button type="button" class="btn btn-primary" id="btnNextPlayerPoker">
                        Next Player →
                    </button>
                    ` : ''}
                </div>
                ` : `
                <div class="game-complete">
                    <h3>🎉 Time's Up!</h3>
                    <p>Final scores are in. See results below.</p>
                </div>
                `}

                <div class="player-progress-summary">
                    <h5>Scoreboard:</h5>
                    ${gameState.playerProgress.map((player, idx) => `
                        <div class="player-progress-row ${idx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''} ${player.isComplete ? 'completed' : ''}">
                            <div class="player-progress-info">
                                <img src="${players[idx]?.photoURL || 'default-avatar.png'}"
                                     class="player-avatar-tiny"
                                     alt="${player.playerName}">
                                <span>${player.playerName}</span>
                            </div>
                            <div class="poker-mini-stats">
                                ${player.score} pts • ${player.shots.length} shots • ${player.streaks} streaks
                            </div>
                            <div class="player-progress-status">
                                ${player.isComplete ?
                                    `<span class="status-complete">${player.score >= 100 ? '🎯 100+' : 'Done'}</span>` :
                                    `<span class="status-playing">Playing</span>`
                                }
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitPoker" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGamePoker">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    renderPutt100Scorer(players, game) {
        // Determine game config based on game ID
        const gameConfigs = {
            'putt_100_by_10': { attempts: 10, maxScore: 10, name: 'Putt 100 by 10' },
            'putt_100_by_5': { attempts: 20, maxScore: 5, name: 'Putt 100 by 5' },
            'putt_100_by_2': { attempts: 50, maxScore: 2, name: 'Putt 100 by 2' }
        };

        const config = gameConfigs[game.id];
        if (!config) return '';

        // Initialize game state if not exists
        if (!this.state.putt100State) {
            this.state.putt100State = {
                gameId: game.id,
                currentPlayerIdx: 0,
                currentAttempt: 0, // 0 to (attempts-1)
                distance: 20, // Default distance in feet
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    scores: Array(config.attempts).fill(null), // Score for each attempt (0 to maxScore)
                    totalMade: 0,
                    totalAttempts: 0,
                    percentage: 0,
                    isComplete: false
                })),
                startTime: Date.now()
            };
        }

        const gameState = this.state.putt100State;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const allComplete = gameState.playerProgress.every(p => p.isComplete);

        return `
            <div class="wizard-step-content">
                <h4>💯 ${config.name} - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${config.name}</h5>
                        <p class="game-info">Make ${config.attempts} attempts, max ${config.maxScore} putts per attempt. Highest percentage wins!</p>
                    </div>
                </div>

                <div class="form-group">
                    <label>Putting Distance (feet)</label>
                    ${allComplete || gameState.currentAttempt > 0 ? `
                        <div class="dist-slider-info" style="justify-content:flex-start;margin:0.5rem 0;">
                            <span class="dist-slider-value" style="color:${this.getSimpleScorerZone(gameState.distance).color}">${gameState.distance}ft</span>
                            <div class="dist-slider-zone" style="background:${this.getSimpleScorerZone(gameState.distance).color}15;border:1px solid ${this.getSimpleScorerZone(gameState.distance).color}30;">
                                <div class="dist-slider-zone-dot" style="background:${this.getSimpleScorerZone(gameState.distance).color}"></div>
                                <span style="color:${this.getSimpleScorerZone(gameState.distance).color}">${this.getSimpleScorerZone(gameState.distance).label}</span>
                            </div>
                        </div>
                    ` : `
                        ${this.renderDistanceSlider(gameState.distance || 20, 'putt100Slider')}
                    `}
                    <input type="hidden" id="putt100Distance" value="${gameState.distance}">
                    <p class="form-hint">Choose your distance before starting</p>
                </div>

                ${!allComplete ? `
                <div class="putt100-header">
                    <div class="attempt-counter">
                        <h3>Attempt ${gameState.currentAttempt + 1} of ${config.attempts}</h3>
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${(gameState.currentAttempt / config.attempts) * 100}%"></div>
                        </div>
                    </div>
                </div>

                <div class="current-player-turn">
                    <h5>Current Player:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="putt100-stats">
                    <div class="stat-box">
                        <div class="stat-value">${currentPlayer.totalMade}</div>
                        <div class="stat-label">Made</div>
                    </div>
                    <div class="stat-box">
                        <div class="stat-value">${currentPlayer.totalAttempts}</div>
                        <div class="stat-label">Attempted</div>
                    </div>
                    <div class="stat-box primary">
                        <div class="stat-value">${currentPlayer.percentage?.toFixed(1) || '0.0'}%</div>
                        <div class="stat-label">Percentage</div>
                    </div>
                </div>

                <div class="putt100-scoring">
                    <h5>How many did they make? (out of ${config.maxScore})</h5>
                    <div class="putt100-score-grid">
                        ${Array.from({length: config.maxScore + 1}, (_, score) => `
                            <button type="button" class="btn btn-score ${score === config.maxScore ? 'btn-success' : score === 0 ? 'btn-danger' : 'btn-primary'}"
                                    id="btnPutt100_${score}">
                                ${score}/${config.maxScore}
                                ${score === config.maxScore ? '<br><span class="perfect-score">Perfect!</span>' : ''}
                            </button>
                        `).join('')}
                    </div>
                </div>
                ` : `
                <div class="game-complete">
                    <h3>🎉 Game Complete!</h3>
                    <p>Distance: ${gameState.distance}ft | All ${config.attempts} attempts finished. Review the rounds below — tap any round to correct it — then save.</p>
                </div>
                `}

                ${gameState.editing ? this.renderPutt100EditPanel(config) : ''}

                ${this.renderPutt100Grids(config)}

                <div class="player-progress-summary">
                    <h5>Scoreboard:</h5>
                    ${gameState.playerProgress.map((player, idx) => `
                        <div class="player-progress-row ${idx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''} ${player.isComplete ? 'completed' : ''}">
                            <div class="player-progress-info">
                                <img src="${players[idx]?.photoURL || 'default-avatar.png'}"
                                     class="player-avatar-tiny"
                                     alt="${player.playerName}">
                                <span>${player.playerName}</span>
                            </div>
                            <div class="putt100-mini-stats">
                                ${player.totalMade}/${player.totalAttempts} (${player.percentage?.toFixed(1) || '0.0'}%)
                            </div>
                            <div class="player-progress-status">
                                ${player.isComplete ?
                                    `<span class="status-complete">Done ✓</span>` :
                                    `<span class="status-playing">${player.scores.filter(s => s !== null).length}/${config.attempts}</span>`
                                }
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitPutt100" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGamePutt100">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    /**
     * Render the per-round score grid for EVERY player.
     *
     * Previously this grid only rendered for the current player, and only while the
     * game was still in progress — so once the final round was logged it disappeared
     * entirely, leaving no way to review rounds 1..N before saving. It is now always
     * shown, for all players, and every logged round is a button you can tap to fix.
     */
    renderPutt100Grids(config) {
        const gameState = this.state.putt100State;
        if (!gameState) return '';
        const allComplete = gameState.playerProgress.every(p => p.isComplete);
        const multi = gameState.playerProgress.length > 1;

        // Keep cells a readable size: cap columns so 20- and 50-round games wrap
        // instead of squeezing every round onto one line.
        const cols = Math.min(config.attempts, 10);

        return `
            <div class="putt100-grid-container">
                <h5>Round Scores${allComplete ? ' — tap a round to edit' : ''}:</h5>
                ${gameState.playerProgress.map((player, pIdx) => `
                    <div class="putt100-player-grid ${pIdx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''}">
                        ${multi ? `<div class="putt100-grid-name">${player.playerName} — ${player.totalMade}/${player.totalAttempts} (${player.percentage?.toFixed(1) || '0.0'}%)</div>` : ''}
                        <div class="putt100-grid" style="grid-template-columns: repeat(${cols}, 1fr);">
                            ${player.scores.map((score, idx) => {
                                const isLogged = score !== null;
                                const isCurrent = !allComplete && pIdx === gameState.currentPlayerIdx && idx === gameState.currentAttempt;
                                const isEditing = gameState.editing
                                    && gameState.editing.playerIdx === pIdx
                                    && gameState.editing.attemptIdx === idx;
                                const cls = [
                                    'putt100-cell',
                                    isLogged ? 'filled' : '',
                                    isCurrent ? 'current' : '',
                                    isEditing ? 'editing' : '',
                                    isLogged ? 'editable' : ''
                                ].filter(Boolean).join(' ');
                                // Logged rounds are buttons so they can be corrected;
                                // rounds not yet played stay inert.
                                return isLogged
                                    ? `<button type="button" class="${cls}" data-putt100-edit="${pIdx}:${idx}" title="Round ${idx + 1} — tap to edit">
                                           <span class="putt100-cell-round">R${idx + 1}</span>
                                           <span class="putt100-cell-score">${score}/${config.maxScore}</span>
                                       </button>`
                                    : `<div class="${cls}">
                                           <span class="putt100-cell-round">R${idx + 1}</span>
                                           <span class="putt100-cell-score">–</span>
                                       </div>`;
                            }).join('')}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    /**
     * Panel for correcting one already-logged round.
     */
    renderPutt100EditPanel(config) {
        const gameState = this.state.putt100State;
        const { playerIdx, attemptIdx } = gameState.editing;
        const player = gameState.playerProgress[playerIdx];
        if (!player) return '';
        const current = player.scores[attemptIdx];

        return `
            <div class="putt100-edit-panel">
                <h5>✏️ Edit Round ${attemptIdx + 1}${gameState.playerProgress.length > 1 ? ` — ${player.playerName}` : ''}</h5>
                <p class="form-hint">Currently ${current}/${config.maxScore}. Choose the correct score:</p>
                <div class="putt100-score-grid">
                    ${Array.from({length: config.maxScore + 1}, (_, score) => `
                        <button type="button"
                                class="btn btn-score ${score === current ? 'btn-current-score' : score === config.maxScore ? 'btn-success' : score === 0 ? 'btn-danger' : 'btn-primary'}"
                                data-putt100-setscore="${score}">
                            ${score}/${config.maxScore}
                        </button>
                    `).join('')}
                </div>
                <button type="button" class="btn btn-secondary" id="putt100CancelEdit">Cancel</button>
            </div>
        `;
    }

    renderJoesMondayScorer(players, game) {
        // Initialize game state if not exists
        if (!this.state.joesMondayState) {
            this.state.joesMondayState = {
                currentPlayerIdx: 0,
                currentStation: 0, // 0-5 (6 stations)
                currentPutt: 0, // 0-1 (2 putts per station)
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    stations: Array(6).fill().map(() => [null, null]), // 6 stations, 2 putts each (made/missed)
                    totalScore: 0,
                    isComplete: false
                })),
                startTime: Date.now()
            };
        }

        const gameState = this.state.joesMondayState;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const allComplete = gameState.playerProgress.every(p => p.isComplete);
        const stationPoints = [1, 2, 3, 4, 5, 6]; // Points per putt at each station
        const maxScores = stationPoints.map(p => p * 2); // Max score per station
        const totalPossible = 42; // Sum of all max scores

        return `
            <div class="wizard-step-content">
                <h4>🏀 Joe's Monday Night Putting - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${game.name}</h5>
                        <p class="game-info">${game.description}</p>
                        <p class="game-rules">6 stations × 2 putts. Points increase per station. Max: 42 points!</p>
                    </div>
                </div>

                ${!allComplete ? `
                <div class="joes-station-display">
                    <div class="station-badge">
                        <span class="station-number">Station ${gameState.currentStation + 1}</span>
                        <span class="station-value">${stationPoints[gameState.currentStation]} pts per putt</span>
                        <span class="station-max">Max: ${maxScores[gameState.currentStation]} pts</span>
                    </div>
                    <div class="putt-indicator">
                        Putt ${gameState.currentPutt + 1} of 2
                    </div>
                </div>

                <div class="current-player-turn">
                    <h5>Current Player:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="joes-score-display">
                    <div class="joes-score-big">${currentPlayer.totalScore}</div>
                    <div class="joes-score-label">/ ${totalPossible} points</div>
                </div>

                <div class="joes-result-buttons">
                    <h5>Did they make it?</h5>
                    <div class="result-button-group">
                        <button type="button" class="btn btn-success btn-huge" id="btnJoesMade">
                            ✓ MADE<br><span class="points-add">+${stationPoints[gameState.currentStation]} pts</span>
                        </button>
                        <button type="button" class="btn btn-danger btn-huge" id="btnJoesMissed">
                            ✗ MISSED<br><span class="points-add">+0 pts</span>
                        </button>
                    </div>
                </div>

                <div class="joes-stations-grid">
                    <h5>Scorecard:</h5>
                    ${gameState.playerProgress.map((player, playerIdx) => `
                        <div class="joes-player-card ${playerIdx === gameState.currentPlayerIdx ? 'active' : ''}">
                            <div class="joes-player-header">
                                <img src="${players[playerIdx]?.photoURL || 'default-avatar.png'}"
                                     class="player-avatar-tiny"
                                     alt="${player.playerName}">
                                <span>${player.playerName}</span>
                                <strong>${player.totalScore} pts</strong>
                            </div>
                            <div class="joes-station-scores">
                                ${player.stations.map((putts, stIdx) => `
                                    <div class="joes-station ${stIdx === gameState.currentStation && playerIdx === gameState.currentPlayerIdx ? 'current' : ''}">
                                        <div class="station-label">S${stIdx + 1}</div>
                                        <div class="station-putts">
                                            ${putts.map((made, puttIdx) => `
                                                <span class="putt-dot ${made === null ? 'empty' : made ? 'made' : 'missed'}">
                                                    ${made === null ? '○' : made ? '✓' : '✗'}
                                                </span>
                                            `).join('')}
                                        </div>
                                        <div class="station-score-small">
                                            ${putts.filter(p => p === true).length * stationPoints[stIdx]}/${maxScores[stIdx]}
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
                ` : `
                <div class="game-complete">
                    <h3>🎉 Game Complete!</h3>
                    <p>All 6 stations finished. See final scores below.</p>
                </div>
                `}

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitJoes" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGameJoes">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    renderAroundTheWorldScorer(players, game) {
        // Initialize game state if not exists
        if (!this.state.aroundTheWorldState) {
            this.state.aroundTheWorldState = {
                currentPlayerIdx: 0,
                playerProgress: players.map(p => ({
                    playerId: p.id,
                    playerName: p.displayName,
                    checkpoints: [false, false, false, false, false, false, false, false],
                    isComplete: false,
                    totalAttempts: 0
                })),
                startTime: Date.now()
            };
        }

        const gameState = this.state.aroundTheWorldState;
        const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
        const completedCount = gameState.playerProgress.filter(p => p.isComplete).length;
        const allComplete = completedCount === players.length;

        return `
            <div class="wizard-step-content">
                <h4>🌍 Around the World - Live Play</h4>

                <div class="bulk-log-summary">
                    <div class="summary-section">
                        <h5>Game: ${game.name}</h5>
                        <p class="game-info">${game.description}</p>
                        <p class="game-rules">8 positions around the basket. Make it = advance. Miss it = lose all checkpoints!</p>
                    </div>
                </div>

                ${!allComplete ? `
                <div class="current-player-turn">
                    <h5>Current Turn:</h5>
                    <div class="player-turn-card">
                        <img src="${players[gameState.currentPlayerIdx]?.photoURL || 'default-avatar.png'}"
                             class="player-avatar-large"
                             alt="${currentPlayer.playerName}">
                        <span class="player-turn-name">${currentPlayer.playerName}</span>
                    </div>
                </div>

                <div class="checkpoint-tracker">
                    <h5>Checkpoints:</h5>
                    <div class="checkpoint-grid">
                        ${currentPlayer.checkpoints.map((checked, idx) => `
                            <div class="checkpoint-spot ${checked ? 'checked' : ''}">
                                <div class="checkpoint-number">${idx + 1}</div>
                                ${checked ? '<div class="checkpoint-check">✓</div>' : ''}
                            </div>
                        `).join('')}
                    </div>
                    <p class="checkpoint-count">
                        ${currentPlayer.checkpoints.filter(c => c).length} / 8 completed
                    </p>
                </div>

                <div class="chance-buttons">
                    <h5>What happened?</h5>
                    <div class="chance-button-group">
                        <button type="button" class="btn btn-success btn-large" id="btnMake">
                            ✓ MADE IT
                        </button>
                        <button type="button" class="btn btn-danger btn-large" id="btnMiss">
                            ✗ MISSED
                        </button>
                    </div>
                    ${players.length > 1 ? `
                    <div class="next-player-section">
                        <button type="button" class="btn btn-primary btn-medium" id="btnNextPlayer">
                            Next Player →
                        </button>
                        <p class="next-player-hint">Click after turn is complete</p>
                    </div>
                    ` : ''}
                </div>
                ` : `
                <div class="game-complete">
                    <h3>🎉 Game Complete!</h3>
                    <p>All players have finished. Review the results below.</p>
                </div>
                `}

                <div class="player-progress-summary">
                    <h5>Player Progress:</h5>
                    ${gameState.playerProgress.map((player, idx) => `
                        <div class="player-progress-row ${idx === gameState.currentPlayerIdx && !allComplete ? 'active-player' : ''} ${player.isComplete ? 'completed' : ''}">
                            <div class="player-progress-info">
                                <img src="${players[idx]?.photoURL || 'default-avatar.png'}"
                                     class="player-avatar-tiny"
                                     alt="${player.playerName}">
                                <span>${player.playerName}</span>
                            </div>
                            <div class="player-progress-checkpoints">
                                ${player.checkpoints.map((checked, cpIdx) => `
                                    <span class="mini-checkpoint ${checked ? 'checked' : ''}">${checked ? '✓' : '○'}</span>
                                `).join('')}
                            </div>
                            <div class="player-progress-status">
                                ${player.isComplete ?
                                    `<span class="status-complete">Winner! 🏆</span>` :
                                    `<span class="status-playing">${player.checkpoints.filter(c => c).length}/8</span>`
                                }
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="wizard-actions">
                    <button type="button" class="btn btn-secondary" id="bulkLogBack">← Back</button>
                    ${allComplete ? `
                        <button type="button" class="btn btn-primary" id="bulkLogSubmitAroundWorld" ${this.state.isSavingGame ? 'disabled' : ''}>
                            ${this.state.isSavingGame ? '⏳ Saving...' : '✓ Save Game Results'}
                        </button>
                    ` : `
                        <button type="button" class="btn btn-secondary" id="bulkLogResetGame">
                            🔄 Reset Game
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    /**
     * Render streak warning banner
     */
    renderStreakWarning() {
        // Pass sessions, games, and routines to get accurate streak warning
        const warning = insightsManager.getStreakWarning(
            userManager.sessions || [],
            this.state.recentGames || [],
            this.state.recentRoutines || []
        );
        if (!warning) return '';

        return `
            <div class="card streak-warning-card">
                <div class="streak-warning-banner ${warning.urgent ? 'urgent' : ''}">
                    <div class="streak-warning-content">
                        <span class="streak-warning-icon">${warning.urgent ? '🔥' : '📅'}</span>
                        <span class="streak-warning-message">${warning.message}</span>
                    </div>
                    <button class="btn btn-small btn-primary" id="practiceNowBtn">
                        Practice Now →
                    </button>
                </div>
            </div>
        `;
    }

    /**
     * Render daily challenge card
     */
    renderDailyChallenge() {
        const challenge = this.state.dailyChallenge;
        if (!challenge) return '';

        const progressPercent = challenge.target ?
            Math.min(100, (challenge.progress / challenge.target) * 100) : 0;

        return `
            <div class="daily-challenge-card ${challenge.completed ? 'completed' : ''}">
                <div class="challenge-header">
                    <h2>${challenge.icon || '🎯'} Daily Challenge</h2>
                    <div class="challenge-timer" data-countdown-target="midnight">⏱️ ${this.formatCountdown(this.getMidnightTonight())}</div>
                </div>

                <div class="challenge-content">
                    <div class="challenge-description">${challenge.desc}</div>

                    ${challenge.completed ? `
                        <div class="challenge-completed">
                            <span class="completion-badge">✅ Completed!</span>
                            <span class="challenge-reward">+${challenge.reward} points earned</span>
                        </div>
                    ` : `
                        <div class="challenge-progress">
                            <div class="challenge-progress-bar">
                                <div class="progress-bar-container">
                                    <div class="progress-bar-fill" style="width: ${progressPercent}%"></div>
                                </div>
                                <div class="progress-text">${challenge.progress || 0} / ${challenge.target}</div>
                            </div>
                            <div class="challenge-reward-preview">
                                <strong>Reward:</strong> ${challenge.reward} bonus points
                            </div>
                        </div>
                    `}
                </div>

                <style>
                    .daily-challenge-card {
                        background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
                        color: white;
                        margin-bottom: 1.5rem;
                        border: none;
                        border-radius: 12px;
                        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
                        padding: 1.5rem;
                    }

                    .daily-challenge-card.completed {
                        background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
                    }
                </style>
            </div>
        `;
    }

    /**
     * Render smart insight card (Work On) - Enhanced with Coaching Engine
     */
    renderSmartInsight() {
        // Use the new coaching UI component
        return coachingUI.renderWorkOnCard();
    }

    /**
     * Render legacy smart insight (fallback)
     */
    renderSmartInsightLegacy() {
        const analysis = insightsManager.analyzeWeaknesses();

        if (!analysis.hasEnoughData) {
            return `
                <div class="card work-on-card">
                    <h3>💡 Work On</h3>
                    <p class="insight-message">${analysis.message}</p>
                    <div class="insight-cta">
                        <span>Log more sessions to unlock personalized tips!</span>
                    </div>
                </div>
            `;
        }

        // Get top recommendation
        const topRec = analysis.recommendations[0];

        return `
            <div class="card work-on-card">
                <h3>${topRec?.icon || '💡'} Work On</h3>
                <p class="insight-message">${topRec?.desc || 'Keep up the great work!'}</p>
                ${analysis.weakestRange ? `
                    <div class="weakness-indicator">
                        <span class="weakness-label">Weakest Area:</span>
                        <span class="weakness-value">${analysis.weakestRange.label}</span>
                        <span class="weakness-accuracy">${analysis.weakestRange.accuracy}%</span>
                    </div>
                ` : ''}
            </div>
        `;
    }

    /**
     * Render full insights modal
     */
    renderInsightsModal() {
        const analysis = insightsManager.analyzeWeaknesses();

        if (!analysis.hasEnoughData) {
            return `
                <div class="modal-overlay" id="insightsModalOverlay">
                    <div class="modal insights-modal">
                        <div class="modal-header">
                            <h2>📊 Practice Insights</h2>
                            <button class="modal-close" id="closeInsightsModal">&times;</button>
                        </div>
                        <div class="modal-body">
                            <div class="insights-empty">
                                <span class="insights-empty-icon">📈</span>
                                <p>${analysis.message}</p>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        return `
            <div class="modal-overlay" id="insightsModalOverlay">
                <div class="modal insights-modal">
                    <div class="modal-header">
                        <h2>📊 Practice Insights</h2>
                        <button class="modal-close" id="closeInsightsModal">&times;</button>
                    </div>
                    <div class="modal-body">
                        <!-- Distance Breakdown -->
                        <div class="insights-section">
                            <h3>📏 Accuracy by Distance</h3>
                            <div class="distance-breakdown">
                                ${Object.entries(analysis.rangeStats).map(([key, stats]) => `
                                    <div class="distance-stat ${key === analysis.weakestRange?.key ? 'weakest' : ''} ${key === analysis.strongestRange?.key ? 'strongest' : ''}">
                                        <div class="distance-label">${stats.label}</div>
                                        <div class="distance-bar-container">
                                            <div class="distance-bar" style="width: ${stats.accuracy || 0}%"></div>
                                        </div>
                                        <div class="distance-accuracy">
                                            ${stats.accuracy ? `${stats.accuracy}%` : 'Need data'}
                                        </div>
                                        <div class="distance-sessions">${stats.sessionCount} sessions</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- Time Analysis -->
                        ${analysis.timeAnalysis.bestTime ? `
                            <div class="insights-section">
                                <h3>⏰ Best Practice Time</h3>
                                <div class="time-insight">
                                    <span class="time-icon">🌟</span>
                                    <div class="time-details">
                                        <strong>${analysis.timeAnalysis.bestTime.label}</strong>
                                        <span>You average ${analysis.timeAnalysis.bestTime.accuracy}% accuracy</span>
                                    </div>
                                </div>
                            </div>
                        ` : ''}

                        <!-- Recommendations -->
                        <div class="insights-section">
                            <h3>💡 Recommendations</h3>
                            <div class="recommendations-list">
                                ${analysis.recommendations.map(rec => `
                                    <div class="recommendation-item priority-${rec.priority}">
                                        <span class="rec-icon">${rec.icon}</span>
                                        <div class="rec-content">
                                            <strong>${rec.title}</strong>
                                            <p>${rec.desc}</p>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- Suggested Routine -->
                        <div class="insights-section suggested-routine-section">
                            <h3>🎯 Suggested Routine</h3>
                            <div class="suggested-routine-card">
                                <p>${insightsManager.getSuggestedRoutine().reason}</p>
                                <button class="btn btn-primary" id="startSuggestedRoutine"
                                        data-routine-id="${insightsManager.getSuggestedRoutine().routineId}">
                                    Start Routine →
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Show the enhanced coaching modal
     */
    async showCoachingModal() {
        // Initialize coaching UI if not already done
        if (!coachingUI.profile) {
            await coachingUI.init();
        }

        // Render modal
        const modalHtml = coachingUI.renderCoachingModal();
        
        // Add to DOM
        const existingModal = document.getElementById('coachingModalOverlay');
        if (existingModal) existingModal.remove();

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        // Add event listeners
        this.attachCoachingModalListeners();
    }

    /**
     * Attach event listeners for coaching modal
     */
    attachCoachingModalListeners() {
        // Close button
        const closeBtn = document.getElementById('closeCoachingModal');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.closeCoachingModal());
        }

        // Overlay click to close
        const overlay = document.getElementById('coachingModalOverlay');
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) this.closeCoachingModal();
            });
        }

        // Tab buttons
        const tabs = document.querySelectorAll('.coaching-tab');
        tabs.forEach(tab => {
            tab.addEventListener('click', (e) => {
                const tabName = e.target.dataset.tab;
                if (tabName) {
                    coachingUI.setActiveTab(tabName);
                    this.updateCoachingModalContent();
                    
                    // Update active tab styling
                    tabs.forEach(t => t.classList.remove('active'));
                    e.target.classList.add('active');
                }
            });
        });

        // Drill start button
        const drillBtn = document.querySelector('.drill-start-btn');
        if (drillBtn) {
            drillBtn.addEventListener('click', () => {
                this.closeCoachingModal();
                this.state.currentView = 'practice';
                this.openSimpleScorer();
                this.showCustomAlert('Ready to start your drill! Log your practice below.', 'success');
            });
        }

        // Recommendation action buttons
        const actionBtns = document.querySelectorAll('.rec-action-btn');
        actionBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const distance = btn.dataset.distance ? parseInt(btn.dataset.distance) : null;
                this.closeCoachingModal();
                this.state.currentView = 'practice';
                this.openSimpleScorer(distance);
                if (distance) {
                    this.showCustomAlert(`Set up for ${distance}ft practice!`, 'success');
                } else {
                    this.showCustomAlert('Ready to practice!', 'success');
                }
            });
        });
    }

    /**
     * Update coaching modal content (for tab switching)
     */
    updateCoachingModalContent() {
        const contentContainer = document.querySelector('.coaching-tab-content');
        if (contentContainer) {
            contentContainer.innerHTML = coachingUI.renderTabContent();
            
            // Re-attach action button listeners
            const actionBtns = document.querySelectorAll('.rec-action-btn');
            actionBtns.forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const distance = btn.dataset.distance ? parseInt(btn.dataset.distance) : null;
                    this.closeCoachingModal();
                    this.state.currentView = 'practice';
                    this.openSimpleScorer(distance);
                    if (distance) {
                        this.showCustomAlert(`Set up for ${distance}ft practice!`, 'success');
                    } else {
                        this.showCustomAlert('Ready to practice!', 'success');
                    }
                });
            });

            // Re-attach drill button listener
            const drillBtn = document.querySelector('.drill-start-btn');
            if (drillBtn) {
                drillBtn.addEventListener('click', () => {
                    this.closeCoachingModal();
                    this.state.currentView = 'practice';
                    this.openSimpleScorer();
                    this.showCustomAlert('Ready to start your drill! Log your practice below.', 'success');
                });
            }
        }
    }

    /**
     * Close coaching modal
     */
    closeCoachingModal() {
        const modal = document.getElementById('coachingModalOverlay');
        if (modal) {
            modal.classList.add('fade-out');
            setTimeout(() => modal.remove(), 200);
        }
    }

    /**
     * Initialize coaching UI on app load
     */
    async initCoachingUI() {
        try {
            await coachingUI.init();
        } catch (error) {
            console.error('Error initializing coaching UI:', error);
        }
    }

    /**
     * Render activity feed panel
     */
    renderActivityFeed() {
        const activities = this.state.activityFeed || [];
        const currentUser = userManager.getCurrentUser();

        return `
            <div class="activity-feed-panel ${this.state.showActivityFeed ? 'show' : ''}">
                <div class="activity-feed-header">
                    <h3>📰 Friend Activity</h3>
                    <button class="close-btn" id="closeActivityFeed">✕</button>
                </div>
                <div class="activity-feed-content">
                    ${activities.length === 0 ? `
                        <div class="empty-feed">
                            <span class="empty-icon">📭</span>
                            <p>No friend activity yet</p>
                            <span class="empty-hint">Add friends to see their practice sessions!</span>
                        </div>
                    ` : activities.map(activity => this.renderActivityItem(activity, currentUser)).join('')}
                </div>
            </div>
        `;
    }

    /**
     * Render friend activity for the Friends Panel (simplified version)
     */
    renderFriendActivityInPanel() {
        const activities = this.state.activityFeed || [];
        const currentUser = userManager.getCurrentUser();

        if (activities.length === 0) {
            return `
                <div class="empty-state-small">
                    <span class="empty-icon">📭</span>
                    <p>No friend activity yet</p>
                    <p class="text-muted">Add friends to see their practice sessions!</p>
                </div>
            `;
        }

        // Show last 10 activities in the panel
        return `
            <div class="friend-activity-list">
                ${activities.slice(0, 10).map(activity => {
                    let activityIcon = '🎯';
                    let activityText = 'practiced';

                    if (activity.type === 'session') {
                        activityIcon = '🎯';
                        activityText = `${activity.makes}/${activity.attempts} from ${activity.distance}ft`;
                    } else if (activity.type === 'routine') {
                        activityIcon = '📋';
                        activityText = `completed "${activity.routineName}"`;
                    } else if (activity.type === 'game') {
                        activityIcon = '🎮';
                        activityText = `played "${activity.gameName}"`;
                    } else if (activity.type === 'achievement') {
                        activityIcon = '🏆';
                        activityText = `earned "${activity.achievementName}"`;
                    }

                    return `
                        <div class="friend-activity-item">
                            <div class="friend-avatar-small">
                                ${activity.userProfilePicture
                                    ? `<img src="${activity.userProfilePicture}" alt="${activity.userDisplayName}">`
                                    : `<div class="avatar-placeholder-sm">${(activity.userDisplayName || 'U')[0].toUpperCase()}</div>`
                                }
                            </div>
                            <div class="friend-activity-content">
                                <strong>${activity.userDisplayName}</strong>
                                <span class="activity-icon-inline">${activityIcon}</span>
                                ${activityText}
                                ${activity.points ? `<span class="activity-points-inline">+${activity.points}</span>` : ''}
                                <span class="activity-time-inline">${this.getTimeAgo(activity.timestamp)}</span>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    /**
     * Render single activity item
     */
    renderActivityItem(activity, currentUser) {
        const reactions = activity.reactions || {};
        const comments = activity.comments || [];
        const reactionCounts = Object.entries(reactions).map(([emoji, users]) => ({
            emoji,
            count: users.length,
            hasReacted: users.some(u => u.userId === currentUser?.id)
        }));

        let activityIcon = '🎯';
        let activityText = 'practiced';

        if (activity.type === 'session') {
            activityIcon = '🎯';
            activityText = `logged a session: ${activity.makes}/${activity.attempts} from ${activity.distance}ft (${activity.percentage?.toFixed(0)}%)`;
        } else if (activity.type === 'routine') {
            activityIcon = '📋';
            activityText = `completed routine: ${activity.routineName}`;
        } else if (activity.type === 'game') {
            activityIcon = '🎮';
            activityText = `played game: ${activity.gameName}`;
        } else if (activity.type === 'achievement') {
            activityIcon = '🏆';
            activityText = `earned achievement: ${activity.achievementName}`;
        }

        return `
            <div class="activity-item" data-activity-id="${activity.id}">
                <div class="activity-avatar">
                    ${activity.userProfilePicture
                        ? `<img src="${activity.userProfilePicture}" alt="${activity.userDisplayName}">`
                        : `<div class="avatar-placeholder">${(activity.userDisplayName || 'U')[0].toUpperCase()}</div>`
                    }
                </div>
                <div class="activity-content">
                    <div class="activity-header">
                        <strong>${activity.userDisplayName}</strong>
                        <span class="activity-time">${activity.timeAgo || this.getTimeAgo(activity.timestamp)}</span>
                    </div>
                    <p class="activity-text">
                        <span class="activity-icon">${activityIcon}</span>
                        ${activityText}
                    </p>
                    ${activity.points ? `<span class="activity-points">+${activity.points} pts</span>` : ''}

                    <!-- Reactions -->
                    <div class="activity-reactions">
                        ${reactionCounts.map(r => `
                            <button class="reaction-btn ${r.hasReacted ? 'reacted' : ''}"
                                    data-activity-id="${activity.id}" data-reaction="${r.emoji}">
                                ${r.emoji} ${r.count}
                            </button>
                        `).join('')}
                        <button class="add-reaction-btn" data-activity-id="${activity.id}">
                            ➕
                        </button>
                    </div>

                    <!-- Comments preview -->
                    <div class="activity-comments-preview">
                        ${comments.length > 0 ? `
                            <button class="view-comments-btn" data-activity-id="${activity.id}">
                                💬 ${comments.length} comment${comments.length !== 1 ? 's' : ''}
                            </button>
                        ` : `
                            <button class="add-comment-btn" data-activity-id="${activity.id}">
                                💬 Comment
                            </button>
                        `}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render comments modal
     */
    renderCommentsModal() {
        const activityId = this.state.selectedActivityId;
        const activity = this.state.activityFeed.find(a => a.id === activityId);
        if (!activity) return '';

        const comments = activity.comments || [];
        const currentUser = userManager.getCurrentUser();

        return `
            <div class="modal-overlay" id="commentsModalOverlay">
                <div class="modal comments-modal">
                    <div class="modal-header">
                        <h3>💬 Comments</h3>
                        <button class="modal-close" id="closeCommentsModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <!-- Original activity -->
                        <div class="comment-activity-preview">
                            <strong>${activity.userDisplayName}</strong>
                            <span class="activity-type">${activity.type}</span>
                            ${activity.points ? `<span class="activity-pts">+${activity.points} pts</span>` : ''}
                        </div>

                        <!-- Comments list -->
                        <div class="comments-list">
                            ${comments.length === 0 ? `
                                <p class="no-comments">No comments yet. Be the first!</p>
                            ` : comments.map(comment => `
                                <div class="comment-item">
                                    <div class="comment-avatar">
                                        ${comment.profilePicture
                                            ? `<img src="${comment.profilePicture}" alt="${comment.displayName}">`
                                            : `<div class="avatar-placeholder-sm">${(comment.displayName || 'U')[0]}</div>`
                                        }
                                    </div>
                                    <div class="comment-content">
                                        <div class="comment-header">
                                            <strong>${comment.displayName}</strong>
                                            <span class="comment-time">${this.getTimeAgo(comment.timestamp)}</span>
                                        </div>
                                        <p class="comment-text">${comment.text}</p>
                                    </div>
                                </div>
                            `).join('')}
                        </div>

                        <!-- Add comment -->
                        <div class="add-comment-form">
                            <input type="text" id="newCommentText" class="form-input"
                                   placeholder="Write a comment..." maxlength="200">
                            <button class="btn btn-primary btn-small" id="submitComment" data-activity-id="${activityId}">
                                Send
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render Season/Battle Pass Modal
     */
    renderSeasonModal() {
        const season = this.state.currentSeason || teamsLeaguesManager.getCurrentSeason();
        const progress = this.state.seasonProgress || teamsLeaguesManager.getDefaultSeasonProgress();
        const currentUser = userManager.getCurrentUser();

        const currentLevel = progress.level || 1;
        const currentXp = progress.xp || 0;
        const xpForCurrentLevel = (currentLevel - 1) * SEASON_CONFIG.xpPerLevel;
        const xpForNextLevel = currentLevel * SEASON_CONFIG.xpPerLevel;
        const xpInCurrentLevel = currentXp - xpForCurrentLevel;
        const xpNeeded = xpForNextLevel - xpForCurrentLevel;
        const progressPercent = Math.min(100, (xpInCurrentLevel / xpNeeded) * 100);

        return `
            <div class="modal-overlay" id="seasonModalOverlay">
                <div class="modal season-modal">
                    <div class="modal-header season-header">
                        <h3>🎮 ${season?.name || 'Season Pass'}</h3>
                        <button class="modal-close" id="closeSeasonModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <!-- Season Progress Card -->
                        <div class="season-progress-card">
                            <div class="season-level-display">
                                <span class="level-label">Level</span>
                                <span class="level-value">${currentLevel}</span>
                                <span class="level-max">/ ${SEASON_CONFIG.maxLevel}</span>
                            </div>
                            <div class="season-xp-bar">
                                <div class="xp-fill" style="width: ${progressPercent}%"></div>
                                <span class="xp-text">${xpInCurrentLevel} / ${xpNeeded} XP</span>
                            </div>
                            <div class="season-countdown">
                                <span class="countdown-icon">⏰</span>
                                <span class="countdown-text">${season?.daysRemaining || 0} days remaining</span>
                                ${season?.endDate ? `<span class="countdown-date" style="display: block; font-size: 0.85em; margin-top: 4px; opacity: 0.8;">Ends: ${new Date(season.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>` : ''}
                            </div>
                        </div>

                        <!-- XP Earning Guide -->
                        <div class="xp-earn-guide">
                            <h4>Earn XP</h4>
                            <div class="xp-guide-grid">
                                <div class="xp-item"><span>🎯 Practice Session</span><span>+${SEASON_CONFIG.xpRewards.practiceSession} XP</span></div>
                                <div class="xp-item"><span>📋 Complete Routine</span><span>+${SEASON_CONFIG.xpRewards.completeRoutine} XP</span></div>
                                <div class="xp-item"><span>🎮 Play Game</span><span>+${SEASON_CONFIG.xpRewards.playGame} XP</span></div>
                                <div class="xp-item"><span>✅ Daily Challenge</span><span>+${SEASON_CONFIG.xpRewards.dailyChallenge} XP</span></div>
                                <div class="xp-item"><span>🏆 Weekly Challenge</span><span>+${SEASON_CONFIG.xpRewards.weeklyChallenge} XP</span></div>
                                <div class="xp-item"><span>⚔️ Win H2H Challenge</span><span>+${SEASON_CONFIG.xpRewards.winH2H} XP</span></div>
                                <div class="xp-item"><span>🏅 Earn Achievement</span><span>+${SEASON_CONFIG.xpRewards.earnAchievement} XP</span></div>
                            </div>
                        </div>

                        <!-- Reward Track -->
                        <div class="reward-track">
                            <h4>Rewards</h4>
                            <div class="reward-tiers">
                                ${SEASON_CONFIG.levelRewards.map(reward => {
                                    const isUnlocked = currentLevel >= reward.level;
                                    const isClaimed = progress.claimedRewards?.includes(reward.level);
                                    const canClaim = isUnlocked && !isClaimed;

                                    return `
                                        <div class="bp-tier ${isUnlocked ? 'unlocked' : 'locked'} ${isClaimed ? 'claimed' : ''}">
                                            <span class="bp-level">Lvl ${reward.level}</span>
                                            <span class="bp-icon">${reward.type === 'points' ? '💰' : reward.type === 'title' ? '🏷️' : '🎖️'}</span>
                                            <span class="bp-reward">${reward.name}</span>
                                            ${canClaim ? `
                                                <button class="claim-reward-btn" data-level="${reward.level}">Claim</button>
                                            ` : isClaimed ? `
                                                <span class="claimed-badge">✓</span>
                                            ` : `
                                                <span class="locked-badge">🔒</span>
                                            `}
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render reaction picker
     */
    renderReactionPicker(activityId) {
        const reactions = ['🔥', '👏', '💪', '🎯', '⭐', '❤️', '😮', '🙌'];

        return `
            <div class="reaction-picker" data-activity-id="${activityId}">
                ${reactions.map(r => `
                    <button class="reaction-option" data-reaction="${r}">${r}</button>
                `).join('')}
            </div>
        `;
    }

    renderAddSessionForm() {
        const isEditing = this.state.editingSession !== null;
        const currentUser = authManager.getCurrentUser();
        const user = userManager.getCurrentUser();

        // Get current date/time or editing session date/time
        let dateValue, timeValue, editingSessionObj = null;
        if (isEditing && this.state.editingSession) {
            // Get the actual session object (editingSession is just the ID)
            editingSessionObj = userManager.sessions.find(s => s.id === this.state.editingSession);
            if (editingSessionObj) {
                const sessionDate = editingSessionObj.timestamp
                    ? new Date(editingSessionObj.timestamp)
                    : new Date(editingSessionObj.date);
                dateValue = getLocalDateString(sessionDate);
                timeValue = sessionDate.toTimeString().slice(0, 5);
            } else {
                // Fallback to now if session not found
                const now = new Date();
                dateValue = getLocalDateString(now);
                timeValue = now.toTimeString().slice(0, 5);
            }
        } else {
            const now = new Date();
            dateValue = getLocalDateString(now);
            timeValue = now.toTimeString().slice(0, 5);
        }

        return `
            <div class="card add-session-form">
                <h3>${isEditing ? '✏️ Edit Practice Session' : '➕ Add Practice Session'}</h3>
                <form id="sessionForm">
                    ${isEditing ? `
                    <div class="form-row">
                        <div class="form-group">
                            <label for="sessionDate">📅 Date</label>
                            <input type="date" id="sessionDate" value="${dateValue}" required>
                        </div>
                        <div class="form-group">
                            <label for="sessionTime">🕐 Time</label>
                            <input type="time" id="sessionTime" value="${timeValue}" required>
                        </div>
                    </div>
                    ` : ''}

                    <!-- Session Duration Timer -->
                    <div class="form-group timer-group">
                        <label>⏱️ Session Duration</label>
                        <div class="duration-controls">
                            <button type="button" class="btn btn-timer ${this.state.sessionTimerRunning ? 'running' : ''}" id="startSessionTimer">
                                ${this.state.sessionTimerRunning ? '⏸️ Pause' : '▶️ Start'} Timer
                            </button>
                            <div class="timer-display" id="sessionDurationDisplay">
                                <span class="timer-value">${this.formatTimerDisplay(this.state.sessionTimerSeconds || 0)}</span>
                            </div>
                            <button type="button" class="btn btn-secondary btn-small" id="resetSessionTimer" ${(this.state.sessionTimerSeconds || 0) === 0 ? 'disabled' : ''}>
                                🔄 Reset
                            </button>
                        </div>
                        <input type="hidden" id="sessionDurationMinutes" value="${Math.floor((this.state.sessionTimerSeconds || 0) / 60)}">
                    </div>

                    <div class="form-row">
                        <div class="form-group" style="grid-column: 1 / -1;">
                            <label>📏 Distance (feet)</label>
                            ${this.renderDistanceSlider(parseInt(this.newSession.distance) || 20, 'sessionSlider')}
                            <input type="hidden" id="distance" value="${this.newSession.distance}">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="makes">✅ Makes</label>
                            <input type="number" id="makes" min="0" max="500" value="${this.newSession.makes}" required>
                        </div>
                        <div class="form-group">
                            <label for="attempts">🎯 Attempts</label>
                            <input type="number" id="attempts" min="1" max="500" value="${this.newSession.attempts}" required>
                        </div>
                    </div>

                    <div class="form-actions">
                        <button type="submit" class="btn btn-primary btn-large">${isEditing ? '💾 Update Session' : '✅ Save Session'}</button>
                        <button type="button" id="cancelSessionBtn" class="btn btn-secondary">Cancel</button>
                    </div>
                </form>
            </div>
        `;
    }

    /**
     * Format timer display as M:SS or H:MM:SS
     */
    formatTimerDisplay(totalSeconds) {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        if (hours > 0) {
            return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }

    /**
     * Render active friend challenges cards
     */
    renderActiveFriendChallenges() {
        const currentUser = userManager.getCurrentUser();
        if (!currentUser) return '';

        // Get active challenges (status === 'active')
        const activeChallenges = (this.state.challenges || []).filter(c => c.status === 'active');

        if (activeChallenges.length === 0) return '';

        return activeChallenges.map(challenge => {
            const isChallenger = challenge.fromUserId === currentUser.id;
            const opponent = isChallenger
                ? { name: challenge.toDisplayName, id: challenge.toUserId }
                : { name: challenge.fromDisplayName, id: challenge.fromUserId };

            // Calculate time remaining
            const expiresAt = new Date(challenge.expiresAt);

            // Get scores
            const myScore = isChallenger ? (challenge.fromScore || 0) : (challenge.toScore || 0);
            const opponentScore = isChallenger ? (challenge.toScore || 0) : (challenge.fromScore || 0);
            const isWinning = myScore > opponentScore;
            const isTied = myScore === opponentScore;

            return `
                <div class="friend-challenge-card ${isWinning ? 'winning' : isTied ? 'tied' : 'losing'}" data-challenge-id="${challenge.id}">
                    <div class="challenge-header">
                        <h2>⚔️ Challenge vs ${opponent.name}</h2>
                        <div class="challenge-header-actions">
                            <div class="challenge-timer" data-countdown-target="${challenge.expiresAt}">⏱️ ${this.formatCountdown(expiresAt)}</div>
                            <button class="btn btn-sm btn-quit-challenge quit-challenge-btn" data-id="${challenge.id}" title="Quit Challenge">
                                🏳️ Quit
                            </button>
                        </div>
                    </div>

                    <div class="challenge-content">
                        <div class="challenge-title">${challenge.description}</div>
                        <div class="challenge-wager">
                            ${challenge.wagerPoints > 0 ? `🏆 ${challenge.wagerPoints} pts at stake!` : 'H2H Challenge'}
                        </div>

                        <div class="challenge-scoreboard">
                            <div class="score-player you">
                                <div class="score-label">You</div>
                                <div class="score-value ${isWinning ? 'leading' : ''}">${myScore}</div>
                            </div>
                            <div class="score-vs">VS</div>
                            <div class="score-player opponent">
                                <div class="score-label">${opponent.name.split(' ')[0]}</div>
                                <div class="score-value ${!isWinning && !isTied ? 'leading' : ''}">${opponentScore}</div>
                            </div>
                        </div>

                        <div class="challenge-status">
                            ${isWinning ? '🔥 You\'re winning!' : isTied ? '🤝 It\'s tied!' : '😤 Time to practice!'}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    /**
     * Quit/delete an active challenge (deletes for both users)
     */
    async quitChallenge(challengeId) {
        const challenge = this.state.challenges?.find(c => c.id === challengeId);
        if (!challenge) {
            console.error('Challenge not found:', challengeId);
            return;
        }

        const opponentName = challenge.fromUserId === userManager.getCurrentUser()?.id
            ? challenge.toDisplayName
            : challenge.fromDisplayName;

        const confirmed = await this.confirmAction(
            `Quit Challenge?\n\nAre you sure you want to quit this challenge? This will delete it for both you and ${opponentName}.`
        );

        if (!confirmed) return;

        try {
            await storageManager.deleteChallenge(challengeId);

            // Remove from local state
            this.state.challenges = (this.state.challenges || []).filter(c => c.id !== challengeId);
            this.state.activeChallenges = (this.state.activeChallenges || []).filter(c => c.id !== challengeId);

            this.showToast({ title: 'Challenge cancelled', type: 'info' });
            this.render();
        } catch (error) {
            console.error('Error quitting challenge:', error);
            this.showToast({ title: 'Failed to quit challenge', type: 'error' });
        }
    }

    /**
     * Render weekly challenge card
     */
    renderWeeklyChallengeCard() {
        try {
            const challenge = challengeManager.getCurrentChallenge();

            if (!challenge) {
                return ''; // No challenge loaded yet
            }

            const user = userManager.getCurrentUser();
            if (!user) return '';

            // Check if user has completed this challenge
            const hasCompleted = challenge.completedBy && challenge.completedBy.includes(user.id);

            // Calculate days remaining
            const challengeDate = new Date(challenge.startDate);
            const now = new Date();
            const challengeEndDate = new Date(challengeDate);
            challengeEndDate.setDate(challengeEndDate.getDate() + 7);
            const daysElapsed = Math.floor((now - challengeDate) / (1000 * 60 * 60 * 24));
            const daysRemaining = 7 - daysElapsed;

            // Calculate progress
            const progress = this.getChallengeProgress(challenge, user);

            // Generate challenge name from type
            const challengeNames = {
                'accuracy': 'Accuracy Challenge',
                'distance': 'Distance Master',
                'volume': 'Volume Challenge',
                'streak': 'Streak Challenge',
                'points': 'Points Challenge'
            };
            const challengeName = challengeNames[challenge.type] || 'Weekly Challenge';

            return `
            <div class="weekly-challenge-card ${hasCompleted ? 'completed' : ''}">
                <div class="challenge-header">
                    <h2>🎯 Weekly Challenge</h2>
                    <div class="challenge-timer" data-countdown-target="${challengeEndDate.toISOString()}">⏱️ ${this.formatCountdown(challengeEndDate)}</div>
                </div>

                <div class="challenge-content">
                    <div class="challenge-title">${challengeName}</div>
                    <div class="challenge-description">${challenge.desc || 'Complete this weekly challenge!'}</div>

                    ${hasCompleted ? `
                        <div class="challenge-completed">
                            <span class="completion-badge">✅ Completed!</span>
                            <span class="challenge-reward">+${challenge.reward || 0} points earned</span>
                        </div>
                    ` : `
                        <div class="challenge-progress">
                            <div class="challenge-progress-bar">
                                <div class="progress-bar-container">
                                    <div class="progress-bar-fill" style="width: ${Math.min(100, (progress.current / progress.target) * 100)}%"></div>
                                </div>
                                <div class="progress-text">${progress.current} / ${progress.target}</div>
                            </div>
                            <div class="challenge-reward-preview">
                                <strong>Reward:</strong> ${challenge.reward || 0} bonus points
                            </div>
                        </div>
                    `}
                </div>

                <style>
                    .weekly-challenge-card {
                        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                        color: white;
                        margin-bottom: 1.5rem;
                        border: none;
                        border-radius: 12px;
                        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
                        padding: 1.5rem;
                    }

                    .weekly-challenge-card.completed {
                        background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
                    }

                    .challenge-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 1rem;
                    }

                    .challenge-header h2 {
                        color: white;
                        margin: 0;
                    }

                    .challenge-timer {
                        background: rgba(255, 255, 255, 0.2);
                        padding: 0.25rem 0.75rem;
                        border-radius: 1rem;
                        font-size: 0.875rem;
                        font-weight: 600;
                    }

                    .challenge-title {
                        font-size: 1.25rem;
                        font-weight: 700;
                        margin-bottom: 0.5rem;
                    }

                    .challenge-description {
                        font-size: 1rem;
                        margin-bottom: 1rem;
                        opacity: 0.95;
                    }

                    .challenge-progress {
                        background: rgba(255, 255, 255, 0.15);
                        padding: 1rem;
                        border-radius: 0.5rem;
                        margin-top: 1rem;
                    }

                    .challenge-target,
                    .challenge-reward-preview {
                        margin-bottom: 0.5rem;
                    }

                    .challenge-progress-bar {
                        margin: 0.75rem 0;
                    }

                    .progress-bar-container {
                        background: rgba(255, 255, 255, 0.2);
                        border-radius: 10px;
                        height: 20px;
                        overflow: hidden;
                        margin-bottom: 0.5rem;
                    }

                    .progress-bar-fill {
                        background: linear-gradient(90deg, #4CAF50 0%, #8BC34A 100%);
                        height: 100%;
                        border-radius: 10px;
                        transition: width 0.5s ease;
                    }

                    .progress-text {
                        text-align: center;
                        font-weight: 600;
                        font-size: 0.9rem;
                    }

                    .challenge-target:last-child,
                    .challenge-reward-preview:last-child {
                        margin-bottom: 0;
                    }

                    .challenge-completed {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        background: rgba(255, 255, 255, 0.2);
                        padding: 1rem;
                        border-radius: 0.5rem;
                        margin-top: 1rem;
                    }

                    .completion-badge {
                        font-size: 1.125rem;
                        font-weight: 700;
                    }

                    .challenge-reward {
                        font-size: 1rem;
                        font-weight: 600;
                    }
                </style>
            </div>
        `;
        } catch (error) {
            console.error('Error rendering weekly challenge card:', error);
            return ''; // Return empty string on error to prevent blank page
        }
    }

    /**
     * Calculate challenge progress
     */
    getChallengeProgress(challenge, user) {
        const target = challenge.target || 0;
        let current = 0;
        let progressTarget = target; // Default target

        // Get sessions from this week
        const challengeDate = new Date(challenge.startDate);
        const sessions = (userManager.sessions || []).filter(s => {
            const sessionDate = new Date(s.timestamp || s.date);
            return sessionDate >= challengeDate && !s.excludeFromStats && !s.pending;
        });

        // Also get routines and games for this week
        const routines = (this.state.recentRoutines || []).filter(r => {
            const routineDate = new Date(r.endTime || r.timestamp);
            return routineDate >= challengeDate && !r.excludeFromStats && !r.pending;
        });
        
        const games = (this.state.recentGames || []).filter(g => {
            const gameDate = new Date(g.endTime || g.timestamp);
            return gameDate >= challengeDate && !g.excludeFromStats && !g.pending;
        });

        switch(challenge.type) {
            case 'accuracy':
                // Find highest accuracy session
                current = Math.max(0, ...sessions.map(s => s.percentage || 0));
                break;
            case 'accuracy_sustained':
                // Count sessions with target accuracy
                current = sessions.filter(s => (s.percentage || 0) >= target).length;
                progressTarget = challenge.sessions || 3;
                break;
            case 'accuracy_average':
                // Average accuracy this week
                if (sessions.length > 0) {
                    current = sessions.reduce((sum, s) => sum + (s.percentage || 0), 0) / sessions.length;
                }
                break;
            case 'perfect_session':
                // Check if any session has 100% with min attempts
                const perfectSession = sessions.find(s => 
                    s.percentage === 100 && (s.attempts || 0) >= (challenge.minAttempts || 10)
                );
                current = perfectSession ? 100 : Math.max(0, ...sessions.filter(s => (s.attempts || 0) >= (challenge.minAttempts || 10)).map(s => s.percentage || 0));
                progressTarget = 100;
                break;
            case 'distance':
                // For distance challenges: target = distance, makes = required makes
                const minDist = target; // target IS the distance
                progressTarget = challenge.makes || 1; // makes is the target
                current = sessions
                    .filter(s => s.distance >= minDist)
                    .reduce((sum, s) => sum + (s.makes || 0), 0);
                break;
            case 'distance_variety':
                // Check how many required distances have been practiced
                const practicedDistances = new Set(sessions.map(s => s.distance));
                const requiredDistances = challenge.distances || [];
                current = requiredDistances.filter(d => practicedDistances.has(d)).length;
                progressTarget = requiredDistances.length;
                break;
            case 'long_range_total':
                // Total makes from specified distance
                const longDist = challenge.distance || 25;
                current = sessions
                    .filter(s => s.distance >= longDist)
                    .reduce((sum, s) => sum + (s.makes || 0), 0);
                break;
            case 'volume':
                // Total makes this week (all activities)
                current = sessions.reduce((sum, s) => sum + (s.makes || 0), 0);
                current += routines.reduce((sum, r) => sum + (r.totalStats?.totalMakes || r.totalMakes || 0), 0);
                current += games.reduce((sum, g) => sum + (g.totalStats?.totalMakes || g.totalMakes || 0), 0);
                break;
            case 'volume_daily':
                // Count days with target+ makes
                const makesByDay = {};
                sessions.forEach(s => {
                    const day = new Date(s.timestamp || s.date).toDateString();
                    makesByDay[day] = (makesByDay[day] || 0) + (s.makes || 0);
                });
                current = Object.values(makesByDay).filter(m => m >= target).length;
                progressTarget = challenge.days || 5;
                break;
            case 'volume_single':
                // Highest makes in a single session
                current = Math.max(0, ...sessions.map(s => s.makes || 0));
                break;
            case 'streak':
                // Days practiced this week
                const uniqueDays = new Set();
                sessions.forEach(s => uniqueDays.add(new Date(s.timestamp || s.date).toDateString()));
                routines.forEach(r => uniqueDays.add(new Date(r.endTime || r.timestamp).toDateString()));
                games.forEach(g => uniqueDays.add(new Date(g.endTime || g.timestamp).toDateString()));
                current = uniqueDays.size;
                break;
            case 'weekend_warrior':
                // Check if practiced on Saturday and Sunday
                const weekendDays = new Set();
                [...sessions, ...routines, ...games].forEach(a => {
                    const day = new Date(a.timestamp || a.endTime || a.date).getDay();
                    if (day === 0 || day === 6) weekendDays.add(day);
                });
                current = weekendDays.size;
                progressTarget = 2;
                break;
            case 'weekday_grinder':
                // Check weekdays practiced
                const weekdays = new Set();
                [...sessions, ...routines, ...games].forEach(a => {
                    const day = new Date(a.timestamp || a.endTime || a.date).getDay();
                    if (day >= 1 && day <= 5) weekdays.add(day);
                });
                current = weekdays.size;
                progressTarget = 5;
                break;
            case 'double_session':
                // Count days with 2+ sessions
                const sessionsByDay = {};
                [...sessions, ...routines, ...games].forEach(a => {
                    const day = new Date(a.timestamp || a.endTime || a.date).toDateString();
                    sessionsByDay[day] = (sessionsByDay[day] || 0) + 1;
                });
                current = Object.values(sessionsByDay).filter(count => count >= 2).length;
                break;
            case 'points':
                // Highest points in one session
                current = Math.max(0, ...sessions.map(s => s.points || 0));
                break;
            case 'points_weekly':
                // Total points this week
                current = sessions.reduce((sum, s) => sum + (s.points || 0), 0);
                current += routines.reduce((sum, r) => sum + (r.points || r.totalStats?.totalPoints || 0), 0);
                current += games.reduce((sum, g) => sum + (g.points || g.totalStats?.totalPoints || 0), 0);
                break;
            case 'routines':
                // Routines completed this week
                current = routines.length;
                break;
            case 'games':
                // Games played this week
                current = games.length;
                break;
            case 'variety':
                // Has all three activity types
                const hasSession = sessions.length > 0;
                const hasRoutine = routines.length > 0;
                const hasGame = games.length > 0;
                current = (hasSession ? 1 : 0) + (hasRoutine ? 1 : 0) + (hasGame ? 1 : 0);
                progressTarget = 3;
                break;
            case 'all_rounder':
                // Check each requirement
                const reqSessions = challenge.sessions || 3;
                const reqRoutines = challenge.routines || 2;
                const reqGames = challenge.games || 2;
                const metSessions = Math.min(sessions.length, reqSessions);
                const metRoutines = Math.min(routines.length, reqRoutines);
                const metGames = Math.min(games.length, reqGames);
                current = metSessions + metRoutines + metGames;
                progressTarget = reqSessions + reqRoutines + reqGames;
                break;
            default:
                current = 0;
        }

        return { current: Math.floor(current), target: progressTarget };
    }

    /**
     * Get challenge target text based on type
     */
    getChallengeTargetText(challenge) {
        if (!challenge || !challenge.type) {
            return 'Complete the challenge';
        }

        const target = challenge.target || 0;

        switch(challenge.type) {
            case 'accuracy':
                return `${target}% accuracy in a session`;
            case 'accuracy_sustained':
                return `${target}% accuracy in ${challenge.sessions || 3} sessions`;
            case 'accuracy_average':
                return `${target}% average accuracy this week`;
            case 'perfect_session':
                return `100% accuracy with ${challenge.minAttempts || 10}+ attempts`;
            case 'distance':
                // target = distance, makes = number of putts
                return `${challenge.makes || 1} make${(challenge.makes || 1) > 1 ? 's' : ''} from ${target}+ feet`;
            case 'distance_variety':
                return `Practice from ${(challenge.distances || []).join(', ')} feet`;
            case 'long_range_total':
                return `${target} makes from ${challenge.distance || 25}+ feet this week`;
            case 'volume':
                return `${target} total makes this week`;
            case 'volume_daily':
                return `${target}+ putts on ${challenge.days || 5} different days`;
            case 'volume_single':
                return `${target}+ putts in a single session`;
            case 'streak':
                return `Practice ${target} days this week`;
            case 'weekend_warrior':
                return `Practice both Saturday and Sunday`;
            case 'weekday_grinder':
                return `Practice every weekday (Mon-Fri)`;
            case 'double_session':
                return `2+ sessions on ${target} different days`;
            case 'points':
                return `Score ${target}+ points in one session`;
            case 'points_weekly':
                return `Earn ${target}+ total points this week`;
            case 'routines':
                return `Complete ${target} routines this week`;
            case 'games':
                return `Play ${target} putting games this week`;
            case 'variety':
                return `Complete sessions, routines, AND games`;
            case 'all_rounder':
                return `${challenge.sessions || 3} sessions, ${challenge.routines || 2} routines, ${challenge.games || 2} games`;
            default:
                // Fallback to desc if available, otherwise show target
                return challenge.desc || `${target}`;
        }
    }

    /**
     * Render combined recent practice (sessions, routines, and games)
     */
    renderRecentPractice() {
        // Check if we're viewing another player's practice
        let sessions, routines, games;

        if (this.state.showLeaderboardPlayerPractice && this.state.otherPlayerStats) {
            // Viewing another player's practice
            sessions = this.state.otherPlayerStats.sessions || [];
            routines = this.state.otherPlayerStats.routines || [];
            games = this.state.otherPlayerStats.games || [];
            console.log('🖼️ RENDERING Recent Practice for OTHER player:', {
                playerId: this.state.showLeaderboardPlayerPractice,
                sessions: sessions.length,
                routines: routines.length,
                games: games.length
            });
        } else {
            // Viewing own practice
            // Filter out sessions you logged FOR others (they shouldn't show in YOUR list)
            sessions = (userManager.sessions || []).filter(s => !s.forUserId);
            routines = (this.state.recentRoutines || []).filter(r => !r.forUserId);
            games = (this.state.recentGames || []).filter(g => !g.forUserId);

            // DEBUG: Check what's being filtered - including routines
            const filteredOutRoutines = (this.state.recentRoutines || []).filter(r => r.forUserId);
            const filteredOutGames = (this.state.recentGames || []).filter(g => g.forUserId);
            const pendingGames = games.filter(g => g.pending);

            console.log('🖼️ RENDERING Recent Practice (currentView: ' + this.state.currentView + '):', {
                totalSessions: userManager.sessions?.length || 0,
                filteredSessions: sessions.length,
                totalRoutines: this.state.recentRoutines?.length || 0,
                filteredRoutines: routines.length,
                filteredOutRoutines: filteredOutRoutines.length,
                filteredOutRoutinesList: filteredOutRoutines.map(r => ({
                    id: r.id,
                    name: r.routineName,
                    forUserId: r.forUserId
                })),
                totalGames: this.state.recentGames?.length || 0,
                filteredGames: games.length,
                filteredOutGames: filteredOutGames.length,
                pendingGames: pendingGames.length,
                pendingGamesList: pendingGames.map(g => ({
                    id: g.id,
                    name: g.gameName,
                    pending: g.pending,
                    loggedBy: g.loggedBy
                }))
            });
        }

        // Get all practice activities
        const allActivities = [];

        // Add sessions
        console.log('📋 Adding sessions to allActivities:', sessions.length);
        sessions.forEach((session, idx) => {
            // Use timestamp if available, otherwise use date
            const dateToUse = session.timestamp ? new Date(session.timestamp) : new Date(session.date);
            console.log(`  Adding session ${idx + 1}:`, {
                id: session.id,
                date: session.date,
                timestamp: session.timestamp,
                dateToUse: dateToUse.toISOString(),
                numericTimestamp: dateToUse.getTime()
            });
            allActivities.push({
                type: 'session',
                data: session,
                date: dateToUse,
                timestamp: dateToUse.getTime(), // Store as number for reliable sorting
                id: session.id
            });
        });

        // Add routines
        console.log('📋 Adding routines to allActivities:', routines.length);
        routines.forEach((routine, idx) => {
            // Use endTime, timestamp, or date in that order - with proper validation
            let dateToUse;
            if (routine.endTime) {
                dateToUse = new Date(routine.endTime);
            } else if (routine.timestamp) {
                dateToUse = new Date(routine.timestamp);
            } else if (routine.date) {
                dateToUse = new Date(routine.date);
            } else {
                dateToUse = new Date(); // Fallback to now if nothing available
            }
            
            // Ensure valid date - if invalid, fallback to epoch
            if (isNaN(dateToUse.getTime())) {
                console.warn(`  Routine ${idx + 1} has invalid date, using epoch:`, {
                    id: routine.id,
                    name: routine.routineName,
                    endTime: routine.endTime,
                    timestamp: routine.timestamp,
                    date: routine.date
                });
                dateToUse = new Date(0);
            }
            
            console.log(`  Adding routine ${idx + 1}:`, {
                id: routine.id,
                name: routine.routineName,
                endTime: routine.endTime,
                timestamp: routine.timestamp,
                dateUsed: dateToUse.toISOString(),
                numericTimestamp: dateToUse.getTime()
            });
            allActivities.push({
                type: 'routine',
                data: routine,
                date: dateToUse,
                timestamp: dateToUse.getTime(), // Store as number for reliable sorting
                id: routine.id
            });
        });

        // Add games
        games.forEach((game, idx) => {
            // Use endTime, timestamp, or date in that order - with proper validation
            let dateToUse;
            if (game.endTime) {
                dateToUse = new Date(game.endTime);
            } else if (game.timestamp) {
                dateToUse = new Date(game.timestamp);
            } else if (game.date) {
                dateToUse = new Date(game.date);
            } else {
                dateToUse = new Date(); // Fallback to now if nothing available
            }
            
            // Ensure valid date - if invalid, fallback to epoch
            if (isNaN(dateToUse.getTime())) {
                console.warn(`  Game ${idx + 1} has invalid date, using epoch:`, {
                    id: game.id,
                    name: game.gameName,
                    endTime: game.endTime,
                    timestamp: game.timestamp,
                    date: game.date
                });
                dateToUse = new Date(0);
            }
            
            console.log(`  Adding game ${idx + 1}:`, {
                id: game.id,
                name: game.gameName,
                endTime: game.endTime,
                timestamp: game.timestamp,
                dateUsed: dateToUse.toISOString(),
                numericTimestamp: dateToUse.getTime()
            });
            allActivities.push({
                type: 'game',
                data: game,
                date: dateToUse,
                timestamp: dateToUse.getTime(), // Store as number for reliable sorting
                id: game.id
            });
        });


        // Sort by timestamp (newest first) - using numeric comparison for reliability
        allActivities.sort((a, b) => b.timestamp - a.timestamp);

        allActivities.slice(0, 10).forEach((activity, idx) => {
        });

        // Take most recent 20
        const recent = allActivities.slice(0, 20);

        console.log('📊 Final recent activities to render:', {
            totalActivities: allActivities.length,
            recentCount: recent.length,
            recentList: recent.map(a => ({
                type: a.type,
                id: a.id,
                name: a.data.routineName || a.data.gameName || `${a.data.distance}ft session`,
                timestamp: a.timestamp
            }))
        });

        if (recent.length === 0) {
            // Show helpful empty state based on what's missing
            if (sessions.length === 0 && routines.length === 0 && games.length === 0) {
                return emptyStates.noSessions();
            }
            return '<p class="empty-state">No recent activities to display.</p>';
        }

        return recent.map(activity => {
            switch (activity.type) {
                case 'session':
                    return this.renderSessionItem(activity.data);
                case 'routine':
                    return this.renderRoutineItem(activity.data);
                case 'game':
                    return this.renderGameItem(activity.data);
                default:
                    return '';
            }
        }).join('');
    }

    /**
     * Render routine item for recent practice list
     */
    renderRoutineItem(routine) {
        console.log('🖼️ Rendering routine:', {
            id: routine.id,
            name: routine.routineName,
            hasWeather: !!routine.weather,
            weather: routine.weather
        });

        const dateObj = new Date(routine.endTime);
        const date = dateObj.toLocaleDateString();
        const time = dateObj.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const currentUserId = userManager.getCurrentUser()?.id;
        const loggedByOther = routine.loggedBy && routine.loggedBy !== currentUserId;
        const needsAccept = routine.pending && loggedByOther;

        // Weather display
        let weatherDisplay = '';
        if (routine.weather) {
            const emoji = this.getWeatherEmoji(routine.weather);
            weatherDisplay = `<span class="weather-tag" title="${routine.weather.description}">${emoji} ${routine.weather.temperature}°F</span>`;
        } else {
        }

        // Calculate stats — fall back to drillScores if totalStats not populated
        const totalMakes = routine.totalStats?.totalMakes
            ?? routine.drillScores?.reduce((sum, d) => sum + (d.makes || 0), 0)
            ?? 0;
        const totalAttempts = routine.totalStats?.totalAttempts
            ?? routine.drillScores?.reduce((sum, d) => sum + (d.attempts || 0), 0)
            ?? 0;
        const overallPct = routine.totalStats?.overallPercentage
            ?? (totalAttempts > 0 ? Math.round((totalMakes / totalAttempts) * 1000) / 10 : 0);
        const duration = parseInt(routine.duration) || 0;
        const drillCount = routine.drillScores?.length || routine.drillResults?.length || routine.drills?.length || 0;
        
        // Performance indicators
        const isPerfect = overallPct >= 100;
        const isHighAccuracy = overallPct >= 80;
        const isLongRoutine = duration >= 30;
        const isMultiDrill = drillCount >= 5;
        
        // Calculate points per drill (average)
        const avgPointsPerDrill = drillCount > 0 ? Math.round((routine.points || 0) / drillCount) : 0;
        
        // Calculate putts per minute
        const puttsPerMin = duration > 0 ? (totalAttempts / duration).toFixed(1) : null;

        // Build drill breakdown if available - check both drillResults and drillScores
        let drillBreakdownHtml = '';
        let fallbackFormulaHtml = '';
        const drillData = routine.drillResults || routine.drillScores || [];
        
        if (drillData && drillData.length > 0) {
            drillBreakdownHtml = drillData.map((drill, idx) => {
                const drillPct = drill.attempts > 0 ? (drill.makes / drill.attempts * 100).toFixed(1) : 0;
                const drillDistMult = (drill.distance / 10).toFixed(2);
                const drillAccMult = (drillPct / 100).toFixed(2);
                const drillPoints = Math.round(drill.makes * parseFloat(drillDistMult) * parseFloat(drillAccMult) * 10);
                return `
                    <div class="drill-row">
                        <span class="drill-num">#${idx + 1}</span>
                        <span class="drill-dist">${drill.distance}ft</span>
                        <span class="drill-score">${drill.makes}/${drill.attempts}</span>
                        <span class="drill-pct">${drillPct}%</span>
                        <span class="drill-pts">${drillPoints} pts</span>
                    </div>
                `;
            }).join('');
        }
        
        // Always build the formula display if we have totalStats
        if (totalMakes > 0 && totalAttempts > 0) {
            // Calculate average distance from drills, or use default
            let avgDistance = 15;
            if (drillData && drillData.length > 0) {
                const totalDist = drillData.reduce((sum, d) => sum + (d.distance || 15), 0);
                avgDistance = Math.round(totalDist / drillData.length);
            } else if (routine.avgDistance) {
                avgDistance = routine.avgDistance;
            }
            
            const distanceMultiplier = (avgDistance / 10).toFixed(2);
            const accuracyMultiplier = (overallPct / 100).toFixed(2);
            const calculatedPoints = Math.round(totalMakes * parseFloat(distanceMultiplier) * parseFloat(accuracyMultiplier) * 10);
            
            fallbackFormulaHtml = `
                <div class="routine-formula-section">
                    <div class="breakdown-grid">
                        <div class="breakdown-item">
                            <span class="breakdown-label">Makes</span>
                            <span class="breakdown-value">${totalMakes}</span>
                        </div>
                        <div class="breakdown-item">
                            <span class="breakdown-label">Avg Dist ×</span>
                            <span class="breakdown-value">${distanceMultiplier}</span>
                        </div>
                        <div class="breakdown-item">
                            <span class="breakdown-label">Accuracy ×</span>
                            <span class="breakdown-value">${accuracyMultiplier}</span>
                        </div>
                        <div class="breakdown-item">
                            <span class="breakdown-label">Base ×</span>
                            <span class="breakdown-value">10</span>
                        </div>
                    </div>
                    <div class="breakdown-formula">
                        <code>${totalMakes} × ${distanceMultiplier} × ${accuracyMultiplier} × 10 = <strong>${routine.points || calculatedPoints} pts</strong></code>
                    </div>
                    ${puttsPerMin ? `
                        <div class="extra-stats">
                            <span class="extra-stat">⚡ ${puttsPerMin} putts/min</span>
                        </div>
                    ` : ''}
                </div>
            `;
        }

        return `
            <div class="session-item routine-item activity-card-enhanced ${needsAccept ? 'pending-session' : ''}">
                <div class="session-header">
                    <div>
                        <span class="session-date">${date}</span>
                        <span class="session-time">${time}</span>
                        <span class="routine-tag">📋 ${routine.routineName}</span>
                        ${weatherDisplay}
                        ${loggedByOther ? `<span class="logged-by-badge">📝 Logged by ${routine.loggedByName || 'Another user'}</span>` : ''}
                        ${needsAccept ? `<span class="pending-badge">⏳ Pending</span>` : ''}
                    </div>
                    <div class="session-actions">
                        ${needsAccept ? `
                            <button class="btn btn-success btn-small accept-routine-btn" data-routine-id="${routine.id}">
                                ✓ Accept
                            </button>
                            <button class="btn btn-danger btn-small reject-routine-btn" data-routine-id="${routine.id}">
                                ✕ Reject
                            </button>
                        ` : `
                            <span class="session-points">${routine.points || 0} pts</span>
                            <button class="btn-edit-routine" data-routine-id="${routine.id}" title="Edit routine">
                                ✏️
                            </button>
                            <button class="btn-delete-routine" data-routine-id="${routine.id}" title="Delete routine">
                                🗑️
                            </button>
                        `}
                    </div>
                </div>
                
                <!-- Main Stats Row -->
                <div class="session-stats">
                    <span class="stat-pill time-stat">⏱️ ${duration} min</span>
                    <span class="stat-pill drills-stat">📋 ${drillCount} drills</span>
                    ${routine.totalStats ? `
                        <span class="stat-pill makes-stat">🎯 ${totalMakes}/${totalAttempts}</span>
                        <span class="stat-pill accuracy-stat ${isPerfect ? 'perfect' : isHighAccuracy ? 'high' : ''}">${overallPct.toFixed(1)}%</span>
                    ` : `
                        <span class="stat-pill">-/-</span>
                        <span class="stat-pill">-</span>
                    `}
                </div>
                
                <!-- Performance Badges -->
                ${(isPerfect || isHighAccuracy || isLongRoutine || isMultiDrill) ? `
                    <div class="performance-badges">
                        ${isPerfect ? '<span class="perf-badge perfect">💯 Perfect Routine!</span>' : ''}
                        ${!isPerfect && isHighAccuracy ? '<span class="perf-badge accuracy">🎯 High Accuracy</span>' : ''}
                        ${isLongRoutine ? '<span class="perf-badge endurance">🏃 Long Session</span>' : ''}
                        ${isMultiDrill ? '<span class="perf-badge variety">🎨 Multi-Drill</span>' : ''}
                    </div>
                ` : ''}
                
                <!-- Scoring Breakdown (collapsible) -->
                <details class="scoring-breakdown">
                    <summary class="breakdown-toggle">
                        <span>📊 Routine Breakdown</span>
                        <span class="toggle-icon">▼</span>
                    </summary>
                    <div class="breakdown-content">
                        ${drillBreakdownHtml ? `
                            <div class="drill-breakdown">
                                <div class="drill-header">
                                    <span>#</span>
                                    <span>Dist</span>
                                    <span>Score</span>
                                    <span>Acc</span>
                                    <span>Pts</span>
                                </div>
                                ${drillBreakdownHtml}
                            </div>
                        ` : ''}
                        
                        ${fallbackFormulaHtml ? `
                            ${fallbackFormulaHtml}
                        ` : `
                            <div class="routine-summary-stats">
                                <div class="summary-stat">
                                    <span class="summary-label">Total Points</span>
                                    <span class="summary-value">${routine.points || 0}</span>
                                </div>
                            </div>
                        `}
                        
                        ${drillBreakdownHtml && drillCount > 0 ? `
                            <div class="routine-summary-stats" style="margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px dashed rgba(0,0,0,0.1);">
                                <div class="summary-stat">
                                    <span class="summary-label">Drills</span>
                                    <span class="summary-value">${drillCount}</span>
                                </div>
                                <div class="summary-stat">
                                    <span class="summary-label">Avg/Drill</span>
                                    <span class="summary-value">${avgPointsPerDrill} pts</span>
                                </div>
                            </div>
                        ` : ''}
                    </div>
                </details>
            </div>
        `;
    }

    /**
     * Render game item for recent practice list
     */
    renderGameItem(game) {
        console.log('🖼️ Rendering game:', {
            id: game.id,
            name: game.gameName,
            hasWeather: !!game.weather,
            weather: game.weather
        });

        const dateObj = new Date(game.endTime);
        const date = dateObj.toLocaleDateString();
        const time = dateObj.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

        const currentUserId = userManager.getCurrentUser()?.id;
        const loggedByOther = game.loggedBy && game.loggedBy !== currentUserId;
        const needsAccept = game.pending && loggedByOther;

        // Weather display
        let weatherDisplay = '';
        if (game.weather) {
            const emoji = this.getWeatherEmoji(game.weather);
            weatherDisplay = `<span class="weather-tag" title="${game.weather.description}">${emoji} ${game.weather.temperature}°F</span>`;
        } else {
        }

        // Parse game score data
        const playerCount = game.playerCount || 1;
        const basePoints = 50 * playerCount;
        const bonusPoints = (game.points || 0) - basePoints;
        const scoringType = game.scoringType || 'points';
        
        // Performance indicators
        const isMultiplayer = playerCount > 1;
        const isHighScore = (game.points || 0) >= 200;
        const achievedGoal = game.goalAchieved;
        
        // Calculate additional stats based on game type
        let gameTypeStats = '';
        let scoringExplanation = '';
        
        if (game.scoreData) {
            switch (scoringType) {
                case 'percentage':
                    const pct = game.scoreData.percentage || 0;
                    gameTypeStats = `<span class="stat-pill accuracy-stat ${pct >= 80 ? 'high' : ''}">${pct.toFixed(1)}%</span>`;
                    scoringExplanation = `Accuracy bonus: ${pct.toFixed(1)}% × 5 = ${Math.round(pct * 5)} pts`;
                    break;
                case 'strokes':
                    const underPar = (game.scoreData.par || 0) - game.score;
                    gameTypeStats = underPar > 0 ? 
                        `<span class="stat-pill score-stat good">${underPar} under par</span>` :
                        `<span class="stat-pill score-stat">${Math.abs(underPar)} over par</span>`;
                    scoringExplanation = underPar > 0 ? `Under par bonus: ${underPar} × 10 = ${underPar * 10} pts` : 'No under par bonus';
                    break;
                case 'time':
                    const timeMin = game.scoreData.timeInMinutes || game.score;
                    gameTypeStats = `<span class="stat-pill time-stat">⏱️ ${timeMin} min</span>`;
                    scoringExplanation = 'Time-based scoring';
                    break;
                case 'streak':
                    gameTypeStats = `<span class="stat-pill streak-stat">🔥 ${game.score} streak</span>`;
                    scoringExplanation = `Streak bonus: ${game.score} × 5 = ${game.score * 5} pts`;
                    break;
                case 'rotations':
                    if (game.scoreData.totalMakes !== undefined) {
                        const gamePct = game.scoreData.totalAttempts > 0 ? 
                            (game.scoreData.totalMakes / game.scoreData.totalAttempts * 100).toFixed(1) : 0;
                        gameTypeStats = `<span class="stat-pill makes-stat">🎯 ${game.scoreData.totalMakes}/${game.scoreData.totalAttempts}</span>
                                        <span class="stat-pill accuracy-stat">${gamePct}%</span>`;
                        scoringExplanation = 'Session-style scoring based on makes, distance, and accuracy';
                    }
                    break;
                default:
                    gameTypeStats = '';
                    scoringExplanation = `Score bonus: ${game.score} × 0.1 = ${Math.round(game.score * 0.1)} pts`;
            }
        }

        return `
            <div class="session-item game-item activity-card-enhanced ${needsAccept ? 'pending-session' : ''}">
                <div class="session-header">
                    <div>
                        <span class="session-date">${date}</span>
                        <span class="session-time">${time}</span>
                        <span class="game-tag">🎮 ${game.gameName}</span>
                        ${weatherDisplay}
                        ${loggedByOther ? `<span class="logged-by-badge">📝 Logged by ${game.loggedByName || 'Another user'}</span>` : ''}
                        ${needsAccept ? `<span class="pending-badge">⏳ Pending</span>` : ''}
                    </div>
                    <div class="session-actions">
                        ${needsAccept ? `
                            <button class="btn btn-success btn-small accept-game-btn" data-game-id="${game.id}">
                                ✓ Accept
                            </button>
                            <button class="btn btn-danger btn-small reject-game-btn" data-game-id="${game.id}">
                                ✕ Reject
                            </button>
                        ` : `
                            <span class="session-points">${game.points || 0} pts</span>
                            <button class="btn-edit-game" data-game-id="${game.id}" title="Edit game">
                                ✏️
                            </button>
                            <button class="btn-delete-game" data-game-id="${game.id}" title="Delete game">
                                🗑️
                            </button>
                        `}
                    </div>
                </div>
                
                <!-- Main Stats Row -->
                <div class="session-stats">
                    <span class="stat-pill score-stat">📊 Score: ${game.score}</span>
                    ${game.timeInMinutes || game.duration ? `<span class="stat-pill time-stat">⏱️ ${game.timeInMinutes || game.duration} min</span>` : ''}
                    ${isMultiplayer ? `<span class="stat-pill players-stat">👥 ${playerCount} players</span>` : ''}
                    ${gameTypeStats}
                </div>
                
                <!-- Performance Badges -->
                ${(achievedGoal || isHighScore || isMultiplayer) ? `
                    <div class="performance-badges">
                        ${achievedGoal ? '<span class="perf-badge goal">🎯 Goal Achieved!</span>' : ''}
                        ${isHighScore ? '<span class="perf-badge high-score">⭐ High Score</span>' : ''}
                        ${isMultiplayer ? '<span class="perf-badge multiplayer">🤝 Multiplayer</span>' : ''}
                    </div>
                ` : ''}
                
                <!-- Scoring Breakdown (collapsible) -->
                <details class="scoring-breakdown">
                    <summary class="breakdown-toggle">
                        <span>📊 Scoring Breakdown</span>
                        <span class="toggle-icon">▼</span>
                    </summary>
                    <div class="breakdown-content">
                        <div class="breakdown-grid">
                            <div class="breakdown-item">
                                <span class="breakdown-label">Base Points</span>
                                <span class="breakdown-value">${basePoints}</span>
                            </div>
                            <div class="breakdown-item">
                                <span class="breakdown-label">Players</span>
                                <span class="breakdown-value">${playerCount} × 50</span>
                            </div>
                            ${bonusPoints > 0 ? `
                                <div class="breakdown-item bonus">
                                    <span class="breakdown-label">Bonus</span>
                                    <span class="breakdown-value">+${bonusPoints}</span>
                                </div>
                            ` : ''}
                        </div>
                        ${scoringExplanation ? `
                            <div class="scoring-explanation">
                                <small>${scoringExplanation}</small>
                            </div>
                        ` : ''}
                        <div class="breakdown-formula">
                            <code>${basePoints} base ${bonusPoints > 0 ? `+ ${bonusPoints} bonus` : ''} = <strong>${game.points || 0} pts</strong></code>
                        </div>
                    </div>
                </details>
            </div>
        `;
    }

    renderSessionItem(session) {
        console.log('🖼️ Rendering session:', {
            id: session.id,
            hasWeather: !!session.weather,
            weather: session.weather
        });

        const dateObj = new Date(session.timestamp || session.date);
        const date = dateObj.toLocaleDateString();
        const time = session.timestamp ? dateObj.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
        const routineTag = session.routineName ? `<span class="routine-tag">📋 ${session.routineName}</span>` : '';

        // Weather display
        let weatherDisplay = '';
        if (session.weather) {
            const emoji = this.getWeatherEmoji(session.weather);
            weatherDisplay = `<span class="weather-tag" title="${session.weather.description}">${emoji} ${session.weather.temperature}°F</span>`;
        } else {
        }

        // Disc display
        const discDisplay = session.disc ? `<span class="session-disc-tag">🥏 ${session.disc}</span>` : '';

        // Notes display (truncated)
        const notesDisplay = session.notes ?
            `<span class="session-note-tag" title="${session.notes}">📝 ${session.notes.length > 30 ? session.notes.substring(0, 30) + '...' : session.notes}</span>` : '';

        // Check if logged by someone else
        const currentUserId = userManager.getCurrentUser()?.id;
        const loggedByOther = session.loggedBy && session.loggedBy !== currentUserId;
        const needsAccept = session.pending && loggedByOther;

        // Calculate scoring breakdown
        const percentage = session.percentage || (session.makes / session.attempts * 100);
        const distanceMultiplier = (session.distance / 10).toFixed(2);
        const accuracyMultiplier = (percentage / 100).toFixed(2);
        const baseCalc = session.makes * parseFloat(distanceMultiplier) * parseFloat(accuracyMultiplier) * 10;
        
        // Performance indicators
        const isHighAccuracy = percentage >= 80;
        const isPerfect = percentage >= 100;
        const isLongDistance = session.distance >= 25;
        const isHighVolume = session.attempts >= 50;
        
        // Calculate putts per minute if duration available
        const puttsPerMin = session.duration ? (session.attempts / session.duration).toFixed(1) : null;

        return `
            <div class="session-item activity-card-enhanced ${needsAccept ? 'pending-session' : ''}" data-session-id="${session.id}">
                <div class="session-header">
                    <div>
                        <span class="session-date">${date}</span>
                        ${time ? `<span class="session-time">${time}</span>` : ''}
                        ${routineTag}
                        ${weatherDisplay}
                        ${loggedByOther ? `<span class="logged-by-badge">📝 Logged by ${session.loggedByName || 'Another user'}</span>` : ''}
                        ${needsAccept ? `<span class="pending-badge">⏳ Pending</span>` : ''}
                    </div>
                    <div class="session-actions">
                        ${needsAccept ? `
                            <button class="btn btn-success btn-small accept-session-btn" data-session-id="${session.id}">
                                ✓ Accept
                            </button>
                            <button class="btn btn-danger btn-small reject-session-btn" data-session-id="${session.id}">
                                ✕ Reject
                            </button>
                        ` : `
                            <span class="session-points">${session.points || 0} pts</span>
                            <button class="btn-edit-session" data-session-id="${session.id}" title="Edit session">
                                ✏️
                            </button>
                            <button class="btn-delete-session" data-session-id="${session.id}" title="Delete session">
                                🗑️
                            </button>
                        `}
                    </div>
                </div>
                
                <!-- Main Stats Row -->
                <div class="session-stats">
                    <span class="stat-pill distance-stat">📏 ${session.distance}ft</span>
                    <span class="stat-pill makes-stat">🎯 ${session.makes}/${session.attempts}</span>
                    <span class="stat-pill accuracy-stat ${isPerfect ? 'perfect' : isHighAccuracy ? 'high' : ''}">${percentage.toFixed(1)}%</span>
                    ${session.duration ? `<span class="stat-pill time-stat">⏱️ ${session.duration} min</span>` : ''}
                </div>
                
                <!-- Performance Badges -->
                ${(isPerfect || isHighAccuracy || isLongDistance || isHighVolume) ? `
                    <div class="performance-badges">
                        ${isPerfect ? '<span class="perf-badge perfect">💯 Perfect!</span>' : ''}
                        ${!isPerfect && isHighAccuracy ? '<span class="perf-badge accuracy">🎯 High Accuracy</span>' : ''}
                        ${isLongDistance ? '<span class="perf-badge distance">🏹 Long Range</span>' : ''}
                        ${isHighVolume ? '<span class="perf-badge volume">💪 High Volume</span>' : ''}
                    </div>
                ` : ''}
                
                <!-- Scoring Breakdown (collapsible) -->
                <details class="scoring-breakdown">
                    <summary class="breakdown-toggle">
                        <span>📊 Scoring Breakdown</span>
                        <span class="toggle-icon">▼</span>
                    </summary>
                    <div class="breakdown-content">
                        <div class="breakdown-grid">
                            <div class="breakdown-item">
                                <span class="breakdown-label">Makes</span>
                                <span class="breakdown-value">${session.makes}</span>
                            </div>
                            <div class="breakdown-item">
                                <span class="breakdown-label">Distance ×</span>
                                <span class="breakdown-value">${distanceMultiplier}</span>
                            </div>
                            <div class="breakdown-item">
                                <span class="breakdown-label">Accuracy ×</span>
                                <span class="breakdown-value">${accuracyMultiplier}</span>
                            </div>
                            <div class="breakdown-item">
                                <span class="breakdown-label">Base ×</span>
                                <span class="breakdown-value">10</span>
                            </div>
                        </div>
                        <div class="breakdown-formula">
                            <code>${session.makes} × ${distanceMultiplier} × ${accuracyMultiplier} × 10 = <strong>${session.points || Math.round(baseCalc)} pts</strong></code>
                        </div>
                        ${puttsPerMin ? `
                            <div class="extra-stats">
                                <span class="extra-stat">⚡ ${puttsPerMin} putts/min</span>
                            </div>
                        ` : ''}
                    </div>
                </details>
                
                ${(discDisplay || notesDisplay) ? `
                    <div class="session-meta">
                        ${discDisplay}
                        ${notesDisplay}
                    </div>
                ` : ''}
            </div>
        `;
    }

    /**
     * Get weather emoji based on conditions
     */
    getWeatherEmoji(weather) {
        if (!weather || !weather.main) return '🌡️';

        const main = weather.main.toLowerCase();

        if (main.includes('clear')) return '☀️';
        if (main.includes('cloud')) return '☁️';
        if (main.includes('rain')) return '🌧️';
        if (main.includes('drizzle')) return '🌦️';
        if (main.includes('thunder')) return '⛈️';
        if (main.includes('snow')) return '❄️';
        if (main.includes('mist') || main.includes('fog')) return '🌫️';
        if (main.includes('wind')) return '💨';

        return '🌤️';
    }

    /**
     * Get ordinal suffix for a number (1st, 2nd, 3rd, 4th, etc.)
     */
    getOrdinal(num) {
        const j = num % 10;
        const k = num % 100;
        if (j === 1 && k !== 11) return num + 'st';
        if (j === 2 && k !== 12) return num + 'nd';
        if (j === 3 && k !== 13) return num + 'rd';
        return num + 'th';
    }

    /**
     * Load friends (simplified - just uses the working friends loading)
     */
    /**
     * Format a countdown timer string from a target date
     * Returns "Xd Xh" if > 1 day, "Xh Xm" if > 1 hour, "Xm" if less
     */
    formatCountdown(targetDate) {
        const now = new Date();
        const target = new Date(targetDate);
        const diff = target - now;
        
        if (diff <= 0) return 'Ended';
        
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        
        if (days > 0) {
            return `${days}d ${hours}h`;
        } else if (hours > 0) {
            return `${hours}h ${minutes}m`;
        } else {
            return `${minutes}m`;
        }
    }

    /**
     * Get midnight tonight in local time for daily challenge countdown
     */
    getMidnightTonight() {
        const now = new Date();
        const midnight = new Date(now);
        midnight.setHours(24, 0, 0, 0);
        return midnight;
    }

    /**
     * Start the challenge countdown timer interval
     */
    startChallengeCountdownTimer() {
        // Clear any existing timer
        if (this._challengeCountdownInterval) {
            clearInterval(this._challengeCountdownInterval);
        }
        
        // Update countdown elements every 60 seconds
        this._challengeCountdownInterval = setInterval(() => {
            const countdownElements = document.querySelectorAll('[data-countdown-target]');
            countdownElements.forEach(el => {
                const target = el.getAttribute('data-countdown-target');
                if (target === 'midnight') {
                    el.textContent = `⏱️ ${this.formatCountdown(this.getMidnightTonight())}`;
                } else {
                    const formatted = this.formatCountdown(target);
                    el.textContent = `⏱️ ${formatted}`;
                    // If expired, trigger a reload
                    if (formatted === 'Ended' && !el.dataset.expiredHandled) {
                        el.dataset.expiredHandled = 'true';
                        this.loadSocialData().then(() => this.render());
                    }
                }
            });
        }, 60000); // Every minute
    }

    /**
     * Check for and auto-complete any expired challenges on load
     */
    async checkExpiredChallenges(friendChallenges, h2hChallenges, user) {
        const now = new Date();
        let anyCompleted = false;

        // Check friend challenges
        const activeFriend = (friendChallenges || []).filter(c => c.status === 'active');
        for (const challenge of activeFriend) {
            const expiresAt = new Date(challenge.expiresAt || challenge.endTime);
            if (!isNaN(expiresAt.getTime()) && now >= expiresAt) {
                console.log(`⏰ Auto-completing expired friend challenge: ${challenge.id}`);
                try {
                    const result = await storageManager.completeFriendChallenge(challenge.id);
                    if (result && !result.alreadyCompleted) {
                        anyCompleted = true;
                        this.showToast({ 
                            title: `Challenge ended! ${result.isDraw ? "It's a draw!" : `Winner: ${result.winnerId === user.id ? 'You!' : (challenge.fromUserId === result.winnerId ? challenge.fromDisplayName : challenge.toDisplayName)}`}`, 
                            type: 'info' 
                        });
                    }
                } catch (error) {
                    console.error('Error auto-completing friend challenge:', error);
                }
            }
        }

        // Check H2H challenges
        const activeH2H = (h2hChallenges || []).filter(c => c.status === 'active');
        for (const challenge of activeH2H) {
            const expiresAt = new Date(challenge.expiresAt || challenge.endTime);
            if (!isNaN(expiresAt.getTime()) && now >= expiresAt) {
                console.log(`⏰ Auto-completing expired H2H challenge: ${challenge.id}`);
                try {
                    const result = await storageManager.completeH2HChallenge(challenge.id);
                    if (result && !result.alreadyCompleted) {
                        anyCompleted = true;
                        this.showToast({ 
                            title: `H2H Challenge ended! ${result.isDraw ? "It's a draw!" : `Winner: ${result.winnerId === user.id ? 'You!' : (challenge.fromUserId === result.winnerId ? challenge.fromDisplayName : challenge.toDisplayName)}`}`, 
                            type: 'info' 
                        });
                    }
                } catch (error) {
                    console.error('Error auto-completing H2H challenge:', error);
                }
            }
        }

        // Reload if any completed
        if (anyCompleted) {
            const updatedChallenges = await storageManager.getChallenges(user.id).catch(() => []);
            this.state.challenges = updatedChallenges;
            this.state.activeChallenges = updatedChallenges.filter(c => c.status === 'active' || c.status === 'pending');
            
            const updatedH2H = await storageManager.getHeadToHeadChallenges(user.id).catch(() => []);
            this.state.h2hChallenges = updatedH2H;
        }
    }

    async loadSocialData() {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;

            // Load friends, friend requests, activity feed, and H2H challenges
            const [friends, friendRequests, sentRequests, activityFeed, h2hChallenges] = await Promise.all([
                storageManager.getFriends(user.id).catch(() => []),
                storageManager.getFriendRequests(user.id).catch(() => []),
                storageManager.getSentFriendRequests(user.id).catch(() => []),
                storageManager.getFriendActivity(user.id, 20).catch(() => []),
                storageManager.getHeadToHeadChallenges(user.id).catch(() => [])
            ]);

            this.state.friends = friends;
            this.state.pendingFriendRequests = friendRequests;
            this.state.sentFriendRequests = sentRequests;
            this.state.activityFeed = activityFeed;
            this.state.h2hChallenges = h2hChallenges;
            this.state.allNotifications = [];
            this.state.unreadNotifications = [];
            this.state.friendActivity = activityFeed;

            // Load challenges where user is sender or receiver
            const challenges = await storageManager.getChallenges(user.id).catch(() => []);
            this.state.challenges = challenges;
            this.state.activeChallenges = challenges.filter(c => c.status === 'active' || c.status === 'pending');

            // Auto-complete any expired challenges
            await this.checkExpiredChallenges(challenges, h2hChallenges, user);

            // Add pending H2H challenges to notifications
            const pendingH2H = h2hChallenges.filter(c => c.status === 'pending' && c.toUserId === user.id);
            pendingH2H.forEach(c => {
                this.state.allNotifications.push({
                    id: `h2h_${c.id}`,
                    type: 'h2h_challenge',
                    icon: '⚔️',
                    text: `${c.fromDisplayName} challenged you to a head-to-head!`,
                    time: this.getTimeAgo(c.createdAt),
                    timestamp: c.createdAt,
                    read: false,
                    challengeId: c.id
                });
            });

            // Add pending challenges to notifications
            const pendingChallenges = challenges.filter(c => c.status === 'pending' && c.toUserId === user.id);
            pendingChallenges.forEach(c => {
                this.state.allNotifications.push({
                    id: `challenge_${c.id}`,
                    type: 'challenge',
                    icon: '⚔️',
                    text: `${c.fromDisplayName} challenged you: ${c.description}`,
                    time: this.getTimeAgo(c.createdAt),
                    timestamp: c.createdAt,
                    read: false,
                    challengeId: c.id
                });
            });

            // Add pending friend requests to notifications
            friendRequests.forEach(req => {
                this.state.allNotifications.push({
                    id: `friend_request_${req.id}`,
                    type: 'friend_request',
                    icon: '👥',
                    text: `${req.fromDisplayName} wants to be your friend!`,
                    time: this.getTimeAgo(req.sentAt),
                    timestamp: req.sentAt,
                    read: false,
                    fromUserId: req.fromUserId
                });
            });

            this.state.unreadNotifications = this.state.allNotifications.filter(n => !n.read);

            console.log('✅ Social data loaded:', {
                friends: this.state.friends.length,
                friendRequests: this.state.pendingFriendRequests.length,
                challenges: this.state.challenges.length,
                activityFeed: this.state.activityFeed.length,
                h2hChallenges: this.state.h2hChallenges.length
            });
        } catch (error) {
            console.error('Error loading social data:', error);
        }
    }

    /**
     * Check if user is "online" (active in last 5 mins)
     */
    isUserOnline(lastActive) {
        if (!lastActive) return false;
        const fiveMinutes = 5 * 60 * 1000;
        return (Date.now() - new Date(lastActive).getTime()) < fiveMinutes;
    }

    /**
     * Search for a friend by name/email
     */
    async searchForFriend(query) {
        if (!query || query.trim().length < 2) {
            this.showToast('Please enter at least 2 characters', 'warning');
            return;
        }

        try {
            const searchLower = query.toLowerCase().trim();
            const currentUser = userManager.getCurrentUser();

            // Filter leaderboard for matches, excluding self and existing friends
            const friendIds = this.state.friends.map(f => f.id);
            const results = this.state.leaderboard.filter(player =>
                player.id !== currentUser.id &&
                !friendIds.includes(player.id) &&
                (player.displayName?.toLowerCase().includes(searchLower) ||
                 player.email?.toLowerCase().includes(searchLower))
            );

            if (results.length === 0) {
                this.showToast('No players found', 'info');
                this.state.friendSearchResults = [];
            } else {
                this.state.friendSearchResults = results.slice(0, 5);
                this.showToast(`Found ${results.length} player(s)`, 'success');
            }
            this.render();
        } catch (error) {
            console.error('Friend search error:', error);
            this.showToast('Search failed', 'error');
        }
    }

    /**
     * Send a friend request
     */
    async sendFriendRequest(toUserId) {
        try {
            const user = userManager.getCurrentUser();
            await storageManager.sendFriendRequest(user.id, toUserId);
            this.showToast('Friend request sent!', 'success');
            this.state.friendSearchResults = [];
            this.render();
        } catch (error) {
            console.error('Send friend request error:', error);
            this.showToast('Failed to send request', 'error');
        }
    }

    /**
     * Accept a friend request
     */
    async acceptFriendRequest(friendId) {
        try {
            const user = userManager.getCurrentUser();
            await storageManager.acceptFriendRequest(user.id, friendId);

            // Update local state
            const request = this.state.pendingFriendRequests.find(r =>
                (r.fromUserId === friendId) || (r.id === friendId)
            );
            if (request) {
                this.state.pendingFriendRequests = this.state.pendingFriendRequests.filter(r =>
                    (r.fromUserId !== friendId) && (r.id !== friendId)
                );

                // Add to friends list
                this.state.friends.push({
                    id: friendId,
                    displayName: request.fromDisplayName,
                    profilePictureURL: request.fromProfilePicture,
                    totalPoints: request.fromTotalPoints || 0
                });
            }

            this.showToast({
                title: `You are now friends with ${request?.fromDisplayName || 'them'}!`,
                type: 'success'
            });

            // Reload social data
            await this.loadSocialData();
            this.render();
        } catch (error) {
            console.error('Accept friend error:', error);
            this.showToast({ title: 'Failed to accept friend request', type: 'error' });
        }
    }

    /**
     * Decline a friend request
     */
    async declineFriendRequest(friendId) {
        try {
            const user = userManager.getCurrentUser();
            await storageManager.declineFriendRequest(user.id, friendId);

            this.state.pendingFriendRequests = this.state.pendingFriendRequests.filter(r =>
                (r.fromUserId !== friendId) && (r.id !== friendId)
            );

            this.showToast({ title: 'Friend request declined', type: 'info' });
            this.render();
        } catch (error) {
            console.error('Decline friend error:', error);
            this.showToast({ title: 'Failed to decline request', type: 'error' });
        }
    }

    /**
     * Handle add friend from slide-out panel — sends a friend REQUEST (approval required)
     */
    async handleAddFriendFromPanel(friendId) {
        try {
            const currentUser = userManager.getCurrentUser();
            await storageManager.sendFriendRequest(currentUser.id, friendId);

            // Track outgoing request in state so UI shows "Pending"
            if (!this.state.sentFriendRequests.find(r => r.toUserId === friendId)) {
                this.state.sentFriendRequests.push({ toUserId: friendId, status: 'pending' });
            }

            // Clear search results
            this.state.friendSearchResults = [];

            this.showToast({ title: 'Friend request sent!', type: 'success' });
            this.render();

        } catch (error) {
            console.error('Error sending friend request:', error);
            this.showToast({ title: 'Failed to send request', type: 'error' });
        }
    }

    /**
     * Ask the user to confirm an action with the app's own dialog.
     * (window.confirm() is blocked in embedded browsers and unreliable in the Android wrapper.)
     * @returns {Promise<boolean>}
     */
    confirmAction(message, { title = 'Please confirm', confirmText = 'Confirm', type = 'danger' } = {}) {
        return showConfirmModal({ title, message, type, confirmText, cancelText: 'Cancel' });
    }

    /**
     * Remove a friend
     */
    async removeFriend(friendId) {
        try {
            if (!friendId) return;
            const friend = this.state.friends.find(f => f.id === friendId);
            // In-app dialog: window.confirm() is blocked in embedded browsers and unreliable in the Android wrapper
            const confirmed = await showConfirmModal({
                title: 'Remove friend',
                message: `Remove ${friend?.displayName || 'this friend'} from your friends? They will no longer be able to log activity for you.`,
                type: 'danger',
                confirmText: 'Remove',
                cancelText: 'Cancel'
            });
            if (!confirmed) return;

            const user = userManager.getCurrentUser();
            await storageManager.removeFriend(user.id, friendId);

            this.state.friends = this.state.friends.filter(f => f.id !== friendId);
            this.showToast('Friend removed', 'info');
            this.render();
        } catch (error) {
            console.error('Remove friend error:', error);
            this.showToast('Failed to remove friend', 'error');
        }
    }

    async transferCaptain(newCaptainId) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.transferCaptain(user.id, newCaptainId);
            if (result?.error) { this.showCustomAlert(result.error, 'error'); return; }
            if (result?.success) {
                this.state.userTeam = await teamsLeaguesManager.getUserTeam(user.id);
                this.showCustomAlert('Captain role transferred! 👑', 'success');
                this.render();
            }
        } catch (error) {
            console.error('Transfer captain error:', error);
            this.showCustomAlert('Failed to transfer captain: ' + error.message, 'error');
        }
    }

    async claimSeasonReward(level) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.claimSeasonReward(user.id, level);
            if (result?.error) { this.showCustomAlert(result.error, 'warning'); return; }
            if (result?.success) {
                this.showCustomAlert(`Reward claimed: ${result.reward.name}! 🎁`, 'success');
                this.state.seasonProgress = await teamsLeaguesManager.getSeasonProgress(user.id);
                if (result.reward.type === 'points') await userManager.reloadCurrentUser();
                this.render();
            }
        } catch (error) {
            console.error('Claim reward error:', error);
            this.showCustomAlert('Failed to claim reward: ' + error.message, 'error');
        }
    }

    async awardSeasonXp(xpType) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.addSeasonXp(user.id, xpType);
            if (result?.leveledUp) this.showCustomAlert(`🎉 Level Up! You're now level ${result.level}!`, 'success');
            if (result) {
                this.state.seasonProgress = await teamsLeaguesManager.getSeasonProgress(user.id);
                user.seasonXp = this.state.seasonProgress?.xp || 0;
            }
        } catch (error) {
            console.error('Award season XP error:', error);
        }
    }

    // ==================== END PHASE 5 METHODS ====================

    /**
     * Award Season XP to any user by ID (used in group/multiplayer sessions).
     * teamsLeaguesManager.addSeasonXp already accepts any userId — this is just
     * a thin wrapper that mirrors awardSeasonXp() without touching currentUser.
     * @param {string} userId - Target user ID
     * @param {string} xpType - XP type key (e.g. 'practiceSession')
     */
    async awardSeasonXpForUser(userId, xpType) {
        try {
            await teamsLeaguesManager.addSeasonXp(userId, xpType);
        } catch (error) {
            console.error(`Award season XP for user ${userId} error:`, error);
        }
    }

    /**
     * Open challenge modal for a friend     */
    openChallengeModal(friendId) {
        const friend = this.state.friends.find(f => f.id === friendId) ||
                       this.state.leaderboard.find(p => p.id === friendId);
        if (friend) {
            this.state.challengeTarget = friend;
            this.state.showChallengeModal = true;
            this.state.showFriendsPanel = false; // Close friends panel
            this.state.challengeType = 'accuracy';
            this.state.challengeDuration = 7;
            this.state.challengeWager = 100;
            this.render();
        }
    }

    /**
     * View friend's stats - navigate to stats view with friend selected
     */
    viewFriendStats(friendId) {
        const friend = this.state.friends.find(f => f.id === friendId) ||
                       this.state.leaderboard.find(p => p.id === friendId);
        if (friend) {
            // Close the panel
            this.state.showFriendsPanel = false;

            // Set the searched player and navigate to stats
            this.state.searchedPlayer = friendId;
            this.state.currentView = 'stats';

            this.showToast({ title: `Viewing ${friend.displayName}'s stats`, type: 'info' });
            this.render();
        }
    }

    /**
     * Calculate practice streaks from all activities (sessions, routines, games)
     * Uses LOCAL dates to avoid UTC timezone issues
     * @param {Array} activities - Array of activity objects with date/timestamp fields
     * @returns {Object} { current, longest }
     */
    calculateStreaksFromActivities(activities) {
        if (!activities || activities.length === 0) {
            return { current: 0, longest: 0 };
        }

        // Get unique practice days from all activities (using LOCAL dates)
        const practiceDays = new Set();
        activities.forEach(activity => {
            const date = activity.date || activity.timestamp || activity.endTime || activity.startTime;
            if (date) {
                // Use getLocalDateString to avoid UTC conversion issues
                const day = getLocalDateString(date);
                practiceDays.add(day);
            }
        });

        // Sort days
        const sortedDays = Array.from(practiceDays).sort();
        if (sortedDays.length === 0) {
            return { current: 0, longest: 0 };
        }

        // Calculate streaks using LOCAL dates
        let currentStreak = 0;
        let longestStreak = 0;
        let tempStreak = 1;

        // Use local date functions for today/yesterday comparison
        const today = getLocalDateString();
        const yesterday = getYesterdayLocalDateString();
        const lastPracticeDay = sortedDays[sortedDays.length - 1];

        // Check if current streak is active (practiced today or yesterday)
        const streakActive = lastPracticeDay === today || lastPracticeDay === yesterday;

        // Calculate longest streak and current if active
        for (let i = 1; i < sortedDays.length; i++) {
            const prevDate = new Date(sortedDays[i - 1] + 'T12:00:00'); // Use noon to avoid DST issues
            const currDate = new Date(sortedDays[i] + 'T12:00:00');
            const diffDays = Math.round((currDate - prevDate) / (1000 * 60 * 60 * 24));

            if (diffDays === 1) {
                tempStreak++;
            } else {
                longestStreak = Math.max(longestStreak, tempStreak);
                tempStreak = 1;
            }
        }
        longestStreak = Math.max(longestStreak, tempStreak);

        // Current streak is the streak ending at the last practice day (if active)
        if (streakActive) {
            currentStreak = tempStreak;
        }

        return { current: currentStreak, longest: longestStreak };
    }

    /**
     * Show friend comparison modal
     */
    async showFriendComparison(friendId) {
        const friend = this.state.friends.find(f => f.id === friendId) ||
                       this.state.leaderboard.find(p => p.id === friendId);
        
        if (!friend) {
            this.showToast({ title: 'Friend not found', type: 'error' });
            return;
        }

        // Show loading
        this.showToast({ title: `Loading ${friend.displayName}'s stats...`, type: 'info' });

        const user = userManager.getCurrentUser();
        
        // Build user stats from current user and sessions
        const sessions = userManager.sessions || [];
        let userTotalMakes = 0, userTotalAttempts = 0;
        sessions.forEach(s => {
            userTotalMakes += parseInt(s.makes) || 0;
            userTotalAttempts += parseInt(s.attempts) || parseInt(s.putts) || 0;
        });
        
        const userStats = {
            totalPoints: user.totalPoints || 0,
            totalSessions: user.totalSessions || sessions.length || 0,
            totalActivities: user.totalActivities || sessions.length || 0,
            accuracy: userTotalAttempts > 0 ? Math.round((userTotalMakes / userTotalAttempts) * 100 * 10) / 10 : 0,
            currentStreak: user.currentStreak || 0,
            longestStreak: user.longestStreak || 0,
            seasonXp: user.seasonXp || 0
        };

        // Get friend's detailed stats from Firestore user document
        let friendStats = {};
        let friendData = friend; // Start with what we have from state
        
        try {
            // Fetch friend's full user document for accurate stats
            const fetchedFriend = await storageManager.getUser(friendId);
            if (fetchedFriend) {
                friendData = { ...friend, ...fetchedFriend };
                console.log('📊 Fetched friend data:', friendData);
            }
        } catch (error) {
            console.warn('Could not fetch friend user document:', error);
        }

        // Calculate accuracy from stored totals
        const friendTotalMakes = friendData.totalMakes || 0;
        const friendTotalAttempts = friendData.totalPutts || friendData.totalAttempts || 0;
        const friendAccuracy = friendTotalAttempts > 0 
            ? Math.round((friendTotalMakes / friendTotalAttempts) * 100 * 10) / 10 
            : 0;

        friendStats = {
            totalPoints: friendData.totalPoints || 0,
            totalSessions: friendData.totalSessions || 0,
            totalMakes: friendTotalMakes,
            totalAttempts: friendTotalAttempts,
            accuracy: friendAccuracy,
            currentStreak: friendData.currentStreak || 0,
            longestStreak: friendData.longestStreak || 0,
            seasonXp: friendData.seasonXp || 0,
            byDistance: {}
        };

        // Try to get friend's sessions, routines, and games for full stats
        let allFriendActivities = [];
        
        try {
            const friendSessions = await storageManager.getUserSessions(friendId);
            if (friendSessions && friendSessions.length > 0) {
                console.log(`📊 Fetched ${friendSessions.length} sessions for friend`);
                allFriendActivities.push(...friendSessions);
                
                // Calculate distance breakdown
                const friendByDistance = {};
                let recalcMakes = 0, recalcAttempts = 0;
                
                friendSessions.forEach(session => {
                    const dist = parseInt(session.distance);
                    const makes = parseInt(session.makes) || 0;
                    const attempts = parseInt(session.attempts) || parseInt(session.putts) || 0;
                    
                    recalcMakes += makes;
                    recalcAttempts += attempts;
                    
                    if (!isNaN(dist) && attempts > 0) {
                        if (!friendByDistance[dist]) {
                            friendByDistance[dist] = { makes: 0, attempts: 0 };
                        }
                        friendByDistance[dist].makes += makes;
                        friendByDistance[dist].attempts += attempts;
                    }
                });
                
                friendStats.byDistance = friendByDistance;
                
                // Recalculate accuracy from sessions if we got them
                if (recalcAttempts > 0) {
                    friendStats.accuracy = Math.round((recalcMakes / recalcAttempts) * 100 * 10) / 10;
                    friendStats.totalMakes = recalcMakes;
                    friendStats.totalAttempts = recalcAttempts;
                }
                
                // Update session count
                friendStats.totalSessions = friendSessions.length;
            }
        } catch (error) {
            console.warn('Could not fetch friend sessions:', error);
        }

        // Fetch routines
        try {
            const friendRoutines = await storageManager.getRoutineCompletions(friendId);
            if (friendRoutines && friendRoutines.length > 0) {
                console.log(`📊 Fetched ${friendRoutines.length} routines for friend`);
                allFriendActivities.push(...friendRoutines);
            }
        } catch (error) {
            console.warn('Could not fetch friend routines:', error);
        }

        // Fetch games
        try {
            const friendGames = await storageManager.getGameCompletions(friendId);
            if (friendGames && friendGames.length > 0) {
                console.log(`📊 Fetched ${friendGames.length} games for friend`);
                allFriendActivities.push(...friendGames);
            }
        } catch (error) {
            console.warn('Could not fetch friend games:', error);
        }

        // Calculate streak from ALL activities (sessions + routines + games)
        if (allFriendActivities.length > 0) {
            const streaks = this.calculateStreaksFromActivities(allFriendActivities);
            friendStats.currentStreak = streaks.current;
            friendStats.longestStreak = streaks.longest;
            // Update total activities count
            friendStats.totalActivities = allFriendActivities.length;
        } else {
            friendStats.totalActivities = friendStats.totalSessions || 0;
        }

        // Calculate user's accuracy by distance
        const userByDistance = {};
        (userManager.sessions || []).forEach(session => {
            const dist = parseInt(session.distance);
            const makes = parseInt(session.makes) || 0;
            const attempts = parseInt(session.attempts) || parseInt(session.putts) || 0;
            if (!isNaN(dist) && attempts > 0) {
                if (!userByDistance[dist]) {
                    userByDistance[dist] = { makes: 0, attempts: 0 };
                }
                userByDistance[dist].makes += makes;
                userByDistance[dist].attempts += attempts;
            }
        });

        // Show comparison modal
        this.renderFriendComparisonModal(user, userStats, userByDistance, friend, friendStats);
    }

    /**
     * Render friend comparison modal
     */
    renderFriendComparisonModal(user, userStats, userByDistance, friend, friendStats) {
        // Remove existing modal
        const existingModal = document.getElementById('friendComparisonModal');
        if (existingModal) existingModal.remove();

        // Compare stats helper
        const compareValue = (userVal, friendVal, higherBetter = true) => {
            if (userVal === friendVal) return 'tie';
            if (higherBetter) return userVal > friendVal ? 'win' : 'lose';
            return userVal < friendVal ? 'win' : 'lose';
        };

        // Tracked distances for comparison
        const trackedDistances = [10, 15, 20, 25, 30, 33, 40, 50];

        // Build distance comparison rows
        const distanceRows = trackedDistances.map(dist => {
            const userData = userByDistance[dist];
            const friendData = friendStats.byDistance[dist];
            
            const userAcc = userData && userData.attempts >= 5 
                ? Math.round((userData.makes / userData.attempts) * 100) 
                : null;
            const friendAcc = friendData && friendData.attempts >= 5 
                ? Math.round((friendData.makes / friendData.attempts) * 100) 
                : null;

            let result = 'tie';
            if (userAcc !== null && friendAcc !== null) {
                result = userAcc > friendAcc ? 'win' : (userAcc < friendAcc ? 'lose' : 'tie');
            } else if (userAcc !== null) {
                result = 'win';
            } else if (friendAcc !== null) {
                result = 'lose';
            }

            return `
                <div class="comparison-distance-row">
                    <div class="comparison-distance">${dist}ft</div>
                    <div class="comparison-value ${result === 'win' ? 'winner' : ''}">${userAcc !== null ? `${userAcc}%` : '—'}</div>
                    <div class="comparison-vs">${result === 'tie' ? '=' : (result === 'win' ? '>' : '<')}</div>
                    <div class="comparison-value ${result === 'lose' ? 'winner' : ''}">${friendAcc !== null ? `${friendAcc}%` : '—'}</div>
                </div>
            `;
        }).join('');

        // Count wins
        let userWins = 0, friendWins = 0;
        
        // Format stat value for display
        const formatStat = (val, isPoints = false) => {
            if (val === null || val === undefined) return '—';
            if (isPoints) return val.toLocaleString();
            return val;
        };
        
        const statComparisons = [
            { label: 'Points', user: userStats.totalPoints || 0, friend: friendStats.totalPoints || 0, higherBetter: true, isPoints: true },
            { label: 'Accuracy', user: userStats.accuracy || 0, friend: friendStats.accuracy || 0, higherBetter: true, suffix: '%' },
            { label: 'Activities', user: userStats.totalActivities || userStats.totalSessions || 0, friend: friendStats.totalActivities || friendStats.totalSessions || 0, higherBetter: true },
            { label: 'Streak', user: userStats.currentStreak || 0, friend: friendStats.currentStreak || 0, higherBetter: true, suffix: ' days' },
            { label: 'Season XP', user: userStats.seasonXp || 0, friend: friendStats.seasonXp || 0, higherBetter: true, isPoints: true }
        ];

        statComparisons.forEach(stat => {
            const result = compareValue(stat.user, stat.friend, stat.higherBetter);
            if (result === 'win') userWins++;
            else if (result === 'lose') friendWins++;
        });

        const modalHtml = `
            <div class="modal-overlay" id="friendComparisonModal">
                <div class="modal comparison-modal">
                    <div class="modal-header comparison-header">
                        <h2>⚖️ Head to Head</h2>
                        <button class="modal-close" id="closeComparisonModal">&times;</button>
                    </div>
                    <div class="modal-body">
                        <!-- Players Header -->
                        <div class="comparison-players">
                            <div class="comparison-player you">
                                <div class="comparison-avatar">
                                    ${user.profilePictureURL 
                                        ? `<img src="${user.profilePictureURL}" alt="${user.displayName}">`
                                        : `<div class="avatar-placeholder">${(user.displayName || 'U')[0].toUpperCase()}</div>`
                                    }
                                </div>
                                <div class="comparison-name">You</div>
                                <div class="comparison-wins">${userWins} wins</div>
                            </div>
                            <div class="comparison-vs-big">VS</div>
                            <div class="comparison-player friend">
                                <div class="comparison-avatar">
                                    ${friend.profilePictureURL 
                                        ? `<img src="${friend.profilePictureURL}" alt="${friend.displayName}">`
                                        : `<div class="avatar-placeholder">${(friend.displayName || 'F')[0].toUpperCase()}</div>`
                                    }
                                </div>
                                <div class="comparison-name">${friend.displayName}</div>
                                <div class="comparison-wins">${friendWins} wins</div>
                            </div>
                        </div>

                        <!-- Stats Comparison -->
                        <div class="comparison-stats">
                            ${statComparisons.map(stat => {
                                const result = compareValue(stat.user, stat.friend, stat.higherBetter);
                                const userDisplay = stat.isPoints ? stat.user.toLocaleString() : stat.user;
                                const friendDisplay = stat.isPoints ? stat.friend.toLocaleString() : stat.friend;
                                return `
                                    <div class="comparison-stat-row">
                                        <div class="comparison-value ${result === 'win' ? 'winner' : ''}">
                                            ${userDisplay}${stat.suffix || ''}
                                        </div>
                                        <div class="comparison-label">${stat.label}</div>
                                        <div class="comparison-value ${result === 'lose' ? 'winner' : ''}">
                                            ${friendDisplay}${stat.suffix || ''}
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>

                        <!-- Distance Comparison -->
                        <h3 style="margin: 1.5rem 0 1rem; text-align: center;">📏 Accuracy by Distance</h3>
                        ${Object.keys(friendStats.byDistance).length === 0 && Object.keys(userByDistance).length === 0 ? `
                            <p style="text-align: center; color: var(--text-muted); font-size: 0.85rem; margin-bottom: 1rem;">
                                Distance breakdown requires practice data from both players.
                            </p>
                        ` : `
                            <div class="comparison-distance-header">
                                <div></div>
                                <div>You</div>
                                <div></div>
                                <div>${friend.displayName.split(' ')[0]}</div>
                            </div>
                        `}
                        <div class="comparison-distances">
                            ${distanceRows}
                        </div>

                        <!-- Challenge Button -->
                        <button class="btn btn-primary btn-block comparison-challenge-btn" data-id="${friend.id}" style="margin-top: 1.5rem;">
                            ⚔️ Challenge ${friend.displayName.split(' ')[0]}
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        // Attach event listeners
        document.getElementById('closeComparisonModal').addEventListener('click', () => {
            document.getElementById('friendComparisonModal').remove();
        });

        document.getElementById('friendComparisonModal').addEventListener('click', (e) => {
            if (e.target.id === 'friendComparisonModal') {
                document.getElementById('friendComparisonModal').remove();
            }
        });

        document.querySelector('.comparison-challenge-btn').addEventListener('click', (e) => {
            document.getElementById('friendComparisonModal').remove();
            const friendId = e.target.dataset.id;
            this.openChallengeModal(friendId);
        });
    }

    /**
     * Send a challenge (saves to Firestore)
     */
    async sendChallenge() {
        try {
            const user = userManager.getCurrentUser();
            const target = this.state.challengeTarget;

            if (!target) return;

            const challengeTypes = {
                accuracy: 'Best accuracy this week',
                points: 'Most points earned',
                sessions: 'Most practice sessions',
                distance: 'Longest putt made'
            };

            const challenge = {
                type: this.state.challengeType,
                description: challengeTypes[this.state.challengeType],
                wagerPoints: this.state.challengeWager || 0,
                duration: this.state.challengeDuration,
                fromUserId: user.id,
                fromDisplayName: user.displayName || 'Unknown',
                fromProfilePicture: user.profilePictureURL || null,
                toUserId: target.id,
                toDisplayName: target.displayName || 'Unknown',
                toProfilePicture: target.profilePictureURL || null,
                status: 'pending',
                createdAt: new Date().toISOString(),
                expiresAt: new Date(Date.now() + (this.state.challengeDuration * 24 * 60 * 60 * 1000)).toISOString()
            };

            // Save to Firestore
            await storageManager.createChallenge(challenge);

            // Add to local challenges for immediate UI update
            if (!this.state.activeChallenges) this.state.activeChallenges = [];
            this.state.activeChallenges.push(challenge);

            this.showToast({
                title: `Challenge sent to ${target.displayName}!`,
                message: `${challengeTypes[this.state.challengeType]} - ${this.state.challengeDuration} days`,
                type: 'success'
            });

            this.state.showChallengeModal = false;
            this.state.challengeTarget = null;
            this.render();
        } catch (error) {
            console.error('Send challenge error:', error);
            this.showToast({ title: 'Failed to send challenge', type: 'error' });
        }
    }

    /**
     * Accept a challenge
     */
    async acceptChallenge(challengeId) {
        try {
            await storageManager.acceptChallenge(challengeId);
            this.showToast('Challenge accepted! Game on!', 'success');
            await this.loadSocialData();
            this.render();
        } catch (error) {
            console.error('Accept challenge error:', error);
            this.showToast('Failed to accept challenge', 'error');
        }
    }

    /**
     * Decline a challenge
     */
    async declineChallenge(challengeId) {
        try {
            await storageManager.declineChallenge(challengeId);
            this.showToast('Challenge declined', 'info');
            await this.loadSocialData();
            this.render();
        } catch (error) {
            console.error('Decline challenge error:', error);
            this.showToast('Failed to decline challenge', 'error');
        }
    }

    /**
     * Mark all notifications as read
     */
    async markAllNotificationsRead() {
        try {
            const user = userManager.getCurrentUser();
            await storageManager.markAllNotificationsRead(user.id);
            this.state.unreadNotifications = [];
            this.render();
        } catch (error) {
            console.error('Mark all read error:', error);
        }
    }

    renderLeaderboardList() {
        if (this.state.leaderboard.length === 0) {
            return '<p class="empty-state">No players yet</p>';
        }

        const currentUser = userManager.getCurrentUser();
        const friendIds = new Set((this.state.friends || []).map(f => f.id));
        const friendsOnly = this.state.leaderboardFriendsOnly || false;
        const category = this.state.leaderboardCategory || 'points';
        const genderFilter = this.state.leaderboardGenderFilter || 'both';
        const showAll = this.state.showAllPointsLeaderboard || false;
        const INITIAL_DISPLAY = 20;

        // Calculate join order for all players
        const joinOrderMap = {};
        const playersWithCreatedAt = this.state.leaderboard
            .filter(p => p.createdAt)
            .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

        playersWithCreatedAt.forEach((player, index) => {
            joinOrderMap[player.id] = index + 1; // 1-indexed
        });

        // Filter out users who opted out of leaderboard
        let filteredPlayers = this.state.leaderboard.filter(player => !player.hideFromLeaderboard);

        // Filter by gender
        if (genderFilter !== 'both') {
            filteredPlayers = filteredPlayers.filter(player => player.gender === genderFilter);
        }

        // Filter by friends only
        if (friendsOnly && currentUser) {
            filteredPlayers = filteredPlayers.filter(p => p.id === currentUser.id || friendIds.has(p.id));
        }

        // Check if any players after filtering
        if (filteredPlayers.length === 0) {
            return `<p class="empty-state">No ${genderFilter === 'male' ? 'male' : genderFilter === 'female' ? 'female' : ''} players yet</p>`;
        }

        // Sort based on category
        let sortedPlayers = [...filteredPlayers];
        switch(category) {
            case 'sessions':
                sortedPlayers.sort((a, b) => (b.totalSessions || 0) - (a.totalSessions || 0));
                break;
            case 'routines':
                sortedPlayers.sort((a, b) => (b.totalRoutines || 0) - (a.totalRoutines || 0));
                break;
            case 'games':
                sortedPlayers.sort((a, b) => (b.totalGames || 0) - (a.totalGames || 0));
                break;
            case 'points':
            default:
                sortedPlayers.sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
                break;
        }

        const totalCount = sortedPlayers.length;
        const displayPlayers = showAll ? sortedPlayers : sortedPlayers.slice(0, INITIAL_DISPLAY);
        const remainingCount = totalCount - INITIAL_DISPLAY;

        return `
            <div class="elo-leaderboard-list">
                ${displayPlayers.map((player, index) =>
                    this.renderLeaderboardItem(player, index + 1, category, joinOrderMap[player.id])
                ).join('')}
            </div>
            ${!showAll && remainingCount > 0 ? `
                <button class="show-more-btn" data-leaderboard="points">
                    Show ${remainingCount} More Players
                </button>
            ` : ''}
            ${showAll && totalCount > INITIAL_DISPLAY ? `
                <button class="show-less-btn" data-leaderboard="points">
                    Show Less
                </button>
            ` : ''}
        `;
    }

    renderLeaderboardItem(player, rank, category = 'points', joinOrder = null) {
        const currentUser = userManager.getCurrentUser();
        // Fix: Only compare if IDs exist, don't match undefined === undefined
        const isCurrentUser = currentUser && (
            (player.id && currentUser.id && player.id === currentUser.id) || 
            (player.userId && currentUser.userId && player.userId === currentUser.userId)
        );
        const rankClass = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';

        // Check if this player is a friend
        const isFriend = this.state.friends?.some(f => f.id === player.id);

        // Calculate total activities (games + sessions + routines)
        const totalActivities = (player.totalGames || 0) + (player.totalRoutines || 0) + (player.totalSessions || 0);

        // Debug logging for current user
        if (isCurrentUser) {
            console.log('🏆 Leaderboard rendering current user:', {
                displayName: player.displayName,
                totalGames: player.totalGames,
                totalRoutines: player.totalRoutines,
                totalSessions: player.totalSessions,
                calculatedTotalActivities: totalActivities,
                totalPoints: player.totalPoints
            });
        }

        // Breakdown for tooltip
        const breakdown = `${player.totalGames || 0} games, ${player.totalSessions || 0} sessions, ${player.totalRoutines || 0} routines`;

        // Determine which stats to show based on category
        let stat1Value, stat1Label, stat2Value, stat2Label;

        switch(category) {
            case 'sessions':
                stat1Value = player.totalSessions || 0;
                stat1Label = 'SESSIONS';
                stat2Value = null;
                stat2Label = null;
                break;
            case 'routines':
                stat1Value = player.totalRoutines || 0;
                stat1Label = 'ROUTINES';
                stat2Value = null;
                stat2Label = null;
                break;
            case 'games':
                stat1Value = player.totalGames || 0;
                stat1Label = 'GAMES';
                stat2Value = null;
                stat2Label = null;
                break;
            case 'points':
            default:
                stat1Value = player.totalPoints || 0;
                stat1Label = 'POINTS';
                stat2Value = null;
                stat2Label = null;
                break;
        }

        // Count achievements
        const achievementsCount = player.achievements ? player.achievements.length : 0;

        return `
            <div class="elo-leaderboard-item ${isCurrentUser ? 'current-user' : ''}">
                <div class="rank ${rankClass}">#${rank}</div>
                <div class="elo-player-info">
                    <div class="elo-profile-pic">
                        ${player.profilePictureURL
                            ? `<img src="${player.profilePictureURL}" alt="${player.displayName}">`
                            : `<div class="elo-profile-placeholder">${(player.displayName || 'U')[0].toUpperCase()}</div>`
                        }
                    </div>
                    <div class="elo-player-details">
                        <span class="player-name clickable-player-name" data-player-id="${player.id}" style="cursor: pointer;">
                            ${player.displayName || 'Unknown Player'}
                        </span>
                        ${joinOrder ? `<span class="join-order-badge" title="Joined ${this.getOrdinal(joinOrder)}">🌱 #${joinOrder}</span>` : ''}
                        ${achievementsCount > 0 ? `<span class="player-achievements-badge">🏅 ${achievementsCount}</span>` : ''}
                    </div>
                </div>
                <div class="elo-rating points-stats" title="${breakdown}">
                    <span class="elo-value points-value">${stat1Value.toLocaleString()}</span>
                    <span class="elo-tier-name">${stat1Label}</span>
                </div>
                ${stat2Value !== null ? `
                <div class="elo-rating points-stats-secondary">
                    <span class="elo-value">${stat2Value}</span>
                    <span class="elo-tier-name">${stat2Label}</span>
                </div>
                ` : ''}
                ${!isCurrentUser && isFriend ? `
                    <button class="h2h-challenge-btn compact" data-player-id="${player.id}" data-display-name="${player.displayName}" data-profile-picture="${player.profilePictureURL || ''}" data-total-points="${player.totalPoints || 0}">
                        ⚔️
                    </button>
                ` : ''}
            </div>
        `;
    }

    /**
     * Render shared leaderboard filter bar — gender + friends only
     */
    renderLeaderboardFilters() {
        const f = this.state.leaderboardGenderFilter || 'both';
        const friendsOnly = this.state.leaderboardFriendsOnly || false;
        const hasFriends = (this.state.friends || []).length > 0;
        return `
            <div class="leaderboard-filters">
                <div class="lb-filter-row">
                    ${hasFriends ? `
                    <div class="lb-filter-group">
                        <button class="lb-friends-toggle ${friendsOnly ? 'active' : ''}" data-lb-friends="true">
                            👤 Friends only
                        </button>
                    </div>` : ''}
                    <div class="lb-filter-group">
                        <button class="gender-toggle ${f === 'male' ? 'active' : ''}" data-gender="male">♂️ Male</button>
                        <button class="gender-toggle ${f === 'female' ? 'active' : ''}" data-gender="female">♀️ Female</button>
                        <button class="gender-toggle ${f === 'both' ? 'active' : ''}" data-gender="both">👥 Both</button>
                    </div>
                </div>
            </div>`;
    }

    /**
     * Render rating tier filter — Rating leaderboard only
     */
    renderRatingTierFilter() {
        const tiers = ['all', 'Beginner', 'Amateur', 'Skilled', 'Expert', 'Elite'];
        const icons = { all: '🔢', Beginner: '🌱', Amateur: '⭐', Skilled: '🎯', Expert: '💫', Elite: '🏆' };
        const active = this.state.leaderboardRatingTier || 'all';
        return `
            <div class="lb-tier-filter">
                ${tiers.map(t => `
                    <button class="lb-tier-btn ${active === t ? 'active' : ''}" data-lb-tier="${t}">
                        ${icons[t]} ${t === 'all' ? 'All tiers' : t}
                    </button>`).join('')}
            </div>`;
    }

    /**
     * @deprecated use renderLeaderboardFilters()
     */
    renderGenderFilter() {
        return this.renderLeaderboardFilters();
    }

    /**
     * Render ELO Leaderboard
     */
    renderEloLeaderboard() {
        const currentUser = userManager.getCurrentUser();
        const friendIds = new Set((this.state.friends || []).map(f => f.id));
        const friendsOnly = this.state.leaderboardFriendsOnly || false;
        const eloData = this.state.eloLeaderboard || [];
        const showAll = this.state.showAllEloLeaderboard || false;
        const INITIAL_DISPLAY = 20;

        if (eloData.length === 0) {
            return `
                <div class="empty-state">
                    <div class="empty-icon">⚔️</div>
                    <h3>No ELO Rankings Yet</h3>
                    <p>Complete head-to-head challenges to earn ELO points!</p>
                </div>
            `;
        }

                const genderFilter = this.state.leaderboardGenderFilter || 'both';
        let filteredElo = genderFilter === 'both' ? [...eloData] : eloData.filter(p => p.gender === genderFilter);
        if (friendsOnly && currentUser) {
            filteredElo = filteredElo.filter(p => p.id === currentUser.id || friendIds.has(p.id));
        }
        const totalCount = filteredElo.length;
        const displayData = showAll ? filteredElo : filteredElo.slice(0, INITIAL_DISPLAY);
        const remainingCount = totalCount - INITIAL_DISPLAY;

        return `
            ${this.renderGenderFilter()}
            <div class="elo-info-banner">
                <strong>⚔️ ELO Skill Rating</strong>
                <p>Win H2H challenges to climb the ranks! Beat higher-rated players for bigger gains.</p>
            </div>
            <div class="elo-tiers-legend">
                ${ELO_TIERS.map(tier => `
                    <span class="elo-tier-badge" style="background: ${tier.color}20; color: ${tier.color}; border: 1px solid ${tier.color}">
                        ${tier.icon} ${tier.name}
                    </span>
                `).join('')}
            </div>
            <div class="elo-leaderboard-list">
                ${displayData.map((player, index) => {
                    const isCurrentUser = currentUser && player.id === currentUser.id;
                    const tier = player.tier || teamsLeaguesManager.getEloTier(player.elo || ELO_DEFAULT);
                    const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : '';

                    return `
                        <div class="elo-leaderboard-item ${isCurrentUser ? 'current-user' : ''}">
                            <div class="rank ${rankClass}">#${index + 1}</div>
                            <div class="elo-player-info">
                                <div class="elo-profile-pic">
                                    ${player.profilePictureURL
                                        ? `<img src="${player.profilePictureURL}" alt="${player.displayName}">`
                                        : `<div class="elo-profile-placeholder">${(player.displayName || 'U')[0].toUpperCase()}</div>`
                                    }
                                </div>
                                <div class="elo-player-details">
                                    <span class="player-name clickable-player-name" data-player-id="${player.id}" style="cursor: pointer;">
                                        ${player.displayName || 'Unknown'}
                                    </span>
                                    ${player.currentTitle ? `<span class="player-title">${player.currentTitle}</span>` : ''}
                                </div>
                            </div>
                            <div class="elo-rating">
                                <span class="elo-tier-icon" style="color: ${tier.color}">${tier.icon}</span>
                                <span class="elo-value">${player.elo || ELO_DEFAULT}</span>
                                <span class="elo-tier-name" style="color: ${tier.color}">${tier.name}</span>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
            ${!showAll && remainingCount > 0 ? `
                <button class="show-more-btn" data-leaderboard="elo">
                    Show ${remainingCount} More Players
                </button>
            ` : ''}
            ${showAll && totalCount > INITIAL_DISPLAY ? `
                <button class="show-less-btn" data-leaderboard="elo">
                    Show Less
                </button>
            ` : ''}
        `;
    }

    /**
     * Render Season XP Leaderboard
     */
    renderSeasonXpLeaderboard() {
        const currentUser = userManager.getCurrentUser();
        const friendIds = new Set((this.state.friends || []).map(f => f.id));
        const friendsOnly = this.state.leaderboardFriendsOnly || false;
        const seasonXpData = this.state.seasonXpLeaderboard || [];
        const showAll = this.state.showAllSeasonLeaderboard || false;
        const INITIAL_DISPLAY = 20;

        if (seasonXpData.length === 0) {
            return `
                <div class="empty-state">
                    <div class="empty-icon">⭐</div>
                    <h3>No Season XP Rankings Yet</h3>
                    <p>Complete activities to earn Season XP and climb the ranks!</p>
                </div>
            `;
        }

        const season = teamsLeaguesManager.getCurrentSeason();
        const endDateStr = season?.endDate ? new Date(season.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

                const genderFilterSeason = this.state.leaderboardGenderFilter || 'both';
        let filteredSeason = genderFilterSeason === 'both' ? [...seasonXpData] : seasonXpData.filter(p => p.gender === genderFilterSeason);
        if (friendsOnly && currentUser) {
            filteredSeason = filteredSeason.filter(p => p.id === currentUser.id || friendIds.has(p.id));
        }
        const totalCount = filteredSeason.length;
        const displayData = showAll ? filteredSeason : filteredSeason.slice(0, INITIAL_DISPLAY);
        const remainingCount = totalCount - INITIAL_DISPLAY;

        return `
            ${this.renderGenderFilter()}
            <div class="elo-info-banner">
                <strong>⭐ ${season?.name || 'Season'} XP Rankings</strong>
                <p>Earn XP from sessions, routines, games, and challenges to level up!</p>
                ${endDateStr ? `<p style="margin-top: 4px; font-size: 0.85em; opacity: 0.9;">📅 Season ends: <strong>${endDateStr}</strong> (${season?.daysRemaining || 0} days left)</p>` : ''}
            </div>
            <div class="elo-leaderboard-list">
                ${displayData.map((player, index) => {
                    const isCurrentUser = currentUser && player.id === currentUser.id;
                    const level = Math.min(Math.floor((player.seasonXp || 0) / SEASON_CONFIG.xpPerLevel) + 1, SEASON_CONFIG.maxLevel);
                    const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : '';

                    return `
                        <div class="elo-leaderboard-item ${isCurrentUser ? 'current-user' : ''}">
                            <div class="rank ${rankClass}">#${index + 1}</div>
                            <div class="elo-player-info">
                                <div class="elo-profile-pic">
                                    ${player.profilePictureURL
                                        ? `<img src="${player.profilePictureURL}" alt="${player.displayName}">`
                                        : `<div class="elo-profile-placeholder">${(player.displayName || 'U')[0].toUpperCase()}</div>`
                                    }
                                </div>
                                <div class="elo-player-details">
                                    <span class="player-name clickable-player-name" data-player-id="${player.id}" style="cursor: pointer;">
                                        ${player.displayName || 'Unknown'}
                                    </span>
                                    ${player.currentTitle ? `<span class="player-title">${player.currentTitle}</span>` : ''}
                                </div>
                            </div>
                            <div class="elo-rating">
                                <span class="elo-tier-icon">⭐</span>
                                <span class="elo-value">${player.seasonXp || 0}</span>
                                <span class="elo-tier-name" style="color: #8b5cf6">Lvl ${level}</span>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
            ${!showAll && remainingCount > 0 ? `
                <button class="show-more-btn" data-leaderboard="season">
                    Show ${remainingCount} More Players
                </button>
            ` : ''}
            ${showAll && totalCount > INITIAL_DISPLAY ? `
                <button class="show-less-btn" data-leaderboard="season">
                    Show Less
                </button>
            ` : ''}
        `;
    }

    /**
     * Render Putter Rating Leaderboard
     */
    renderPutterRatingLeaderboard() {
        const currentUser = userManager.getCurrentUser();
        const friendIds = new Set((this.state.friends || []).map(f => f.id));
        const friendsOnly = this.state.leaderboardFriendsOnly || false;
        const ratingData = this.state.putterRatingLeaderboard || [];
        const showAll = this.state.showAllRatingLeaderboard || false;
        const INITIAL_DISPLAY = 20;

        if (ratingData.length === 0) {
            return `
                <div class="empty-state">
                    <div class="empty-icon">🎯</div>
                    <h3>No Ratings Yet</h3>
                    <p>Log practice sessions to earn your Putter Rating!</p>
                </div>
            `;
        }

                const genderFilterRating = this.state.leaderboardGenderFilter || 'both';
        const ratingTierFilter = this.state.leaderboardRatingTier || 'all';
        let filteredRating = genderFilterRating === 'both' ? [...ratingData] : ratingData.filter(p => p.gender === genderFilterRating);
        if (ratingTierFilter !== 'all') {
            filteredRating = filteredRating.filter(p => {
                const t = putterRatingManager.getTier(p.putterRating);
                return t.name === ratingTierFilter;
            });
        }
        if (friendsOnly && currentUser) {
            filteredRating = filteredRating.filter(p => p.id === currentUser.id || friendIds.has(p.id));
        }
        const totalCount = filteredRating.length;
        const displayData = showAll ? filteredRating : filteredRating.slice(0, INITIAL_DISPLAY);
        const remainingCount = totalCount - INITIAL_DISPLAY;
        const myRating = currentUser?.putterRating;
        const myTier = myRating != null ? putterRatingManager.getTier(myRating) : null;

        return `
            ${this.renderLeaderboardFilters()}
            ${this.renderRatingTierFilter()}
            <div class="rating-info-banner">
                <strong>🎯 Putter Rating</strong>
                <p>Performance-based rating relative to community scratch rates. Weather difficulty is factored in automatically.</p>
                ${myRating != null ? `<div class="my-rating-summary">Your rating: <span class="putter-rating-badge" style="background:${myTier.bg};color:${myTier.textColor};">${myTier.icon} ${myRating} ${myTier.name}</span></div>` : ''}
            </div>
            <div class="rating-tiers-legend">
                ${RATING_TIERS.map(t => `
                    <span class="rating-tier-badge" style="background:${t.bg};color:${t.textColor};border:1px solid ${t.color}40;">
                        ${t.icon} ${t.name}
                    </span>
                `).join('')}
            </div>
            <div class="rating-leaderboard-list">
                ${displayData.map((player, index) => {
                    const isCurrentUser = currentUser && player.id === currentUser.id;
                    const tier = putterRatingManager.getTier(player.putterRating);
                    const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : '';
                    return `
                        <div class="rating-leaderboard-item ${isCurrentUser ? 'current-user' : ''}">
                            <div class="rank ${rankClass}">#${index + 1}</div>
                            <div class="rating-player-info">
                                <div class="rating-profile-pic">
                                    ${player.profilePictureURL
                                        ? `<img src="${player.profilePictureURL}" alt="${player.displayName}">`
                                        : `<div class="rating-profile-placeholder">${(player.displayName || 'U')[0].toUpperCase()}</div>`}
                                </div>
                                <div class="rating-player-details">
                                    <span class="player-name clickable-player-name" data-player-id="${player.id}" style="cursor:pointer;">
                                        ${player.displayName || 'Unknown'}
                                    </span>
                                    ${player.currentTitle ? `<span class="player-title">${player.currentTitle}</span>` : ''}
                                </div>
                            </div>
                            <div class="rating-value-block">
                                <span class="rating-tier-icon">${tier.icon}</span>
                                <span class="rating-number" style="color:${tier.color};">${player.putterRating}</span>
                                <span class="rating-tier-label" style="color:${tier.color};">${tier.name}</span>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
            ${!showAll && remainingCount > 0 ? `
                <button class="show-more-btn" data-leaderboard="rating">
                    Show ${remainingCount} More Players
                </button>
            ` : ''}
            ${showAll && totalCount > INITIAL_DISPLAY ? `
                <button class="show-less-btn" data-leaderboard="rating">
                    Show Less
                </button>
            ` : ''}
        `;
    }

    renderAchievements() {
        try {
            const achievements = achievementManager.getAchievementsWithStatus();
            if (!achievements || achievements.length === 0) {
                return '<p class="empty-state">No achievements yet. Keep practicing!</p>';
            }

            // Group achievements by category
            const categories = {
            'Getting Started': ['first_steps', 'early_bird', 'night_owl', 'first_friend', 'tutorial_complete', 'first_week', 'morning_person', 'afternoon_delight'],
            'Accuracy': ['perfect_10', 'eighty_percent_pro', 'ninety_percent_club', 'flawless', 'sharpshooter', 'deadeye', 'perfect_circle', 'laser_focus', 'consistent_accuracy', 'triple_perfect'],
            'Points & Sessions': ['quick_start', 'century_club', 'double_century', 'triple_threat', 'half_century', 'centurion', 'session_veteran', 'session_legend', 'point_king', 'point_legend', 'point_millionaire', 'point_titan', 'ten_sessions_week'],
            'Streaks': ['three_day_starter', 'week_warrior', 'two_week_streak', 'month_master', 'iron_will', 'quarter_year', 'unstoppable', 'weekend_streak', 'phoenix_rising'],
            'Distance': ['baby_steps', 'long_ranger', 'mid_range_master', 'distance_demon', 'downtown_driver', 'extreme_range', 'circle_2_hero', 'ultra_range', 'distance_variety', 'graduated_distances'],
            'Volume': ['fifty_club', 'hundred_club', 'two_hundred_club', 'three_hundred_club', 'five_hundred_club', 'marathon_putter', 'iron_man', 'total_makes_1000', 'total_makes_5000', 'total_makes_10000', 'daily_hundred'],
            'Routines': ['routine_rookie', 'routine_regular', 'routine_master', 'ladder_climber', 'consistency_king', 'routine_addict', 'routine_completionist', 'routine_specialist', 'routine_marathon', 'fifty_routines', 'routine_century'],
            'Games': ['game_on', 'first_game', 'game_sampler', 'game_enthusiast', 'game_master', 'around_the_world_champ', 'speed_runner', 'horse_master', 'horse_warrior', 'perfect_streak', 'distance_champion', 'par_shooter', 'poker_pro', 'poker_king', 'putt_100_master', 'perfect_score', 'game_streak', 'competitive_spirit', 'game_legend'],
            'Social & Competition': ['social_butterfly', 'friend_magnet', 'squad_goals', 'social_network', 'podium_finish', 'top_five', 'top_ten', 'top_twenty', 'number_one', 'undefeated_week', 'challenge_accepted', 'first_competitor', 'team_player', 'coach', 'friendly_rivalry', 'community_leader'],
            'Variety': ['distance_explorer', 'all_ranges', 'versatile_putter'],
            'Dedication': ['weekend_warrior', 'daily_grinder', 'committed', 'veteran', 'legend'],
            'Time-Based': ['lunch_break_putter', 'golden_hour', 'month_complete', 'quick_session', 'marathon_session', 'four_seasons'],
            'Special Challenges': ['underdog_victory', 'personal_best', 'double_trouble', 'triple_play', 'new_year_resolution', 'holiday_dedication', 'birthday_putts', 'weather_warrior', 'night_session', 'sunrise_session'],
            'Improvement & Progress': ['rising_star', 'distance_progression', 'points_surge', 'consistency_builder', 'volume_increase', 'personal_record', 'accuracy_climb', 'points_doubler'],
            'Special': ['comeback_kid', 'profile_complete', 'disc_collector', 'early_adopter', 'data_enthusiast', 'feedback_contributor', 'bug_reporter', 'feature_requester', 'beta_tester']
        };

        let html = '';

        // Render each category
        for (const [categoryName, achievementIds] of Object.entries(categories)) {
            const categoryAchievements = achievements.filter(a => achievementIds.includes(a.id));

            if (categoryAchievements.length === 0) continue;

            const unlockedCount = categoryAchievements.filter(a => a.isUnlocked).length;
            const isCollapsed = this.state.collapsedCategories[categoryName];

            html += `
                <div class="achievement-category ${isCollapsed ? 'collapsed' : ''}">
                    <h3 class="category-title clickable" data-category="${categoryName}">
                        <span class="category-toggle">${isCollapsed ? '▶' : '▼'}</span>
                        ${categoryName}
                        <span class="category-progress">${unlockedCount}/${categoryAchievements.length}</span>
                    </h3>
                    <div class="achievements-grid" style="display: ${isCollapsed ? 'none' : 'grid'}">
                        ${categoryAchievements.map(achievement => `
                            <div class="achievement-card ${achievement.isUnlocked ? 'unlocked' : 'locked'}" ${achievement.tier ? `data-tier="${achievement.tier}"` : ''}>
                                <div class="achievement-icon">${achievement.icon}</div>
                                <div class="achievement-name">${achievement.name}</div>
                                <div class="achievement-description">${achievement.desc}</div>
                                <div class="achievement-points">${achievement.points} pts</div>
                                ${achievement.isUnlocked ? '<div class="achievement-badge">✓ Unlocked</div>' : ''}
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        return html;
        } catch (error) {
            console.error('Error rendering achievements:', error);
            return '<div class="card"><p class="empty-state">Error loading achievements. Please refresh the page.</p></div>';
        }
    }

    /**
     * Render achievements for stats page (unlocked only)
     */
    renderAchievementsForStats() {
        // Check if we're viewing another player's stats
        const currentUser = userManager.getCurrentUser();
        let unlockedIds = [];
        
        // Check both searchedPlayer (stats page) and showLeaderboardPlayerPractice (modal)
        const viewingOtherPlayer = (this.state.searchedPlayer && this.state.searchedPlayer !== currentUser?.id) ||
                                   (this.state.showLeaderboardPlayerPractice && this.state.otherPlayerStats);
        
        if (viewingOtherPlayer) {
            // Get achievements from the other player
            if (this.state.otherPlayerStats) {
                unlockedIds = this.state.otherPlayerStats.achievements || [];
            } else if (this.state.searchedPlayer) {
                // Try to get from leaderboard data
                const player = this.state.leaderboard?.find(p => p.id === this.state.searchedPlayer);
                unlockedIds = player?.achievements || [];
            }
        } else {
            // Viewing own achievements
            unlockedIds = currentUser?.achievements || [];
        }

        // Get achievement details from ACHIEVEMENTS_CONFIG
        const unlocked = ACHIEVEMENTS_CONFIG.filter(a => unlockedIds.includes(a.id));

        if (!unlocked || unlocked.length === 0) {
            return '<p class="empty-state">No achievements unlocked yet.</p>';
        }

        return `
            <div class="achievements-grid">
                ${unlocked.map(achievement => `
                    <div class="achievement-card unlocked" ${achievement.tier ? `data-tier="${achievement.tier}"` : ''}>
                        <div class="achievement-icon">${achievement.icon}</div>
                        <div class="achievement-name">${achievement.name}</div>
                        <div class="achievement-description">${achievement.desc}</div>
                        <div class="achievement-points">${achievement.points} pts</div>
                        <div class="achievement-badge">✓ Unlocked</div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    /**
     * Render recent practice for stats page
     */
    renderRecentPracticeForStats() {
        // Check if we're viewing another player's practice
        let sessions, recentGames, recentRoutines;
        const currentUser = userManager.getCurrentUser();
        const viewingOtherPlayer = (this.state.showLeaderboardPlayerPractice && this.state.otherPlayerStats) ||
                                   (this.state.searchedPlayer && this.state.searchedPlayer !== currentUser?.id && this.state.otherPlayerStats);

        if (viewingOtherPlayer && this.state.otherPlayerStats) {
            // Viewing another player's practice
            sessions = this.state.otherPlayerStats.sessions || [];
            recentGames = this.state.otherPlayerStats.games || [];
            recentRoutines = this.state.otherPlayerStats.routines || [];
        } else {
            // Viewing own practice - filter out items logged for others
            sessions = (userManager.sessions || []).filter(s => !s.forUserId);
            recentGames = (this.state.recentGames || []).filter(g => !g.forUserId);
            recentRoutines = (this.state.recentRoutines || []).filter(r => !r.forUserId);
        }

        const combined = [...sessions, ...recentGames, ...recentRoutines]
            .sort((a, b) => new Date(b.endTime || b.timestamp || b.date) - new Date(a.endTime || a.timestamp || a.date));

        if (combined.length === 0) {
            return '<p class="empty-state">No recent practice found.</p>';
        }

        const totalCount = combined.length;
        const maxPossible = 200; // 100 sessions + 50 routines + 50 games
        const showingAll = totalCount < maxPossible;

        return `
            <div style="margin-bottom: 0.5rem; color: var(--text-primary, #e5e7eb); font-size: 0.875rem;">
                Showing ${showingAll ? 'all' : 'most recent'} ${totalCount} practice session${totalCount !== 1 ? 's' : ''}${!showingAll ? ' (up to 200 most recent)' : ''} • Scroll to view more
            </div>
            <div class="recent-practice-scroll" style="max-height: 500px; overflow-y: auto; display: grid; gap: 1rem; padding-right: 0.5rem; border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 1rem; background: white;">
                ${combined.map(item => {
                    const isGame = item.gameName && item.gameName !== null;
                    const isRoutine = item.routineName && item.routineName !== null;
                    const isSession = !isGame && !isRoutine;
                    const date = new Date(item.endTime || item.timestamp || item.date).toLocaleDateString();
                    const points = item.points || 0;

                    if (isSession) {
                        // Regular practice session
                        return `
                            <div class="recent-practice-item" style="padding: 1rem; background: #f9fafb; border-radius: 0.5rem; border: 1px solid #e5e7eb;">
                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                    <div>
                                        <div style="font-weight: 600; color: #111827;">🎯 Practice Session</div>
                                        <div style="font-size: 0.875rem; color: var(--text-primary, #e5e7eb); margin-top: 0.25rem;">
                                            ${item.distance}ft • ${item.makes}/${item.attempts} (${(() => {
                                                const pct = item.percentage;
                                                if (pct !== undefined && pct !== null) {
                                                    const val = typeof pct === 'number' ? pct : parseFloat(pct);
                                                    return (!isNaN(val) && isFinite(val)) ? val.toFixed(1) : '0.0';
                                                }
                                                return '0.0';
                                            })()}%)${item.duration ? ` • ⏱️ ${item.duration} min` : ''}
                                        </div>
                                    </div>
                                    <div style="text-align: right;">
                                        <div style="font-weight: 600; color: #8b5cf6;">${points} pts</div>
                                        <div style="font-size: 0.75rem; color: var(--text-primary, #e5e7eb);">${date}</div>
                                    </div>
                                </div>
                            </div>
                        `;
                    } else if (isGame) {
                        return `
                            <div class="recent-practice-item" style="padding: 1rem; background: #f9fafb; border-radius: 0.5rem; border: 1px solid #e5e7eb;">
                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                    <div>
                                        <div style="font-weight: 600; color: #111827;">🎮 ${item.gameName}</div>
                                        <div style="font-size: 0.875rem; color: var(--text-primary, #e5e7eb); margin-top: 0.25rem;">
                                            Score: ${item.score} ${item.totalMakes !== undefined ? `• ${item.totalMakes}/${item.totalAttempts} (${(() => {
                                                const pct = item.percentage;
                                                if (pct !== undefined && pct !== null) {
                                                    const val = typeof pct === 'number' ? pct : parseFloat(pct);
                                                    return (!isNaN(val) && isFinite(val)) ? val.toFixed(1) : '0.0';
                                                }
                                                return '0.0';
                                            })()}%)` : ''}${item.timeInMinutes || item.duration ? ` • ⏱️ ${item.timeInMinutes || item.duration} min` : ''}
                                        </div>
                                    </div>
                                    <div style="text-align: right;">
                                        <div style="font-weight: 600; color: #8b5cf6;">${points} pts</div>
                                        <div style="font-size: 0.75rem; color: var(--text-primary, #e5e7eb);">${date}</div>
                                    </div>
                                </div>
                            </div>
                        `;
                    } else {
                        return `
                            <div class="recent-practice-item" style="padding: 1rem; background: #f9fafb; border-radius: 0.5rem; border: 1px solid #e5e7eb;">
                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                    <div>
                                        <div style="font-weight: 600; color: #111827;">📋 ${item.routineName || item.gameName || 'Practice Session'}</div>
                                        <div style="font-size: 0.875rem; color: var(--text-primary, #e5e7eb); margin-top: 0.25rem;">
                                            ${item.totalStats ? `${item.totalStats.totalMakes}/${item.totalStats.totalAttempts} (${(() => {
                                                const pct = item.totalStats.overallPercentage;
                                                if (pct !== undefined && pct !== null) {
                                                    const val = typeof pct === 'number' ? pct : parseFloat(pct);
                                                    return (!isNaN(val) && isFinite(val)) ? val.toFixed(1) : '0.0';
                                                }
                                                return '0.0';
                                            })()}%)` : ''}${item.duration ? ` • ${item.duration} min` : ''}
                                        </div>
                                    </div>
                                    <div style="text-align: right;">
                                        <div style="font-weight: 600; color: #8b5cf6;">${points} pts</div>
                                        <div style="font-size: 0.75rem; color: var(--text-primary, #e5e7eb);">${date}</div>
                                    </div>
                                </div>
                            </div>
                        `;
                    }
                }).join('')}
            </div>
        `;
    }

    /**
     * Render Stats View with player search and filters
     */
    renderStatsView() {
        console.log('🔥🔥🔥 renderStatsView CALLED 🔥🔥🔥');
        
        // Helper to safely format numbers
        const safeFormat = (val, decimals = 1) => {
            if (val === undefined || val === null) return '0.0';
            const num = typeof val === 'number' ? val : parseFloat(val);
            return (!isNaN(num) && isFinite(num)) ? num.toFixed(decimals) : '0.0';
        };

        const user = userManager.getCurrentUser();
        let displayPlayer = user;
        let displaySessions = userManager.sessions || [];
        let displayGames = this.state.recentGames || [];
        let displayRoutines = this.state.recentRoutines || [];
        
        console.log('🔥 Stats page data:', {
            sessionsCount: displaySessions.length,
            gamesCount: displayGames.length,
            routinesCount: displayRoutines.length
        });
        
        let displayStats = userManager.getStatistics(displayGames, displayRoutines);
        
        console.log('🔥 Stats result:', {
            currentStreak: displayStats.currentStreak,
            longestStreak: displayStats.longestStreak
        });

        // If searching for another player
        if (this.state.searchedPlayer && this.state.searchedPlayer !== user.id) {
            displayPlayer = this.state.leaderboard.find(p => p.id === this.state.searchedPlayer);
            if (displayPlayer) {
                // Load their sessions, games, and routines to calculate stats
                this.loadOtherPlayerStats(displayPlayer.id);

                // Use cached data if available
                if (this.state.otherPlayerStats && this.state.otherPlayerStats.playerId === displayPlayer.id) {
                    displaySessions = [];
                    displayStats = this.state.otherPlayerStats.stats;
                    displayGames = this.state.otherPlayerStats.games || [];
                    displayRoutines = this.state.otherPlayerStats.routines || [];
                } else {
                    // Show loading state or stored aggregate stats
                    displaySessions = [];
                    displayGames = [];
                    displayRoutines = [];
                    displayStats = {
                        totalSessions: displayPlayer.totalSessions || 0,
                        totalPutts: displayPlayer.totalPutts || 0,
                        totalMakes: displayPlayer.totalMakes || 0,
                        accuracy: displayPlayer.totalPutts > 0 ? parseFloat(((displayPlayer.totalMakes / displayPlayer.totalPutts) * 100).toFixed(1)) : 0,
                        bestSession: displayPlayer.bestSession || null,
                        currentStreak: displayPlayer.currentStreak || 0,
                        longestStreak: displayPlayer.longestStreak || 0,
                        avgDistance: displayPlayer.avgDistance || 0,
                        bestAccuracy: displayPlayer.bestAccuracy || 0
                    };
                }
            }
        }

        return `
            <div class="card">
                <div class="title-with-icons">
                    <h2>📈 Player Statistics</h2>
                    <div class="section-icons">
                        ${this.renderSocialIcons('Stats')}
                    </div>
                </div>

                <!-- Search Bar -->
                <div class="stats-search-container">
                    <input type="text"
                           id="playerSearch"
                           class="stats-search-input"
                           placeholder="Search player by name..."
                           value="">
                    <button class="btn btn-primary" id="searchPlayerBtn">Search</button>
                    <button class="btn btn-secondary" id="viewMyStatsBtn">My Stats</button>
                </div>

                <!-- Stats Display -->
                <div id="statsDisplay">
                    ${this.renderPlayerStats(displayPlayer, displaySessions, displayGames, displayRoutines, displayStats)}
                </div>
                </div>
            </div>
        `;
    }

    /**
     * Render player stats details
     */
    renderPlayerStats(player, sessions, games, routines, stats) {
        if (!player) {
            return '<p class="empty-state">No player selected</p>';
        }

        // Check if viewing own stats
        const currentUser = userManager.getCurrentUser();
        const isOwnStats = currentUser && player.id === currentUser.id;

        // Calculate additional stats from all activities
        let avgDistance, bestAccuracy;

        // If we have data to calculate from
        if (sessions.length > 0 || games.length > 0 || routines.length > 0) {
            let totalWeightedDistance = 0;
            let totalPutts = 0;
            let allPercentages = [];

            // Add sessions
            sessions.forEach(s => {
                totalWeightedDistance += (s.distance || 0) * (s.attempts || 0);
                totalPutts += s.attempts || 0;
                if (s.percentage) allPercentages.push(s.percentage);
            });

            // Add games (only those with distance/attempts data)
            games.forEach(g => {
                if (g.distance && g.totalAttempts) {
                    totalWeightedDistance += g.distance * g.totalAttempts;
                    totalPutts += g.totalAttempts;
                }
                if (g.percentage) allPercentages.push(g.percentage);
            });

            // Add routines (routines don't typically have distance, just accuracy)
            routines.forEach(r => {
                if (r.totalStats && r.totalStats.overallPercentage) {
                    allPercentages.push(r.totalStats.overallPercentage);
                }
            });

            avgDistance = totalPutts > 0 ? parseFloat((totalWeightedDistance / totalPutts).toFixed(1)) : 0;

            if (allPercentages.length > 0) {
                const maxVal = Math.max(...allPercentages);
                bestAccuracy = (!isNaN(maxVal) && isFinite(maxVal)) ? parseFloat(maxVal.toFixed(1)) : 0;
            } else {
                bestAccuracy = 0;
            }
        } else {
            // Use stored aggregate stats for other players
            avgDistance = stats.avgDistance || player.avgDistance || 0;
            bestAccuracy = stats.bestAccuracy || player.bestAccuracy || 0;
        }

        // Use the same accuracy calculation as Practice page - with safety checks
        let avgAccuracy = '0.0';
        if (stats.accuracy !== undefined && stats.accuracy !== null) {
            const val = typeof stats.accuracy === 'number' ? stats.accuracy : parseFloat(stats.accuracy);
            avgAccuracy = (!isNaN(val) && isFinite(val)) ? val.toFixed(1) : '0.0';
        }

        // Distance breakdown with accuracy (only for own stats with sessions)
        const distanceRanges = sessions.length > 0 ? {
            '0-5ft': {
                sessions: sessions.filter(s => s.distance >= 0 && s.distance < 5),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '5-10ft': {
                sessions: sessions.filter(s => s.distance >= 5 && s.distance < 10),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '10-15ft': {
                sessions: sessions.filter(s => s.distance >= 10 && s.distance < 15),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '15-20ft': {
                sessions: sessions.filter(s => s.distance >= 15 && s.distance < 20),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '20-25ft': {
                sessions: sessions.filter(s => s.distance >= 20 && s.distance < 25),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '25-30ft': {
                sessions: sessions.filter(s => s.distance >= 25 && s.distance < 30),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '30-35ft': {
                sessions: sessions.filter(s => s.distance >= 30 && s.distance < 35),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '35-40ft': {
                sessions: sessions.filter(s => s.distance >= 35 && s.distance < 40),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '40-45ft': {
                sessions: sessions.filter(s => s.distance >= 40 && s.distance < 45),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '45-50ft': {
                sessions: sessions.filter(s => s.distance >= 45 && s.distance < 50),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '50-55ft': {
                sessions: sessions.filter(s => s.distance >= 50 && s.distance < 55),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '55-60ft': {
                sessions: sessions.filter(s => s.distance >= 55 && s.distance < 60),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            },
            '60ft+': {
                sessions: sessions.filter(s => s.distance >= 60),
                get makes() { return this.sessions.reduce((sum, s) => sum + s.makes, 0); },
                get attempts() { return this.sessions.reduce((sum, s) => sum + s.attempts, 0); },
                get percentage() {
                    if (this.attempts === 0) return '0.0';
                    const pct = (this.makes / this.attempts * 100);
                    return isFinite(pct) ? pct.toFixed(1) : '0.0';
                }
            }
        } : {}; // Empty object when no sessions

        return `
            <!-- Player Header -->
            <div class="stats-player-header">
                <div class="stats-player-pic">
                    ${player.profilePictureURL
                        ? `<img src="${player.profilePictureURL}" alt="${player.displayName}">`
                        : `<div class="stats-profile-placeholder">${(player.displayName || 'U')[0].toUpperCase()}</div>`
                    }
                </div>
                <div class="stats-player-info">
                    <h3>${player.displayName}</h3>
                    <p class="stats-player-meta">
                        ${player.gender ? `${player.gender === 'male' ? '♂️' : '♀️'} ` : ''}
                        Member since ${new Date(player.createdAt).toLocaleDateString()}
                    </p>
                </div>
                ${isOwnStats ? `
                    <div style="display: flex; gap: 0.5rem; margin-left: auto;">
                        <button class="btn btn-small btn-primary" id="viewCoachingBtn">
                            🎯 Coaching
                        </button>
                        <button class="btn btn-small btn-secondary" id="viewInsightsBtn">
                            📊 Full Analysis
                        </button>
                    </div>
                ` : ''}
            </div>

            <!-- Overall Stats Grid -->
            <div class="stats-grid-detailed">
                <div class="stat-card-detailed clickable-stat" id="viewRecentPracticeBtn">
                    <div class="stat-icon">🎯</div>
                    <div class="stat-value">${player.totalPoints || 0}</div>
                    <div class="stat-label">Total Points</div>
                    <small style="color: var(--text-primary, #e5e7eb); font-size: 0.75rem; margin-top: 0.25rem;">Click to view details</small>
                </div>
                <div class="stat-card-detailed">
                    <div class="stat-icon">📊</div>
                    <div class="stat-value">${player.totalSessions || 0}</div>
                    <div class="stat-label">Total Sessions</div>
                </div>
                <div class="stat-card-detailed">
                    <div class="stat-icon">📋</div>
                    <div class="stat-value">${player.totalRoutines || 0}</div>
                    <div class="stat-label">Total Routines</div>
                </div>
                <div class="stat-card-detailed">
                    <div class="stat-icon">🎮</div>
                    <div class="stat-value">${player.totalGames || 0}</div>
                    <div class="stat-label">Total Games</div>
                </div>
                <div class="stat-card-detailed clickable-stat" id="showAchievementsBtn">
                    <div class="stat-icon">🏅</div>
                    <div class="stat-value">${player.achievements ? player.achievements.length : 0}</div>
                    <div class="stat-label">Achievements</div>
                    <small style="color: var(--text-primary, #e5e7eb); font-size: 0.75rem; margin-top: 0.25rem;">Click to view</small>
                </div>
                <div class="stat-card-detailed">
                    <div class="stat-icon">🔥</div>
                    <div class="stat-value">${stats.currentStreak || 0}</div>
                    <div class="stat-label">Current Streak</div>
                </div>
            </div>

            <!-- Recent Practice Section (Initially Hidden) -->
            <div class="stats-section achievements-section" id="recentPracticeSection" style="display: ${this.state.showRecentPracticeInStats ? 'block' : 'none'};">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                    <h3 class="stats-section-title">📊 ${isOwnStats ? 'Your' : player.displayName + "'s"} Recent Practice</h3>
                    <button class="btn btn-secondary btn-small" id="hideRecentPracticeBtn">Hide</button>
                </div>
                ${this.renderRecentPracticeForStats()}
            </div>

            <!-- Achievements Section (Initially Hidden) -->
            <div class="stats-section achievements-section" id="achievementsSection" style="display: ${this.state.showAchievementsInStats ? 'block' : 'none'};">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                    <h3 class="stats-section-title">🏅 ${isOwnStats ? 'Your' : player.displayName + "'s"} Achievements <span style="font-size: 0.7em; opacity: 0.8;">(${player.achievements ? player.achievements.length : 0}/${ACHIEVEMENTS_CONFIG.length})</span></h3>
                    <button class="btn btn-secondary btn-small" id="hideAchievementsBtn">Hide</button>
                </div>
                ${this.renderAchievementsForStats()}
            </div>

            <!-- Best Session (Moved to Top) -->
            ${stats.bestSession ? `
                <div class="stats-section">
                    <h3 class="stats-section-title">🌟 Best Session</h3>
                    <div class="best-session-card">
                        <div class="best-session-stats">
                            <span>${stats.bestSession.distance}ft</span>
                            <span>${stats.bestSession.makes}/${stats.bestSession.attempts}</span>
                            <span>${(() => {
                                const pct = stats.bestSession.percentage;
                                if (pct !== undefined && pct !== null) {
                                    const val = typeof pct === 'number' ? pct : parseFloat(pct);
                                    return (!isNaN(val) && isFinite(val)) ? val.toFixed(1) : '0.0';
                                }
                                return '0.0';
                            })()}%</span>
                        </div>
                        <div class="best-session-points">${stats.bestSession.points} points</div>
                        <div class="best-session-date">${new Date(stats.bestSession.date).toLocaleDateString()}</div>
                    </div>
                </div>
            ` : ''}

            <!-- Performance Stats -->
            <div class="stats-section">
                <div class="section-header-with-action">
                    <h3 class="stats-section-title">📈 Performance</h3>
                    ${isOwnStats ? `
                        <button class="btn btn-secondary btn-small" id="sharePerformanceBtn">
                            📤 Share
                        </button>
                    ` : ''}
                </div>
                <div class="stats-grid-detailed">
                    <div class="stat-card-detailed">
                        <div class="stat-icon">💯</div>
                        <div class="stat-value">${avgAccuracy}%</div>
                        <div class="stat-label">Avg Accuracy</div>
                    </div>
                    <div class="stat-card-detailed">
                        <div class="stat-icon">⭐</div>
                        <div class="stat-value">${bestAccuracy}%</div>
                        <div class="stat-label">Best Accuracy</div>
                    </div>
                    <div class="stat-card-detailed">
                        <div class="stat-icon">📏</div>
                        <div class="stat-value">${avgDistance}ft</div>
                        <div class="stat-label">Avg Distance</div>
                    </div>
                    <div class="stat-card-detailed">
                        <div class="stat-icon">🎪</div>
                        <div class="stat-value">${stats.totalMakes || 0}</div>
                        <div class="stat-label">Total Makes</div>
                    </div>
                    <div class="stat-card-detailed">
                        <div class="stat-icon">🎲</div>
                        <div class="stat-value">${stats.totalPutts || 0}</div>
                        <div class="stat-label">Total Attempts</div>
                    </div>
                    <div class="stat-card-detailed">
                        <div class="stat-icon">🏆</div>
                        <div class="stat-value">${stats.longestStreak || 0}</div>
                        <div class="stat-label">Longest Streak</div>
                    </div>
                </div>
            </div>

            <!-- Progress Charts (only show for own stats) -->
            ${isOwnStats ? `
            <div class="stats-section">
                <div class="section-header-with-action">
                    <h3 class="stats-section-title">📊 Progress Charts</h3>
                    <button class="btn btn-secondary btn-small" id="toggleChartsBtn">
                        ${this.state.showCharts ? 'Hide' : 'Show'} Charts
                    </button>
                </div>

                ${this.state.showCharts ? `
                    <div class="charts-grid">
                        <!-- Row 1: Accuracy and Points -->
                        <div class="chart-card">
                            <h4>📈 Accuracy Over Time</h4>
                            <p class="chart-subtitle">Last 30 days • 7-day moving average</p>
                            <div class="chart-container" style="height: 250px;">
                                <canvas id="accuracyChart"></canvas>
                            </div>
                        </div>

                        <div class="chart-card">
                            <h4>🎯 Points Progress</h4>
                            <p class="chart-subtitle">Cumulative growth over time</p>
                            <div class="chart-container" style="height: 250px;">
                                <canvas id="pointsChart"></canvas>
                            </div>
                        </div>

                        <!-- Row 2: Activity Mix and Distance -->
                        <div class="chart-card">
                            <h4>🥧 Activity Mix</h4>
                            <p class="chart-subtitle">Practice distribution</p>
                            <div class="chart-container" style="height: 250px;">
                                <canvas id="activityMixChart"></canvas>
                            </div>
                        </div>

                        <div class="chart-card">
                            <h4>📏 Distance Breakdown</h4>
                            <p class="chart-subtitle">Sessions by distance range</p>
                            <div class="chart-container" style="height: 250px;">
                                <canvas id="distanceChart"></canvas>
                            </div>
                        </div>

                        <!-- Row 3: Streak Calendar and Game Performance -->
                        <div class="chart-card chart-card-wide">
                            <h4>🔥 Practice Calendar</h4>
                            <p class="chart-subtitle">Last 90 days • Darker = more active</p>
                            <div class="chart-container" style="height: 200px;">
                                <canvas id="streakCalendar"></canvas>
                            </div>
                        </div>

                        <div class="chart-card">
                            <h4>🎮 Game Performance</h4>
                            <p class="chart-subtitle">Average scores by game</p>
                            <div class="chart-container" style="height: 250px;">
                                <canvas id="gamePerformanceChart"></canvas>
                            </div>
                        </div>

                        <!-- Row 4: Weekly Pattern and Points Breakdown -->
                        <div class="chart-card">
                            <h4>📅 Weekly Pattern</h4>
                            <p class="chart-subtitle">Activities by day of week</p>
                            <div class="chart-container" style="height: 250px;">
                                <canvas id="weeklyHeatmap"></canvas>
                            </div>
                        </div>

                        <div class="chart-card">
                            <h4>💎 Points by Activity</h4>
                            <p class="chart-subtitle">Points breakdown by type</p>
                            <div class="chart-container" style="height: 250px;">
                                <canvas id="pointsByActivityChart"></canvas>
                            </div>
                        </div>
                    </div>
                ` : ''}
            </div>
            ` : ''}

            <!-- Distance Breakdown (only show for own stats) -->
            ${sessions.length > 0 ? `
            <div class="stats-section">
                <h3 class="stats-section-title">📍 Distance Breakdown</h3>
                <div class="distance-breakdown">
                    ${Object.entries(distanceRanges).map(([range, data]) => {
                        const percentage = parseFloat(data.percentage);
                        return `
                        <div class="distance-bar-container">
                            <div class="distance-label">${range}</div>
                            <div class="distance-bar-bg">
                                <div class="distance-bar" style="width: ${percentage}%"></div>
                            </div>
                            <div class="distance-stats">
                                <span class="distance-percentage">${data.percentage}%</span>
                                <span class="distance-makes">${data.makes}/${data.attempts}</span>
                            </div>
                        </div>
                    `}).join('')}
                </div>
            </div>
            ` : ''}

            <!-- Personal Bests Section -->
            ${isOwnStats ? this.renderPersonalBests(sessions, games, routines) : ''}

            <!-- Weather Analysis Section -->
            ${isOwnStats ? this.renderWeatherAnalysis(sessions, games, routines) : ''}

            <!-- Performance Trends Section -->
            ${isOwnStats && sessions.length >= 5 ? this.renderPerformanceTrends(sessions) : ''}
        `;
    }

    /**
     * Render Personal Bests section
     */
    renderPersonalBests(sessions, games, routines) {
        const bests = [];
        
        // Best session accuracy
        if (sessions.length > 0) {
            const bestSession = sessions.reduce((best, s) => {
                const accuracy = s.attempts > 0 ? (s.makes / s.attempts) * 100 : 0;
                const bestAccuracy = best.attempts > 0 ? (best.makes / best.attempts) * 100 : 0;
                return accuracy > bestAccuracy ? s : best;
            }, sessions[0]);
            
            if (bestSession && bestSession.attempts > 0) {
                const accuracy = ((bestSession.makes / bestSession.attempts) * 100).toFixed(1);
                bests.push({
                    icon: '🎯',
                    title: 'Best Session Accuracy',
                    value: `${accuracy}%`,
                    detail: `${bestSession.makes}/${bestSession.attempts} at ${bestSession.distance}ft`,
                    date: bestSession.date
                });
            }
            
            // Most makes in a session
            const mostMakes = sessions.reduce((best, s) => (s.makes || 0) > (best.makes || 0) ? s : best, sessions[0]);
            if (mostMakes && mostMakes.makes > 0) {
                bests.push({
                    icon: '🏆',
                    title: 'Most Makes (Session)',
                    value: mostMakes.makes,
                    detail: `${mostMakes.makes}/${mostMakes.attempts} at ${mostMakes.distance}ft`,
                    date: mostMakes.date
                });
            }
            
            // Longest distance with 50%+ accuracy
            const goodSessions = sessions.filter(s => s.attempts >= 5 && (s.makes / s.attempts) >= 0.5);
            if (goodSessions.length > 0) {
                const longestGood = goodSessions.reduce((best, s) => (s.distance || 0) > (best.distance || 0) ? s : best, goodSessions[0]);
                if (longestGood) {
                    bests.push({
                        icon: '📏',
                        title: 'Longest Distance (50%+)',
                        value: `${longestGood.distance}ft`,
                        detail: `${((longestGood.makes / longestGood.attempts) * 100).toFixed(1)}% accuracy`,
                        date: longestGood.date
                    });
                }
            }
        }
        
        // Best game score
        if (games.length > 0) {
            const bestGame = games.reduce((best, g) => (g.points || 0) > (best.points || 0) ? g : best, games[0]);
            if (bestGame && bestGame.points > 0) {
                bests.push({
                    icon: '🎮',
                    title: 'Best Game Score',
                    value: `${bestGame.points} pts`,
                    detail: bestGame.gameName || 'Game',
                    date: bestGame.date
                });
            }
        }
        
        // Best routine score
        if (routines.length > 0) {
            const bestRoutine = routines.reduce((best, r) => (r.points || 0) > (best.points || 0) ? r : best, routines[0]);
            if (bestRoutine && bestRoutine.points > 0) {
                bests.push({
                    icon: '📋',
                    title: 'Best Routine Score',
                    value: `${bestRoutine.points} pts`,
                    detail: bestRoutine.routineName || 'Routine',
                    date: bestRoutine.date
                });
            }
        }
        
        if (bests.length === 0) return '';
        
        return `
            <div class="stats-section">
                <h3 class="stats-section-title">🏅 Personal Bests</h3>
                <div class="personal-bests-grid">
                    ${bests.map(best => `
                        <div class="personal-best-card">
                            <div class="pb-icon">${best.icon}</div>
                            <div class="pb-content">
                                <div class="pb-title">${best.title}</div>
                                <div class="pb-value">${best.value}</div>
                                <div class="pb-detail">${best.detail}</div>
                                ${best.date ? `<div class="pb-date">${new Date(best.date).toLocaleDateString()}</div>` : ''}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    /**
     * Render Weather Analysis section
     */
    renderWeatherAnalysis(sessions, games, routines) {
        // Collect all activities with weather data
        const weatherActivities = [
            ...sessions.filter(s => s.weather).map(s => ({ 
                ...s, 
                type: 'session',
                accuracy: s.attempts > 0 ? (s.makes / s.attempts) * 100 : 0
            })),
            ...games.filter(g => g.weather).map(g => ({ ...g, type: 'game' })),
            ...routines.filter(r => r.weather).map(r => ({ ...r, type: 'routine' }))
        ];
        
        if (weatherActivities.length < 3) {
            return `
                <div class="stats-section">
                    <h3 class="stats-section-title">🌤️ Weather Analysis</h3>
                    <p class="empty-state">Need more activities with weather data (${weatherActivities.length}/3 minimum)</p>
                    <p class="form-hint">Enable weather tracking in Settings to see how conditions affect your performance.</p>
                </div>
            `;
        }
        
        // Group by weather condition
        const weatherGroups = {};
        weatherActivities.forEach(activity => {
            const condition = activity.weather.main || activity.weather.description || 'Unknown';
            if (!weatherGroups[condition]) {
                weatherGroups[condition] = {
                    activities: [],
                    totalAccuracy: 0,
                    totalPoints: 0,
                    count: 0
                };
            }
            weatherGroups[condition].activities.push(activity);
            weatherGroups[condition].count++;
            if (activity.accuracy) weatherGroups[condition].totalAccuracy += activity.accuracy;
            if (activity.points) weatherGroups[condition].totalPoints += activity.points;
        });
        
        // Group by temperature range
        const tempRanges = {
            'Cold (< 50°F)': { min: -100, max: 50, activities: [], avgAccuracy: 0 },
            'Cool (50-65°F)': { min: 50, max: 65, activities: [], avgAccuracy: 0 },
            'Warm (65-80°F)': { min: 65, max: 80, activities: [], avgAccuracy: 0 },
            'Hot (> 80°F)': { min: 80, max: 150, activities: [], avgAccuracy: 0 }
        };
        
        weatherActivities.forEach(activity => {
            const temp = activity.weather.temperature || activity.weather.temp;
            if (temp !== undefined) {
                for (const [range, data] of Object.entries(tempRanges)) {
                    if (temp >= data.min && temp < data.max) {
                        data.activities.push(activity);
                        break;
                    }
                }
            }
        });
        
        // Calculate averages
        Object.values(tempRanges).forEach(range => {
            if (range.activities.length > 0) {
                const sessionsInRange = range.activities.filter(a => a.type === 'session' && a.accuracy);
                if (sessionsInRange.length > 0) {
                    range.avgAccuracy = sessionsInRange.reduce((sum, a) => sum + a.accuracy, 0) / sessionsInRange.length;
                }
            }
        });
        
        // Find best conditions
        const bestCondition = Object.entries(weatherGroups)
            .filter(([_, data]) => data.count >= 2)
            .sort((a, b) => (b[1].totalAccuracy / b[1].count) - (a[1].totalAccuracy / a[1].count))[0];
        
        return `
            <div class="stats-section">
                <h3 class="stats-section-title">🌤️ Weather Analysis</h3>
                
                <div class="weather-analysis-grid">
                    <!-- Temperature Performance -->
                    <div class="weather-card">
                        <h4>🌡️ Performance by Temperature</h4>
                        <div class="temp-bars">
                            ${Object.entries(tempRanges).map(([range, data]) => {
                                const count = data.activities.length;
                                const avgAcc = data.avgAccuracy.toFixed(1);
                                const barWidth = count > 0 ? Math.min(100, data.avgAccuracy) : 0;
                                return `
                                    <div class="temp-bar-row">
                                        <span class="temp-label">${range}</span>
                                        <div class="temp-bar-bg">
                                            <div class="temp-bar" style="width: ${barWidth}%; background: ${this.getTempColor(range)};"></div>
                                        </div>
                                        <span class="temp-value">${count > 0 ? avgAcc + '%' : '-'}</span>
                                        <span class="temp-count">(${count})</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                    
                    <!-- Conditions Breakdown -->
                    <div class="weather-card">
                        <h4>☁️ Performance by Conditions</h4>
                        <div class="conditions-list">
                            ${Object.entries(weatherGroups)
                                .sort((a, b) => b[1].count - a[1].count)
                                .slice(0, 5)
                                .map(([condition, data]) => {
                                    const avgAcc = data.count > 0 ? (data.totalAccuracy / data.count).toFixed(1) : '0.0';
                                    return `
                                        <div class="condition-row">
                                            <span class="condition-icon">${this.getWeatherEmoji({ main: condition })}</span>
                                            <span class="condition-name">${condition}</span>
                                            <span class="condition-accuracy">${avgAcc}%</span>
                                            <span class="condition-count">${data.count} sessions</span>
                                        </div>
                                    `;
                                }).join('')}
                        </div>
                    </div>
                </div>
                
                ${bestCondition ? `
                    <div class="weather-insight">
                        <span class="insight-icon">💡</span>
                        <span class="insight-text">You perform best in <strong>${bestCondition[0]}</strong> conditions with an average accuracy of <strong>${(bestCondition[1].totalAccuracy / bestCondition[1].count).toFixed(1)}%</strong></span>
                    </div>
                ` : ''}
            </div>
        `;
    }

    /**
     * Get color for temperature range
     */
    getTempColor(range) {
        if (range.includes('Cold')) return '#3b82f6';
        if (range.includes('Cool')) return '#22c55e';
        if (range.includes('Warm')) return '#f59e0b';
        if (range.includes('Hot')) return '#ef4444';
        return '#8b5cf6';
    }

    /**
     * Render Performance Trends section
     */
    renderPerformanceTrends(sessions) {
        if (sessions.length < 5) return '';
        
        // Sort sessions by date
        const sortedSessions = [...sessions].sort((a, b) => new Date(a.date) - new Date(b.date));
        
        // Calculate rolling averages (last 5 sessions)
        const recentSessions = sortedSessions.slice(-10);
        const olderSessions = sortedSessions.slice(-20, -10);
        
        // Calculate recent vs older averages
        const calcAvgAccuracy = (arr) => {
            if (arr.length === 0) return 0;
            const validSessions = arr.filter(s => s.attempts > 0);
            if (validSessions.length === 0) return 0;
            return validSessions.reduce((sum, s) => sum + (s.makes / s.attempts) * 100, 0) / validSessions.length;
        };
        
        const recentAvg = calcAvgAccuracy(recentSessions);
        const olderAvg = calcAvgAccuracy(olderSessions);
        const trend = recentAvg - olderAvg;
        
        // Calculate by distance trends
        const distanceTrends = {};
        sortedSessions.forEach(s => {
            const dist = s.distance || 'Unknown';
            if (!distanceTrends[dist]) {
                distanceTrends[dist] = { sessions: [], recentAvg: 0, olderAvg: 0 };
            }
            distanceTrends[dist].sessions.push(s);
        });
        
        // Calculate trends per distance
        Object.values(distanceTrends).forEach(data => {
            const sorted = data.sessions.sort((a, b) => new Date(a.date) - new Date(b.date));
            const mid = Math.floor(sorted.length / 2);
            data.olderAvg = calcAvgAccuracy(sorted.slice(0, mid));
            data.recentAvg = calcAvgAccuracy(sorted.slice(mid));
        });
        
        // Weekly activity trend
        const weeklyActivity = {};
        const now = new Date();
        sortedSessions.forEach(s => {
            const sessionDate = new Date(s.date);
            const weeksAgo = Math.floor((now - sessionDate) / (7 * 24 * 60 * 60 * 1000));
            if (weeksAgo <= 8) {
                const weekKey = `Week ${8 - weeksAgo}`;
                weeklyActivity[weekKey] = (weeklyActivity[weekKey] || 0) + 1;
            }
        });
        
        return `
            <div class="stats-section">
                <h3 class="stats-section-title">📈 Performance Trends</h3>
                
                <div class="trends-grid">
                    <!-- Overall Trend -->
                    <div class="trend-card ${trend > 0 ? 'trend-up' : trend < 0 ? 'trend-down' : ''}">
                        <div class="trend-header">
                            <span class="trend-icon">${trend > 0 ? '📈' : trend < 0 ? '📉' : '➡️'}</span>
                            <span class="trend-title">Overall Accuracy Trend</span>
                        </div>
                        <div class="trend-value">
                            ${trend > 0 ? '+' : ''}${trend.toFixed(1)}%
                        </div>
                        <div class="trend-detail">
                            Last 10 sessions vs previous 10
                        </div>
                        <div class="trend-comparison">
                            <span>Recent: ${recentAvg.toFixed(1)}%</span>
                            <span>Previous: ${olderAvg.toFixed(1)}%</span>
                        </div>
                    </div>
                    
                    <!-- Activity Trend -->
                    <div class="trend-card">
                        <div class="trend-header">
                            <span class="trend-icon">📅</span>
                            <span class="trend-title">Weekly Activity</span>
                        </div>
                        <div class="weekly-bars">
                            ${[1, 2, 3, 4, 5, 6, 7, 8].map(week => {
                                const count = weeklyActivity[`Week ${week}`] || 0;
                                const height = Math.min(100, count * 20);
                                return `
                                    <div class="week-bar-container">
                                        <div class="week-bar" style="height: ${height}%;" title="${count} sessions"></div>
                                        <span class="week-label">${week === 8 ? 'Now' : week === 1 ? '8w' : ''}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                </div>
                
                <!-- Distance-specific trends -->
                <div class="distance-trends">
                    <h4>Trends by Distance</h4>
                    <div class="distance-trend-list">
                        ${Object.entries(distanceTrends)
                            .filter(([_, data]) => data.sessions.length >= 4)
                            .sort((a, b) => parseInt(a[0]) - parseInt(b[0]))
                            .map(([dist, data]) => {
                                const trend = data.recentAvg - data.olderAvg;
                                const trendClass = trend > 2 ? 'improving' : trend < -2 ? 'declining' : 'stable';
                                return `
                                    <div class="distance-trend-row ${trendClass}">
                                        <span class="dt-distance">${dist}ft</span>
                                        <span class="dt-trend">${trend > 0 ? '+' : ''}${trend.toFixed(1)}%</span>
                                        <span class="dt-icon">${trend > 2 ? '⬆️' : trend < -2 ? '⬇️' : '➡️'}</span>
                                        <span class="dt-current">${data.recentAvg.toFixed(1)}%</span>
                                    </div>
                                `;
                            }).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render game score modal
     */
    renderGameScoreModal() {
        const game = PUTTING_GAMES.find(g => g.id === this.state.selectedGameForScore);
        if (!game) return '';

        const currentUser = userManager.getCurrentUser();

        // Interactive games are handled in openGameScoreModal
        // This should never render for those games
        if (game.id === 'around_the_world' || game.id === 'horse' || game.id === 'ladder_challenge') {
            return '';
        }

        let formHTML = '';

        // Create form based on game type
        switch (game.scoring.type) {
            case 'time':
                formHTML = `
                    <div class="form-group">
                        <label for="gameTime">Completion Time (minutes)</label>
                        <input type="number" id="gameTime" min="1" max="120" step="0.5" required>
                        <p class="form-hint">Goal: ${game.scoring.goal}</p>
                    </div>
                `;
                break;
            case 'strokes':
                formHTML = `
                    <div class="form-group">
                        <label for="gameStrokes">Total Strokes</label>
                        <input type="number" id="gameStrokes" min="1" max="100" required>
                        <p class="form-hint">Goal: ${game.scoring.goal}</p>
                    </div>
                `;
                break;
            case 'points':
                formHTML = `
                    <div class="form-group">
                        <label for="gamePoints">Points Scored</label>
                        <input type="number" id="gamePoints" min="0" max="500" required>
                        <p class="form-hint">Goal: ${game.scoring.goal}</p>
                    </div>
                    <div class="form-group">
                        <label for="totalPutts">Total Putts Attempted</label>
                        <input type="number" id="totalPutts" min="1" max="200">
                    </div>
                `;
                break;
            case 'distance':
                formHTML = `
                    <div class="form-group">
                        <label for="maxDistance">Maximum Distance Reached (feet)</label>
                        <input type="number" id="maxDistance" min="10" max="100" step="5" required>
                        <p class="form-hint">Goal: ${game.scoring.goal}</p>
                    </div>
                    <div class="form-group">
                        <label for="totalRounds">Total Rounds Attempted</label>
                        <input type="number" id="totalRounds" min="1" max="20">
                    </div>
                `;
                break;
            case 'streak':
                formHTML = `
                    <div class="form-group">
                        <label for="bestStreak">Best Streak Achieved</label>
                        <input type="number" id="bestStreak" min="0" max="50" required>
                        <p class="form-hint">Goal: ${game.scoring.goal}</p>
                    </div>
                    <div class="form-group">
                        <label for="totalAttempts">Total Attempts</label>
                        <input type="number" id="totalAttempts" min="10" max="200">
                    </div>
                `;
                break;
            case 'elimination':
                formHTML = `
                    <div class="form-group">
                        <label>Did you win?</label>
                        <div class="radio-group">
                            <label class="radio-label">
                                <input type="radio" name="won" value="true" required> Yes, I won! 🎉
                            </label>
                            <label class="radio-label">
                                <input type="radio" name="won" value="false" required> No, I lost 😔
                            </label>
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="opponentName">Opponent Name (optional)</label>
                        <input type="text" id="opponentName" placeholder="Who did you play against?">
                    </div>
                `;
                break;
            case 'rotations':
                formHTML = `
                    <p class="form-description">Log each turn's results - enter makes out of attempts for each of the 10 turns</p>

                    <div class="rotations-grid-detailed">
                        ${Array.from({ length: 10 }, (_, i) => `
                            <div class="turn-input-group">
                                <label class="turn-label">Turn ${i + 1}</label>
                                <div class="turn-inputs">
                                    <div class="turn-field">
                                        <label for="turn${i + 1}Makes">Makes</label>
                                        <input type="number"
                                               id="turn${i + 1}Makes"
                                               class="turn-makes-input"
                                               min="0"
                                               max="100"
                                               required
                                               placeholder="0">
                                    </div>
                                    <span class="turn-separator">/</span>
                                    <div class="turn-field">
                                        <label for="turn${i + 1}Attempts">Attempts</label>
                                        <input type="number"
                                               id="turn${i + 1}Attempts"
                                               class="turn-attempts-input"
                                               min="1"
                                               max="100"
                                               value="10"
                                               required
                                               placeholder="10">
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>

                    <div class="form-group">
                        <label>Putting Distance (feet)</label>
                        ${this.renderDistanceSlider(20, 'gameDistSlider')}
                        <input type="hidden" id="puttingDistance" value="20">
                        <p class="form-hint">Goal: ${game.scoring.goal}</p>
                    </div>
                `;
                break;
            case 'percentage':
                formHTML = `
                    <div class="form-group">
                        <label for="totalMakes">Total Makes</label>
                        <input type="number" id="totalMakes" min="0" max="200" required>
                        <p class="form-hint">Goal: ${game.scoring.goal}</p>
                    </div>
                    <div class="form-group">
                        <label for="totalAttempts">Total Attempts</label>
                        <input type="number" id="totalAttempts" min="1" max="200" required>
                    </div>
                    <div class="form-group">
                        <label>Putting Distance (feet)</label>
                        ${this.renderDistanceSlider(20, 'gameDistSlider')}
                        <input type="hidden" id="puttingDistance" value="20">
                    </div>
                `;
                break;
        }

        return `
            <div class="modal-overlay" id="gameScoreModal">
                <div class="modal game-score-modal">
                    <div class="modal-header">
                        <h3>📊 Log Score: ${game.name}</h3>
                        <button type="button" class="close-modal-btn" id="closeGameScoreModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <form id="gameScoreForm" class="game-score-form">
                            ${formHTML}

                            <div class="form-group">
                                <label for="playerCount">Number of Players</label>
                                <input type="number" id="playerCount" min="1" max="10" value="1" required>
                                <p class="form-hint">Single player: 50 pts base | Multiplayer: 50 pts × number of players</p>
                            </div>

                            <div class="form-group" id="playerSelectGroup" style="display: none;">
                                <label for="scoringForPlayer">Who is this score for?</label>
                                <select id="scoringForPlayer" class="form-select">
                                    <option value="self">Myself (${currentUser?.displayName || 'Current User'})</option>
                                </select>
                                <p class="form-hint">Select the player who should receive the points for this game</p>
                            </div>

                            <div class="form-group">
                                <label for="gameNotes">Notes (optional)</label>
                                <textarea id="gameNotes" rows="3" placeholder="How did it go?"></textarea>
                            </div>

                            <div class="form-actions">
                                <button type="submit" class="btn btn-primary">Save Score</button>
                                <button type="button" class="btn btn-secondary" id="cancelGameScore">Cancel</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render routines panel
     */
    renderRoutines() {
        const { routineTab } = this.state;

        let html = `
            <div class="card routines-panel">
                <div class="header-flex">
                    <div class="title-with-icons">
                        <h3>📋 Practice Routines</h3>
                        <div class="section-icons">
                            ${this.renderSocialIcons('Routines')}
                        </div>
                    </div>
                </div>

                <!-- Routine Tabs -->
                <div class="sub-tabs">
                    <button class="sub-tab ${routineTab === 'suggested' ? 'active' : ''}" data-routine-tab="suggested">
                        Suggested
                    </button>
                    <button class="sub-tab ${routineTab === 'custom' ? 'active' : ''}" data-routine-tab="custom">
                        My Custom
                    </button>
                </div>
        `;

        // Render content based on active tab
        if (routineTab === 'suggested') {
            html += this.renderSuggestedRoutines();
        } else if (routineTab === 'custom') {
            html += this.renderCustomRoutines();
        }

        html += `</div>`;

        return html;
    }

    /**
     * Render suggested routines (original functionality)
     */
    renderSuggestedRoutines() {
        const difficultyLevels = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

        let html = `
            <div class="routine-tab-content">
                <div class="tab-header">
                    <p style="margin-bottom: 1rem; color: var(--text-primary, #e5e7eb);">Choose a routine to structure your practice session</p>
                    <button id="bulkLogRoutinesBtn" class="btn btn-secondary btn-small" style="background:linear-gradient(135deg,#1e3a5f,#2563eb);border-color:#2563eb;">
                        👥 Group Routines
                    </button>
                </div>
        `;

        // Render each difficulty level
        difficultyLevels.forEach(level => {
            const routinesInLevel = SUGGESTED_ROUTINES.filter(r => r.level === level);

            if (routinesInLevel.length === 0) return;

            const isCollapsed = this.state.collapsedCategories[`routine-${level}`];

            html += `
                <div class="routine-difficulty-section ${isCollapsed ? 'collapsed' : ''}">
                    <h4 class="difficulty-title clickable" data-category="routine-${level}">
                        <span class="category-toggle">${isCollapsed ? '▶' : '▼'}</span>
                        ${level}
                        <span class="difficulty-count">${routinesInLevel.length} routine${routinesInLevel.length > 1 ? 's' : ''}</span>
                    </h4>
                    <div class="routines-grid" style="display: ${isCollapsed ? 'none' : 'grid'}">
                        ${routinesInLevel.map(routine => `
                            <div class="routine-card">
                                <div class="routine-header">
                                    <h4>${routine.name}</h4>
                                    <span class="routine-badge">${routine.level}</span>
                                </div>
                                <p class="routine-description">${routine.description}</p>
                                <div class="routine-meta">
                                    <span>⏱️ ${routine.duration}</span>
                                    <span>📍 ${routine.drills.length} drills</span>
                                </div>
                                <div class="routine-drills">
                                    ${routine.drills.map((drill, idx) => `
                                        <div class="drill-item">
                                            <strong>${idx + 1}. ${drill.distance}ft - ${drill.attempts} attempts</strong>
                                            <p>${drill.description}</p>
                                        </div>
                                    `).join('')}
                                </div>
                                <div class="routine-actions">
                                    <button class="btn btn-primary log-routine-btn" data-routine="${routine.id}">
                                        📊 Log Routine
                                    </button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        });

        html += `</div>`;
        return html;
    }

    /**
     * Render custom routines
     */
    renderCustomRoutines() {
        const { customRoutines } = this.state;

        let html = `
            <div class="routine-tab-content">
                <div class="tab-header">
                    <p style="margin-bottom: 1rem; color: var(--text-primary, #e5e7eb);">Create and manage your own custom routines</p>
                    <button id="createRoutineBtn" class="btn btn-primary">
                        + Create Custom Routine
                    </button>
                </div>
        `;

        if (!customRoutines || customRoutines.length === 0) {
            html += `
                <div class="empty-state">
                    <p>🏗️ You haven't created any custom routines yet.</p>
                    <p>Click "Create Custom Routine" to build your own practice plan!</p>
                </div>
            `;
        } else {
            html += `
                <div class="routines-grid">
                    ${customRoutines.map(routine => `
                        <div class="routine-card custom-routine">
                            <div class="routine-header">
                                <h4>${routine.name}</h4>
                                <span class="routine-badge">${routine.level}</span>
                            </div>
                            <p class="routine-description">${routine.description}</p>
                            <div class="routine-meta">
                                <span>⏱️ ${routine.estimatedDuration}</span>
                                <span>📍 ${routine.drills.length} drills</span>
                                ${routine.isPublic ? '<span>🌍 Public</span>' : '<span>🔒 Private</span>'}
                            </div>
                            ${routine.isPublic ? `
                                <div class="routine-stats">
                                    <span>⭐ ${routine.averageRating?.toFixed(1) || 'N/A'}</span>
                                    <span>♥️ ${routine.favorites || 0}</span>
                                    <span>✅ ${routine.timesCompleted || 0} completions</span>
                                </div>
                            ` : ''}
                            <div class="routine-drills">
                                ${routine.drills.map((drill, idx) => `
                                    <div class="drill-item">
                                        <strong>${idx + 1}. ${drill.distance}ft - ${drill.attempts} attempts</strong>
                                        ${drill.description ? `<p>${drill.description}</p>` : ''}
                                    </div>
                                `).join('')}
                            </div>
                            <div class="routine-actions">
                                <button class="btn btn-primary log-custom-routine-btn" data-routine-id="${routine.id}">
                                    📊 Log Routine
                                </button>
                                <button class="btn btn-secondary edit-custom-routine-btn" data-routine-id="${routine.id}">
                                    ✏️ Edit
                                </button>
                                <button class="btn btn-danger delete-custom-routine-btn" data-routine-id="${routine.id}">
                                    🗑️ Delete
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        html += `</div>`;
        return html;
    }

    /**
     * Render community routines
     */
    renderCommunityRoutines() {
        const { communityRoutines, favoriteRoutineIds } = this.state;

        let html = `
            <div class="routine-tab-content">
                <div class="tab-header">
                    <p style="margin-bottom: 1rem; color: var(--text-primary, #e5e7eb);">Discover and try routines shared by the community</p>
                    <div class="filters">
                        <select id="communityLevelFilter" class="filter-select">
                            <option value="">All Levels</option>
                            <option value="Beginner">Beginner</option>
                            <option value="Intermediate">Intermediate</option>
                            <option value="Advanced">Advanced</option>
                            <option value="Expert">Expert</option>
                        </select>
                        <select id="communitySortFilter" class="filter-select">
                            <option value="averageRating">Top Rated</option>
                            <option value="timesCompleted">Most Popular</option>
                            <option value="createdAt">Newest</option>
                        </select>
                    </div>
                </div>
        `;

        if (!communityRoutines || communityRoutines.length === 0) {
            html += `
                <div class="empty-state">
                    <p>🌍 No community routines found.</p>
                    <p>Be the first to share a routine by creating one and making it public!</p>
                </div>
            `;
        } else {
            html += `
                <div class="routines-grid">
                    ${communityRoutines.map(routine => {
                        const isFavorite = favoriteRoutineIds.includes(routine.id);
                        return `
                        <div class="routine-card community-routine">
                            <div class="routine-header">
                                <h4>${routine.name}</h4>
                                <span class="routine-badge">${routine.level}</span>
                            </div>
                            <p class="routine-description">${routine.description}</p>
                            <div class="routine-meta">
                                <span>⏱️ ${routine.estimatedDuration}</span>
                                <span>📍 ${routine.drills.length} drills</span>
                                <span>👤 ${routine.creatorName}</span>
                            </div>
                            <div class="routine-stats">
                                <span>⭐ ${routine.averageRating?.toFixed(1) || '0.0'} (${routine.totalRatings || 0})</span>
                                <span>♥️ ${routine.favorites || 0}</span>
                                <span>✅ ${routine.timesCompleted || 0} completions</span>
                            </div>
                            ${routine.tags && routine.tags.length > 0 ? `
                                <div class="routine-tags">
                                    ${routine.tags.map(tag => `<span class="tag">${tag}</span>`).join('')}
                                </div>
                            ` : ''}
                            <div class="routine-drills">
                                ${routine.drills.map((drill, idx) => `
                                    <div class="drill-item">
                                        <strong>${idx + 1}. ${drill.distance}ft - ${drill.attempts} attempts</strong>
                                        ${drill.description ? `<p>${drill.description}</p>` : ''}
                                    </div>
                                `).join('')}
                            </div>
                            <div class="routine-actions">
                                <button class="btn btn-primary log-community-routine-btn" data-routine-id="${routine.id}">
                                    📊 Try It
                                </button>
                                <button class="btn btn-secondary rate-routine-btn" data-routine-id="${routine.id}">
                                    ⭐ Rate
                                </button>
                                <button class="btn btn-secondary ${isFavorite ? 'favorited' : ''} favorite-routine-btn" data-routine-id="${routine.id}">
                                    ${isFavorite ? '❤️ Favorited' : '♡ Favorite'}
                                </button>
                            </div>
                        </div>
                    `;
                    }).join('')}
                </div>
            `;
        }

        html += `</div>`;
        return html;
    }

    /**
     * Render games grid
     */
    renderGames() {
        const { gameTab } = this.state;

        let html = `
            <div class="card games-panel">
                <div class="header-flex">
                    <div class="title-with-icons">
                        <h3>🎮 Putting Games</h3>
                        <div class="section-icons">
                            ${this.renderSocialIcons('Games')}
                        </div>
                    </div>
                    <button id="bulkLogGamesBtn" class="btn btn-secondary btn-small" style="background:linear-gradient(135deg,#1e3a5f,#2563eb);border-color:#2563eb;">
                        👥 Group Games
                    </button>
                </div>

                <!-- Game Tabs -->
                <div class="sub-tabs">
                    <button class="sub-tab ${gameTab === 'built-in' ? 'active' : ''}" data-game-tab="built-in">
                        Built-In Games
                    </button>
                    <button class="sub-tab ${gameTab === 'custom' ? 'active' : ''}" data-game-tab="custom">
                        My Custom
                    </button>
                </div>
        `;

        // Render content based on active tab
        if (gameTab === 'built-in') {
            html += this.renderBuiltInGames();
        } else if (gameTab === 'custom') {
            html += this.renderCustomGames();
        }

        html += `</div>`;
        return html;
    }

    /**
     * Render built-in games
     */
    renderBuiltInGames() {
        return `
            <div class="games-grid">
                ${PUTTING_GAMES.map(game => {
                    const isInteractive = ['around_the_world', 'horse', 'ladder_challenge', 'par_game', 'perfect_10', 'points_poker', 'putt_100_by_10', 'putt_100_by_5', 'putt_100_by_2', 'joes_monday_night', 'putting_tournament'].includes(game.id);

                    return `
                    <div class="game-card">
                        <div class="game-header">
                            <h3>${game.name}</h3>
                            <span class="game-badge ${game.difficulty.toLowerCase()}">${game.difficulty}</span>
                        </div>
                        <p class="game-description">${game.description}</p>
                        <div class="game-meta">
                            <span>⏱️ ${game.duration}</span>
                        </div>

                        <div class="game-details ${this.state.selectedGame === game.id ? 'expanded' : ''}">
                            <h4>📋 Instructions:</h4>
                            <ol class="game-instructions">
                                ${game.instructions.map(instruction => `<li>${instruction}</li>`).join('')}
                            </ol>

                            <h4>🎯 Scoring:</h4>
                            <div class="game-scoring">
                                <p><strong>Type:</strong> ${game.scoring.type}</p>
                                <p><strong>Goal:</strong> ${game.scoring.goal}</p>
                                <p><strong>Points:</strong> ${game.scoring.points}</p>
                            </div>
                        </div>

                        <div class="game-actions">
                            <button class="btn btn-primary btn-small toggle-game-btn" data-game="${game.id}">
                                ${this.state.selectedGame === game.id ? 'Hide Details' : 'View Details'}
                            </button>
                            ${isInteractive ? `
                                <button class="btn btn-success btn-small play-game-btn" data-game="${game.id}">
                                    🎮 Play
                                </button>
                            ` : `
                                <button class="btn btn-primary btn-small log-score-btn" data-game="${game.id}">
                                    📊 Log Score
                                </button>
                            `}
                        </div>
                    </div>
                `;
                }).join('')}
            </div>
        `;
    }

    /**
     * Render custom games
     */
    renderCustomGames() {
        const { customGames } = this.state;

        let html = `
            <div class="game-tab-content">
                <div class="tab-header">
                    <p style="margin-bottom: 1rem; color: var(--text-primary, #e5e7eb);">Create and manage your own custom games</p>
                    <button id="createGameBtn" class="btn btn-primary">
                        + Create Custom Game
                    </button>
                </div>
        `;

        if (!customGames || customGames.length === 0) {
            html += `
                <div class="empty-state">
                    <p>🎮 You haven't created any custom games yet.</p>
                    <p>Click "Create Custom Game" to design your own putting challenge!</p>
                </div>
            `;
        } else {
            html += `
                <div class="games-grid">
                    ${customGames.map(game => `
                        <div class="game-card custom-game">
                            <div class="game-header">
                                <h4>${game.name}</h4>
                                <span class="game-badge">${game.difficulty}</span>
                            </div>
                            <p class="game-description">${game.description}</p>
                            <div class="game-meta">
                                <span>⏱️ ${game.duration}</span>
                                <span>👥 ${game.minPlayers}-${game.maxPlayers} players</span>
                                ${game.isPublic ? '<span>🌍 Public</span>' : '<span>🔒 Private</span>'}
                            </div>
                            <div class="game-details ${this.state.selectedGame === game.id ? 'expanded' : ''}">
                                <h4>📋 Instructions:</h4>
                                <ol class="game-instructions">
                                    ${game.instructions.map(instruction => `<li>${instruction}</li>`).join('')}
                                </ol>
                                <h4>🎯 Scoring:</h4>
                                <div class="game-scoring">
                                    <p><strong>Type:</strong> ${game.scoring.type}</p>
                                    <p><strong>Goal:</strong> ${game.scoring.goal}</p>
                                </div>
                            </div>
                            <div class="game-actions">
                                <button class="btn btn-primary btn-small toggle-game-btn" data-game="${game.id}">
                                    ${this.state.selectedGame === game.id ? 'Hide Details' : 'View Details'}
                                </button>
                                <button class="btn btn-success btn-small log-custom-game-btn" data-game-id="${game.id}">
                                    📊 Log Score
                                </button>
                                <button class="btn btn-secondary btn-small edit-custom-game-btn" data-game-id="${game.id}">
                                    ✏️ Edit
                                </button>
                                <button class="btn btn-danger btn-small delete-custom-game-btn" data-game-id="${game.id}">
                                    🗑️ Delete
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        html += `</div>`;
        return html;
    }

    /**
     * Render community games
     */
    renderCommunityGames() {
        const { communityGames } = this.state;

        let html = `
            <div class="game-tab-content">
                <div class="tab-header">
                    <p style="margin-bottom: 1rem; color: var(--text-primary, #e5e7eb);">Discover and play games created by the community</p>
                </div>
        `;

        if (!communityGames || communityGames.length === 0) {
            html += `
                <div class="empty-state">
                    <p>🌍 No community games available yet.</p>
                    <p>Be the first to create and share a game!</p>
                </div>
            `;
        } else {
            html += `
                <div class="games-grid">
                    ${communityGames.map(game => `
                        <div class="game-card community-game">
                            <div class="game-header">
                                <h4>${game.name}</h4>
                                <span class="game-badge">${game.difficulty}</span>
                            </div>
                            <p class="game-description">${game.description}</p>
                            <div class="game-meta">
                                <span>⏱️ ${game.duration}</span>
                                <span>👥 ${game.minPlayers}-${game.maxPlayers} players</span>
                                <span>👤 ${game.createdByName || 'Anonymous'}</span>
                            </div>
                            <div class="game-details ${this.state.selectedGame === game.id ? 'expanded' : ''}">
                                <h4>📋 Instructions:</h4>
                                <ol class="game-instructions">
                                    ${game.instructions.map(instruction => `<li>${instruction}</li>`).join('')}
                                </ol>
                                <h4>🎯 Scoring:</h4>
                                <div class="game-scoring">
                                    <p><strong>Type:</strong> ${game.scoring.type}</p>
                                    <p><strong>Goal:</strong> ${game.scoring.goal}</p>
                                </div>
                            </div>
                            <div class="game-actions">
                                <button class="btn btn-primary btn-small toggle-game-btn" data-game="${game.id}">
                                    ${this.state.selectedGame === game.id ? 'Hide Details' : 'View Details'}
                                </button>
                                <button class="btn btn-success btn-small log-community-game-btn" data-game-id="${game.id}">
                                    📊 Log Score
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        html += `</div>`;
        return html;
    }

    /**
     * Attach event listeners for login screen
     */
    attachLoginListeners() {
        // Detect iOS
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        const isInStandaloneMode = ('standalone' in window.navigator) && (window.navigator.standalone);

        // PWA Install button on login screen (non-iOS)
        const pwaInstallBtnLogin = document.getElementById('pwaInstallBtnLogin');
        if (pwaInstallBtnLogin && window.deferredPrompt && !isIOS) {
            pwaInstallBtnLogin.style.display = 'inline-block';
            pwaInstallBtnLogin.addEventListener('click', async () => {
                if (!window.deferredPrompt) return;

                window.deferredPrompt.prompt();
                const { outcome } = await window.deferredPrompt.userChoice;

                if (outcome === 'accepted') {
                }

                window.deferredPrompt = null;
                pwaInstallBtnLogin.style.display = 'none';
            });
        }

        const loginBtn = document.getElementById('googleSignInBtn');
        if (loginBtn) {
            loginBtn.addEventListener('click', () => this.handleLogin());
        }

        const appleLoginBtn = document.getElementById('appleSignInBtn');
        if (appleLoginBtn) {
            appleLoginBtn.addEventListener('click', () => this.handleAppleLogin());
        }

        // Show email auth form button
        const showEmailBtn = document.getElementById('showEmailAuthBtn');
        if (showEmailBtn) {
            showEmailBtn.addEventListener('click', () => {
                this.state.showEmailAuth = true;
                this.render();
            });
        }

        // Email auth form - remove old listener by cloning
        const authForm = document.getElementById('authForm');
        if (authForm) {
            // Clone the form to remove all event listeners
            const newAuthForm = authForm.cloneNode(true);
            authForm.parentNode.replaceChild(newAuthForm, authForm);

            // Add listener to the new form
            newAuthForm.addEventListener('submit', (e) => this.handleEmailAuth(e));
        }

        // Forgot password: email a reset link to the address typed above
        const forgotLink = document.getElementById('forgotPasswordLink');
        if (forgotLink) {
            forgotLink.addEventListener('click', async (e) => {
                e.preventDefault();
                const email = document.getElementById('emailInput')?.value || '';
                try {
                    await authManager.sendPasswordReset(email);
                    this.showCustomAlert('If an account exists for that email, a password reset link is on its way. Check your spam folder too.', 'success');
                } catch (error) {
                    this.showCustomAlert(error.message, 'error');
                }
            });
        }

        // Toggle between sign in and sign up
        const toggleBtn = document.getElementById('toggleAuthMode');
        if (toggleBtn) {
            // Clone to remove old listeners
            const newToggleBtn = toggleBtn.cloneNode(true);
            toggleBtn.parentNode.replaceChild(newToggleBtn, toggleBtn);

            // Add listener to new button
            newToggleBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.state.isSignUp = !this.state.isSignUp;
                this.render();
            });
        }
    }

    /**
     * Attach event listeners for main app
     */
    attachEventListeners() {
        // Floating dark mode FAB (bottom-left) — injected once, persists across renders
        if (!document.getElementById('dmFab')) {
            const fab = document.createElement('button');
            fab.id = 'dmFab';
            fab.className = 'dm-fab';
            fab.title = 'Toggle Dark Mode';
            fab.textContent = this.state.darkMode ? '☀️' : '🌙';
            fab.addEventListener('click', () => {
                this.state.darkMode = !this.state.darkMode;
                localStorage.setItem('darkMode', this.state.darkMode);
                document.body.classList.toggle('dark-mode', this.state.darkMode);
                fab.textContent = this.state.darkMode ? '☀️' : '🌙';
                // Sync profile panel toggle if open
                const profileToggle = document.getElementById('darkModeToggle');
                if (profileToggle) {
                    profileToggle.classList.toggle('active', this.state.darkMode);
                    const label = profileToggle.querySelector('.dm-toggle-label');
                    if (label) label.textContent = this.state.darkMode ? '🌙 On' : '☀️ Off';
                }
            });
            document.body.appendChild(fab);
        }

        // Apply dark mode on load
        if (this.state.darkMode) {
            document.body.classList.add('dark-mode');
        }

        // Apply background on load
        const currentUser = userManager.getCurrentUser();
        backgroundManager.init(currentUser);

        // Streak warning - Practice Now button
        const practiceNowBtn = document.getElementById('practiceNowBtn');
        if (practiceNowBtn) {
            practiceNowBtn.addEventListener('click', () => {
                this.openSimpleScorer();
            });
        }

        // View Insights button
        const viewInsightsBtn = document.getElementById('viewInsightsBtn');
        if (viewInsightsBtn) {
            viewInsightsBtn.addEventListener('click', () => {
                this.state.showInsightsModal = true;
                this.render();
            });
        }

        // View Coaching button (in stats)
        const viewCoachingBtn = document.getElementById('viewCoachingBtn');
        if (viewCoachingBtn) {
            viewCoachingBtn.addEventListener('click', () => {
                this.showCoachingModal();
            });
        }

        // Work On card click - open coaching modal
        const workOnCard = document.getElementById('workOnCard');
        if (workOnCard) {
            workOnCard.addEventListener('click', () => {
                this.showCoachingModal();
            });
        }

        // Close Insights modal
        const closeInsightsModal = document.getElementById('closeInsightsModal');
        if (closeInsightsModal) {
            closeInsightsModal.addEventListener('click', () => {
                this.state.showInsightsModal = false;
                this.render();
            });
        }

        // Insights modal overlay click to close
        const insightsModalOverlay = document.getElementById('insightsModalOverlay');
        if (insightsModalOverlay) {
            insightsModalOverlay.addEventListener('click', (e) => {
                if (e.target === insightsModalOverlay) {
                    this.state.showInsightsModal = false;
                    this.render();
                }
            });
        }

        // Start suggested routine button
        const startSuggestedRoutine = document.getElementById('startSuggestedRoutine');
        if (startSuggestedRoutine) {
            startSuggestedRoutine.addEventListener('click', () => {
                const routineId = startSuggestedRoutine.dataset.routineId;
                this.state.showInsightsModal = false;
                this.state.currentView = 'routines';
                // Find and highlight the routine
                this.render();
                // Scroll to the routine after render
                setTimeout(() => {
                    const routineCard = document.querySelector(`[data-routine-id="${routineId}"]`);
                    if (routineCard) {
                        routineCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        routineCard.classList.add('highlight-routine');
                        setTimeout(() => routineCard.classList.remove('highlight-routine'), 2000);
                    }
                }, 100);
            });
        }

        // Activity Feed toggle
        const activityFeedToggle = document.getElementById('activityFeedToggle');
        if (activityFeedToggle) {
            activityFeedToggle.addEventListener('click', () => {
                this.state.showActivityFeed = !this.state.showActivityFeed;
                this.render();
            });
        }

        // Close Activity Feed
        const closeActivityFeed = document.getElementById('closeActivityFeed');
        if (closeActivityFeed) {
            closeActivityFeed.addEventListener('click', () => {
                this.state.showActivityFeed = false;
                this.render();
            });
        }

        // Reaction buttons
        document.querySelectorAll('.reaction-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const activityId = btn.dataset.activityId;
                const reaction = btn.dataset.reaction;
                const user = userManager.getCurrentUser();
                if (user && activityId && reaction) {
                    await storageManager.addReaction(activityId, user.id, reaction);
                    await this.loadSocialData();
                    this.render();
                }
            });
        });

        // Add reaction button (shows picker)
        document.querySelectorAll('.add-reaction-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const activityId = btn.dataset.activityId;
                // Toggle reaction picker
                const existingPicker = document.querySelector('.reaction-picker');
                if (existingPicker) existingPicker.remove();

                const picker = document.createElement('div');
                picker.className = 'reaction-picker show';
                picker.innerHTML = ['🔥', '👏', '💪', '🎯', '⭐', '❤️', '😮', '🙌'].map(r =>
                    `<button class="reaction-option" data-reaction="${r}" data-activity-id="${activityId}">${r}</button>`
                ).join('');
                btn.parentElement.appendChild(picker);

                // Handle reaction selection
                picker.querySelectorAll('.reaction-option').forEach(opt => {
                    opt.addEventListener('click', async () => {
                        const reaction = opt.dataset.reaction;
                        const user = userManager.getCurrentUser();
                        if (user) {
                            await storageManager.addReaction(activityId, user.id, reaction);
                            await this.loadSocialData();
                            this.render();
                        }
                    });
                });

                // Close picker on outside click
                setTimeout(() => {
                    document.addEventListener('click', function closePicker(e) {
                        if (!picker.contains(e.target)) {
                            picker.remove();
                            document.removeEventListener('click', closePicker);
                        }
                    });
                }, 100);
            });
        });

        // View/Add comments buttons
        document.querySelectorAll('.view-comments-btn, .add-comment-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.state.selectedActivityId = btn.dataset.activityId;
                this.state.showCommentsModal = true;
                this.render();
            });
        });

        // Close comments modal
        const closeCommentsModal = document.getElementById('closeCommentsModal');
        if (closeCommentsModal) {
            closeCommentsModal.addEventListener('click', () => {
                this.state.showCommentsModal = false;
                this.state.selectedActivityId = null;
                this.render();
            });
        }

        // Comments modal overlay click
        const commentsModalOverlay = document.getElementById('commentsModalOverlay');
        if (commentsModalOverlay) {
            commentsModalOverlay.addEventListener('click', (e) => {
                if (e.target === commentsModalOverlay) {
                    this.state.showCommentsModal = false;
                    this.state.selectedActivityId = null;
                    this.render();
                }
            });
        }

        // Submit comment
        const submitComment = document.getElementById('submitComment');
        if (submitComment) {
            submitComment.addEventListener('click', async () => {
                const text = document.getElementById('newCommentText')?.value?.trim();
                const activityId = submitComment.dataset.activityId;
                const user = userManager.getCurrentUser();

                if (text && activityId && user) {
                    await storageManager.addComment(activityId, user.id, text);
                    await this.loadSocialData();
                    this.render();
                    this.showToast({ type: 'success', title: 'Comment added!', duration: 2000 });
                }
            });
        }

        // H2H Challenge Modal handlers
        const closeH2HModal = document.getElementById('closeH2HModal');
        if (closeH2HModal) {
            closeH2HModal.addEventListener('click', () => {
                this.state.showH2HChallengeModal = false;
                this.state.h2hChallengeTarget = null;
                this.render();
            });
        }

        const cancelH2HChallenge = document.getElementById('cancelH2HChallenge');
        if (cancelH2HChallenge) {
            cancelH2HChallenge.addEventListener('click', () => {
                this.state.showH2HChallengeModal = false;
                this.state.h2hChallengeTarget = null;
                this.render();
            });
        }

        const sendH2HChallenge = document.getElementById('sendH2HChallenge');
        if (sendH2HChallenge) {
            sendH2HChallenge.addEventListener('click', async () => {
                const target = this.state.h2hChallengeTarget;
                const user = userManager.getCurrentUser();
                if (!target || !user) return;

                const type = document.getElementById('h2hChallengeType')?.value || 'points';
                const duration = parseInt(document.getElementById('h2hChallengeDuration')?.value) || 7;
                const message = document.getElementById('h2hChallengeMessage')?.value?.trim() || '';

                try {
                    await storageManager.createHeadToHeadChallenge({
                        fromUserId: user.id,
                        toUserId: target.id,
                        type,
                        duration,
                        message
                    });

                    this.state.showH2HChallengeModal = false;
                    this.state.h2hChallengeTarget = null;
                    await this.loadSocialData();
                    this.render();
                    this.showCustomAlert(`Challenge sent to ${target.displayName}! ⚔️`, 'success');
                } catch (error) {
                    console.error('Error sending H2H challenge:', error);
                    this.showCustomAlert('Failed to send challenge', 'error');
                }
            });
        }

        // H2H modal overlay click
        const h2hModalOverlay = document.getElementById('h2hChallengeModalOverlay');
        if (h2hModalOverlay) {
            h2hModalOverlay.addEventListener('click', (e) => {
                if (e.target === h2hModalOverlay) {
                    this.state.showH2HChallengeModal = false;
                    this.state.h2hChallengeTarget = null;
                    this.render();
                }
            });
        }

        // Accept/Decline H2H Challenge buttons
        document.querySelectorAll('.accept-h2h-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const challengeId = btn.dataset.id;
                await storageManager.respondToH2HChallenge(challengeId, true);
                await this.loadSocialData();
                this.render();
                this.showCustomAlert('Challenge accepted! Game on! ⚔️', 'success');
            });
        });

        document.querySelectorAll('.decline-h2h-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const challengeId = btn.dataset.id;
                await storageManager.respondToH2HChallenge(challengeId, false);
                await this.loadSocialData();
                this.render();
                this.showToast({ type: 'info', title: 'Challenge declined', duration: 2000 });
            });
        });

        // Delete/Cancel H2H Challenge button
        document.querySelectorAll('.delete-h2h-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const challengeId = btn.dataset.challengeId;
                if (await this.confirmAction('Are you sure you want to cancel this challenge?', { title: 'Cancel challenge', confirmText: 'Cancel challenge' })) {
                    await this.deleteH2HChallenge(challengeId);
                }
            });
        });

        // Detect iOS
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        const isInStandaloneMode = ('standalone' in window.navigator) && (window.navigator.standalone);

        // PWA Install button (non-iOS)
        const pwaInstallBtn = document.getElementById('pwaInstallBtn');
        if (pwaInstallBtn && window.deferredPrompt) {
            pwaInstallBtn.style.display = 'inline-block';
            pwaInstallBtn.addEventListener('click', async () => {
                if (!window.deferredPrompt) return;

                window.deferredPrompt.prompt();
                const { outcome } = await window.deferredPrompt.userChoice;

                if (outcome === 'accepted') {
                    this.showCustomAlert('App installed successfully! 🎉', 'success');
                }

                window.deferredPrompt = null;
                pwaInstallBtn.style.display = 'none';
            });
        }

        // iOS Install button (shows instructions)
        const pwaInstallBtnIOS = document.getElementById('pwaInstallBtnIOS');
        if (pwaInstallBtnIOS && isIOS && !isInStandaloneMode) {
            pwaInstallBtnIOS.style.display = 'inline-block';
            pwaInstallBtnIOS.addEventListener('click', () => this.showIOSInstructions());
        }

        // Logout button
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => this.handleLogout());
        }

        // Friends buttons (on all tabs)
        const friendsBtnIds = ['friendsBtn', 'friendsBtnRoutines', 'friendsBtnGames', 'friendsBtnLeaderboard', 'friendsBtnAchievements', 'friendsBtnStats'];
        friendsBtnIds.forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.addEventListener('click', () => {
                    this.state.showFriendsPanel = true;
                    this.state.showNotificationsPanel = false;
                    this.render();
                });
            }
        });

        // Notifications buttons (on all tabs)
        const notificationsBtnIds = ['notificationsBtn', 'notificationsBtnRoutines', 'notificationsBtnGames', 'notificationsBtnLeaderboard', 'notificationsBtnAchievements', 'notificationsBtnStats'];
        notificationsBtnIds.forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.addEventListener('click', () => {
                    this.state.showNotificationsPanel = true;
                    this.state.showFriendsPanel = false;
                    this.render();
                });
            }
        });

        // Season buttons (on all tabs) - opens Season Pass modal
        const seasonBtnIds = ['seasonBtn', 'seasonBtnRoutines', 'seasonBtnGames', 'seasonBtnLeaderboard', 'seasonBtnAchievements', 'seasonBtnStats'];
        seasonBtnIds.forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.addEventListener('click', () => {
                    this.state.showSeasonModal = true;
                    this.render();
                });
            }
        });



        // Close Friends panel
        const closeFriendsPanel = document.getElementById('closeFriendsPanel');
        const friendsPanelOverlay = document.getElementById('friendsPanelOverlay');
        if (closeFriendsPanel) {
            closeFriendsPanel.addEventListener('click', () => {
                this.state.showFriendsPanel = false;
                this.render();
            });
        }
        if (friendsPanelOverlay) {
            friendsPanelOverlay.addEventListener('click', (e) => {
                if (e.target === friendsPanelOverlay) {
                    this.state.showFriendsPanel = false;
                    this.render();
                }
            });
        }

        // Close Notifications panel
        const closeNotificationsPanel = document.getElementById('closeNotificationsPanel');
        const notificationsPanelOverlay = document.getElementById('notificationsPanelOverlay');
        if (closeNotificationsPanel) {
            closeNotificationsPanel.addEventListener('click', () => {
                this.state.showNotificationsPanel = false;
                this.render();
            });
        }
        if (notificationsPanelOverlay) {
            notificationsPanelOverlay.addEventListener('click', (e) => {
                if (e.target === notificationsPanelOverlay) {
                    this.state.showNotificationsPanel = false;
                    this.render();
                }
            });
        }

        // Mark all notifications read
        const markAllReadBtn = document.getElementById('markAllReadBtn');
        if (markAllReadBtn) {
            markAllReadBtn.addEventListener('click', () => {
                // Mark all as read
                if (this.state.allNotifications) {
                    this.state.allNotifications.forEach(n => n.read = true);
                }
                this.state.unreadNotifications = [];
                this.render();
            });
        }

        // Clear old notifications
        const clearOldNotificationsBtn = document.getElementById('clearOldNotificationsBtn');
        if (clearOldNotificationsBtn) {
            clearOldNotificationsBtn.addEventListener('click', () => {
                // Keep only unread and last 5 read
                const unread = this.state.allNotifications?.filter(n => !n.read) || [];
                const read = this.state.allNotifications?.filter(n => n.read).slice(0, 5) || [];
                this.state.allNotifications = [...unread, ...read];
                this.render();
            });
        }

        // Friend search in slide-out panel (uses different IDs than profile modal)
        const panelSearchFriendBtn = document.getElementById('panelSearchFriendBtn');
        const panelFriendSearchInput = document.getElementById('panelFriendSearchInput');
        if (panelSearchFriendBtn && panelFriendSearchInput) {
            panelSearchFriendBtn.addEventListener('click', () => this.searchForFriend(panelFriendSearchInput.value));
            panelFriendSearchInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') this.searchForFriend(panelFriendSearchInput.value);
            });
        }

        // Accept/Decline friend requests
        document.querySelectorAll('.accept-friend-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.target.dataset.id;
                this.acceptFriendRequest(friendId);
            });
        });
        document.querySelectorAll('.decline-friend-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.target.dataset.id;
                this.declineFriendRequest(friendId);
            });
        });

        // Challenge friend
        document.querySelectorAll('.challenge-friend-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.target.dataset.id || e.target.closest('button').dataset.id;
                this.openChallengeModal(friendId);
            });
        });

        // View friend stats
        document.querySelectorAll('.view-friend-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.target.dataset.id || e.target.closest('button').dataset.id;
                this.viewFriendStats(friendId);
            });
        });

        // Compare with friend
        document.querySelectorAll('.compare-friend-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.target.dataset.id || e.target.closest('button').dataset.id;
                this.showFriendComparison(friendId);
            });
        });

        // Remove friend
        document.querySelectorAll('.remove-friend-btn[data-id]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.currentTarget.dataset.id;
                this.removeFriend(friendId);
            });
        });

        // Add friend from panel (uses same method as profile)
        document.querySelectorAll('.add-friend-panel-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.target.dataset.id || e.target.closest('button').dataset.id;
                this.handleAddFriendFromPanel(friendId);
            });
        });

        // Accept/Decline challenges
        document.querySelectorAll('.accept-challenge-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const challengeId = e.target.dataset.id;
                this.acceptChallenge(challengeId);
            });
        });
        document.querySelectorAll('.decline-challenge-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const challengeId = e.target.dataset.id;
                this.declineChallenge(challengeId);
            });
        });

        // Quit challenge button
        document.querySelectorAll('.quit-challenge-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const challengeId = e.target.dataset.id || e.target.closest('button').dataset.id;
                this.quitChallenge(challengeId);
            });
        });

        // Challenge modal
        const closeChallengeModal = document.getElementById('closeChallengeModal');
        const cancelChallengeBtn = document.getElementById('cancelChallengeBtn');
        const sendChallengeBtn = document.getElementById('sendChallengeBtn');
        const challengeModal = document.getElementById('challengeModal');

        if (closeChallengeModal) {
            closeChallengeModal.addEventListener('click', () => {
                this.state.showChallengeModal = false;
                this.state.challengeTarget = null;
                this.render();
            });
        }
        if (cancelChallengeBtn) {
            cancelChallengeBtn.addEventListener('click', () => {
                this.state.showChallengeModal = false;
                this.state.challengeTarget = null;
                this.render();
            });
        }
        if (sendChallengeBtn) {
            sendChallengeBtn.addEventListener('click', () => {
                // Get values from form
                this.state.challengeType = document.getElementById('challengeType').value;
                this.state.challengeDuration = parseInt(document.getElementById('challengeDuration').value);
                this.state.challengeWager = parseInt(document.getElementById('challengeWager').value) || 0;
                this.sendChallenge();
            });
        }
        if (challengeModal) {
            challengeModal.addEventListener('click', (e) => {
                if (e.target === challengeModal) {
                    this.state.showChallengeModal = false;
                    this.state.challengeTarget = null;
                    this.render();
                }
            });
        }

        // Feedback button
        const feedbackBtn = document.getElementById('feedbackBtn');
        if (feedbackBtn) {
            feedbackBtn.addEventListener('click', () => {
                this.state.showFeedbackModal = true;
                this.render();
            });
        }

        // Tutorial / Getting Started footer button
        const tutorialBtn = document.getElementById('tutorialBtn');
        if (tutorialBtn) {
            tutorialBtn.addEventListener('click', () => {
                this.state.showOnboarding = true;
                this.state.onboardingStep = 1;
                this.state.onboardingData = { displayName: userManager.getCurrentUser()?.displayName || '' };
                this.render();
            });
        }

        // Tutorial navigation
        const tutorialNext = document.getElementById('tutorialNext');
        if (tutorialNext) {
            tutorialNext.addEventListener('click', () => {
                this.state.tutorialStep++;
                this.render();
                setTimeout(() => initializeHotspots(), 100);
            });
        }

        const tutorialPrev = document.getElementById('tutorialPrev');
        if (tutorialPrev) {
            tutorialPrev.addEventListener('click', () => {
                this.state.tutorialStep--;
                this.render();
                setTimeout(() => initializeHotspots(), 100);
            });
        }

        const tutorialSkip = document.getElementById('tutorialSkip');
        if (tutorialSkip) {
            tutorialSkip.addEventListener('click', () => {
                this.state.showTutorial = false;
                this.state.tutorialStep = 1;
                this.render();
            });
        }

        const tutorialFinish = document.getElementById('tutorialFinish');
        if (tutorialFinish) {
            tutorialFinish.addEventListener('click', async () => {
                // Award tutorial_complete achievement
                await userManager.addAchievement('tutorial_complete');
                await userManager.reloadCurrentUser();

                // Close tutorial
                this.state.showTutorial = false;
                this.state.tutorialStep = 1;

                // Check for new achievements
                const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);

                // Show success message
                this.showToast({
                    type: 'success',
                    title: '🎉 Tutorial Complete!',
                    message: 'You earned 50 points! Start practicing to unlock more achievements.',
                    duration: 5000
                });

                this.render();

                // Show achievement if unlocked
                if (newAchievements && newAchievements.length > 0) {
                    setTimeout(() => {
                        this.showAchievementSplash(newAchievements[0]);
                    }, 500);
                }
            });
        }

        const tutorialClose = document.getElementById('tutorialClose');
        if (tutorialClose) {
            tutorialClose.addEventListener('click', () => {
                this.state.showTutorial = false;
                this.state.tutorialStep = 1;
                this.render();
            });
        }

        const closeTutorial = document.getElementById('closeTutorial');
        if (closeTutorial) {
            closeTutorial.addEventListener('click', () => {
                this.state.showTutorial = false;
                this.state.tutorialStep = 1;
                this.render();
            });
        }

        // Getting Started button — opens onboarding flow
        const gettingStartedBtn = document.getElementById('gettingStartedBtn');
        if (gettingStartedBtn) {
            gettingStartedBtn.addEventListener('click', () => {
                this.state.showOnboarding = true;
                this.state.onboardingStep = 1;
                this.state.onboardingData = { displayName: userManager.getCurrentUser()?.displayName || '' };
                this.render();
            });
        }

        // ── Onboarding Flow ──────────────────────────────────────────────
        const obClose = document.getElementById('obClose');
        if (obClose) {
            obClose.addEventListener('click', () => {
                this.state.showOnboarding = false;
                this.state.onboardingStep = 1;
                this.render();
            });
        }

        const obNext = document.getElementById('obNext');
        if (obNext) {
            obNext.addEventListener('click', async () => {
                const step = this.state.onboardingStep;
                // On step 3 (setup), capture name from input before advancing
                if (step === 3) {
                    const nameInput = document.getElementById('obDisplayName');
                    if (nameInput) {
                        this.state.onboardingData = {
                            ...this.state.onboardingData,
                            displayName: nameInput.value.trim()
                        };
                    }
                }
                if (step < ONBOARDING_STEPS) {
                    this.state.onboardingStep++;
                    this.render();
                }
            });
        }

        const obPrev = document.getElementById('obPrev');
        if (obPrev) {
            obPrev.addEventListener('click', () => {
                if (this.state.onboardingStep > 1) {
                    this.state.onboardingStep--;
                    this.render();
                }
            });
        }

        // Skill level buttons (step 3)
        document.querySelectorAll('.ob-skill-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.state.onboardingData = {
                    ...this.state.onboardingData,
                    skillLevel: btn.dataset.skill
                };
                // Re-render to show selected state without losing name input value
                const nameInput = document.getElementById('obDisplayName');
                const currentName = nameInput ? nameInput.value : (this.state.onboardingData.displayName || '');
                this.state.onboardingData.displayName = currentName;
                this.render();
            });
        });

        // Display name input → enable/disable Next button live
        const obNameInput = document.getElementById('obDisplayName');
        if (obNameInput) {
            obNameInput.addEventListener('input', (e) => {
                this.state.onboardingData = {
                    ...this.state.onboardingData,
                    displayName: e.target.value
                };
                const obNextBtn = document.getElementById('obNext');
                if (obNextBtn) obNextBtn.disabled = !e.target.value.trim();
            });
            // Focus the name field automatically on step 3
            setTimeout(() => obNameInput.focus(), 100);
        }

        // Finish / complete onboarding
        const obFinish = document.getElementById('obFinish');
        if (obFinish) {
            obFinish.addEventListener('click', async () => {
                const { displayName, skillLevel } = this.state.onboardingData;
                // Save profile updates
                const profileUpdates = {};
                if (displayName) profileUpdates.displayName = displayName;
                if (skillLevel) profileUpdates.skillLevel = skillLevel;
                if (Object.keys(profileUpdates).length > 0) {
                    await userManager.updateProfile(profileUpdates);
                }
                // Award tutorial_complete achievement (50 pts)
                await userManager.addAchievement('tutorial_complete');
                // Close onboarding
                this.state.showOnboarding = false;
                this.state.onboardingStep = 1;
                this.render();
            });
        }

        // Tab navigation
        const tabs = document.querySelectorAll('.tab');
        tabs.forEach(tab => {
            tab.addEventListener('click', async (e) => {
                await this.changeView(e.currentTarget.dataset.view);
            });
        });

        // Segmented sub-navigation (Sessions/Routines, Games/Challenges)
        document.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                await this.changeView(e.currentTarget.dataset.segView);
            });
        });

        // Home quick links
        document.querySelectorAll('.home-link').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                await this.changeView(e.currentTarget.dataset.view);
            });
        });

        // Floating Log button and Home "Log putts": open the same full-screen quick scorer
        // (big Make/Miss buttons) that the Practice tab's Add Session button opens.
        const openLogSheet = () => this.openSimpleScorer();
        document.getElementById('fabLogBtn')?.addEventListener('click', openLogSheet);
        document.getElementById('homeLogBtn')?.addEventListener('click', openLogSheet);

        // Leaderboard category tabs
        const leaderboardTabs = document.querySelectorAll('.leaderboard-tab');
        leaderboardTabs.forEach(tab => {
            tab.addEventListener('click', (e) => {
                this.state.leaderboardCategory = e.target.dataset.category;
                this.render();
            });
        });

        // Leaderboard TYPE tabs (Points/ELO/Teams)
        const leaderboardTypeTabs = document.querySelectorAll('.leaderboard-type-tab');
        leaderboardTypeTabs.forEach(tab => {
            tab.addEventListener('click', async (e) => {
                const tabType = e.target.dataset.lbType;
                this.state.leaderboardTab = tabType;
                
                // Reset show all state when switching tabs
                this.state.showAllPointsLeaderboard = false;
                this.state.showAllEloLeaderboard = false;
                this.state.showAllSeasonLeaderboard = false;
                this.state.showAllRatingLeaderboard = false;
                
                // Load Season XP leaderboard if needed
                if (tabType === 'seasonXp' && (!this.state.seasonXpLeaderboard || this.state.seasonXpLeaderboard.length === 0)) {
                    this.state.seasonXpLeaderboard = await teamsLeaguesManager.getSeasonXpLeaderboard(50);
                }

                // Load Putter Rating leaderboard if needed
                if (tabType === 'rating' && (!this.state.putterRatingLeaderboard || this.state.putterRatingLeaderboard.length === 0)) {
                    this.state.putterRatingLeaderboard = await teamsLeaguesManager.getPutterRatingLeaderboard(50);
                }
                
                this.render();
            });
        });

        // Show More/Less buttons for leaderboards
        document.querySelectorAll('.show-more-btn, .show-less-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const leaderboardType = e.target.dataset.leaderboard;
                const isShowMore = e.target.classList.contains('show-more-btn');
                
                switch(leaderboardType) {
                    case 'points':
                        this.state.showAllPointsLeaderboard = isShowMore;
                        break;
                    case 'elo':
                        this.state.showAllEloLeaderboard = isShowMore;
                        break;
                    case 'season':
                        this.state.showAllSeasonLeaderboard = isShowMore;
                        break;
                    case 'rating':
                        this.state.showAllRatingLeaderboard = isShowMore;
                        break;
                }
                
                this.render();
            });
        });

        // Season Pass button
        const seasonBtn = document.getElementById('seasonBtnLeaderboard');
        if (seasonBtn) {
            seasonBtn.addEventListener('click', () => {
                this.state.showSeasonModal = true;
                this.render();
            });
        }

        // Close Season Modal
        const closeSeasonModal = document.getElementById('closeSeasonModal');
        if (closeSeasonModal) {
            closeSeasonModal.addEventListener('click', () => {
                this.state.showSeasonModal = false;
                this.render();
            });
        }
        const seasonModalOverlay = document.getElementById('seasonModalOverlay');
        if (seasonModalOverlay) {
            seasonModalOverlay.addEventListener('click', (e) => {
                if (e.target === seasonModalOverlay) {
                    this.state.showSeasonModal = false;
                    this.render();
                }
            });
        }

        // Claim Season Reward buttons
        document.querySelectorAll('.claim-reward-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const level = parseInt(e.target.dataset.level);
                await this.claimSeasonReward(level);
            });
        });

        // Close Team Modal
        const closeTeamModal = document.getElementById('closeTeamModal');
        if (closeTeamModal) {
            closeTeamModal.addEventListener('click', () => {
                this.state.showTeamModal = false;
                this.render();
            });
        }
        const teamModalOverlay = document.getElementById('teamModalOverlay');
        if (teamModalOverlay) {
            teamModalOverlay.addEventListener('click', (e) => {
                if (e.target === teamModalOverlay) {
                    this.state.showTeamModal = false;
                    this.render();
                }
            });
        }

        // Create Team buttons
        const createTeamBtn = document.getElementById('createTeamBtn');
        const createTeamFromModal = document.getElementById('createTeamFromModal');
        [createTeamBtn, createTeamFromModal].forEach(btn => {
            if (btn) {
                btn.addEventListener('click', () => {
                    this.state.showTeamModal = false;
                    this.state.showCreateTeamModal = true;
                    this.render();
                });
            }
        });

        // Browse Teams buttons
        const browseTeamsBtn = document.getElementById('browseTeamsBtn');
        const browseTeamsFromModal = document.getElementById('browseTeamsFromModal');
        [browseTeamsBtn, browseTeamsFromModal].forEach(btn => {
            if (btn) {
                btn.addEventListener('click', async () => {
                    console.log('👀 Browse Teams clicked, loading public teams...');
                    this.state.publicTeams = await teamsLeaguesManager.getPublicTeams(20);
                    console.log('👀 Public teams loaded:', this.state.publicTeams);
                    this.state.showTeamModal = false;
                    this.state.showBrowseTeamsModal = true;
                    this.render();
                });
            }
        });

        // Close Browse Teams Modal
        const closeBrowseTeamsModal = document.getElementById('closeBrowseTeamsModal');
        if (closeBrowseTeamsModal) {
            closeBrowseTeamsModal.addEventListener('click', () => {
                this.state.showBrowseTeamsModal = false;
                this.render();
            });
        }
        const browseTeamsModalOverlay = document.getElementById('browseTeamsModalOverlay');
        if (browseTeamsModalOverlay) {
            browseTeamsModalOverlay.addEventListener('click', (e) => {
                if (e.target === browseTeamsModalOverlay) {
                    this.state.showBrowseTeamsModal = false;
                    this.render();
                }
            });
        }

        // Join Team buttons
        document.querySelectorAll('.btn-join-team').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const teamId = e.target.dataset.teamId;
                await this.joinTeam(teamId);
            });
        });

        // Create Team from Browse
        const createTeamFromBrowse = document.getElementById('createTeamFromBrowse');
        if (createTeamFromBrowse) {
            createTeamFromBrowse.addEventListener('click', () => {
                this.state.showBrowseTeamsModal = false;
                this.state.showCreateTeamModal = true;
                this.render();
            });
        }

        // View My Team button
        const viewMyTeamBtn = document.getElementById('viewMyTeamBtn');
        if (viewMyTeamBtn) {
            viewMyTeamBtn.addEventListener('click', async () => {
                // Load team activity when opening modal
                if (this.state.userTeam) {
                    this.state.teamActivity = await teamsLeaguesManager.getTeamActivity(this.state.userTeam.id);
                }
                this.state.showTeamModal = true;
                this.render();
            });
        }

        // Invite Member button (captain)
        const inviteMemberBtn = document.getElementById('inviteMemberBtn');
        if (inviteMemberBtn) {
            inviteMemberBtn.addEventListener('click', () => {
                this.state.showTeamInviteModal = true;
                this.render();
            });
        }

        // Close Team Invite Modal
        const closeTeamInviteModal = document.getElementById('closeTeamInviteModal');
        if (closeTeamInviteModal) {
            closeTeamInviteModal.addEventListener('click', () => {
                this.state.showTeamInviteModal = false;
                this.render();
            });
        }
        const teamInviteModalOverlay = document.getElementById('teamInviteModalOverlay');
        if (teamInviteModalOverlay) {
            teamInviteModalOverlay.addEventListener('click', (e) => {
                if (e.target === teamInviteModalOverlay) {
                    this.state.showTeamInviteModal = false;
                    this.render();
                }
            });
        }

        // Send Invite buttons
        document.querySelectorAll('.btn-send-invite').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const button = e.target.closest('.btn-send-invite');
                if (!button) return;
                const friendId = button.dataset.friendId;
                const friendName = button.dataset.friendName;
                console.log('📬 Sending invite to:', friendId, friendName);
                if (friendId && friendName) {
                    await this.sendTeamInvite(friendId, friendName);
                } else {
                    console.error('Missing friendId or friendName:', { friendId, friendName });
                }
            });
        });

        // Accept/Decline Invite buttons
        document.querySelectorAll('.btn-accept-invite').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const button = e.target.closest('.btn-accept-invite');
                if (!button) return;
                const inviteId = button.dataset.inviteId;
                console.log('✅ Accepting invite:', inviteId);
                if (inviteId) {
                    await this.acceptTeamInvite(inviteId);
                }
            });
        });
        document.querySelectorAll('.btn-decline-invite').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const button = e.target.closest('.btn-decline-invite');
                if (!button) return;
                const inviteId = button.dataset.inviteId;
                console.log('❌ Declining invite:', inviteId);
                if (inviteId) {
                    await this.declineTeamInvite(inviteId);
                }
            });
        });

        // Transfer Captain buttons
        document.querySelectorAll('.btn-transfer-captain').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const button = e.target.closest('.btn-transfer-captain');
                if (!button) return;
                const memberId = button.dataset.memberId;
                const memberName = button.dataset.memberName;
                console.log('👑 Transferring captain to:', memberId, memberName);
                if (memberId && memberName) {
                    if (await this.confirmAction(`Transfer captain role to ${memberName}? You will no longer be captain.`, { title: 'Transfer captain', confirmText: 'Transfer', type: 'warning' })) {
                        await this.transferCaptain(memberId);
                    }
                }
            });
        });

        // Leave Team button
        const leaveTeamBtn = document.getElementById('leaveTeamBtn');
        if (leaveTeamBtn) {
            leaveTeamBtn.addEventListener('click', async () => {
                if (await this.confirmAction('Are you sure you want to leave your team?', { title: 'Leave team', confirmText: 'Leave' })) {
                    await this.leaveTeam();
                }
            });
        }

        // Delete Team button (captain only)
        const deleteTeamBtn = document.getElementById('deleteTeamBtn');
        if (deleteTeamBtn) {
            deleteTeamBtn.addEventListener('click', async () => {
                if (await this.confirmAction('Are you sure you want to DELETE your team? This will remove all members and cannot be undone!', { title: 'Delete team', confirmText: 'Delete team' })) {
                    await this.deleteTeam();
                }
            });
        }

        // Close Create Team Modal
        const closeCreateTeamModal = document.getElementById('closeCreateTeamModal');
        const cancelCreateTeam = document.getElementById('cancelCreateTeam');
        [closeCreateTeamModal, cancelCreateTeam].forEach(btn => {
            if (btn) {
                btn.addEventListener('click', () => {
                    this.state.showCreateTeamModal = false;
                    this.render();
                });
            }
        });
        const createTeamModalOverlay = document.getElementById('createTeamModalOverlay');
        if (createTeamModalOverlay) {
            createTeamModalOverlay.addEventListener('click', (e) => {
                if (e.target === createTeamModalOverlay) {
                    this.state.showCreateTeamModal = false;
                    this.render();
                }
            });
        }

        // Icon picker in Create Team modal
        document.querySelectorAll('.icon-option').forEach(opt => {
            opt.addEventListener('click', (e) => {
                document.querySelectorAll('.icon-option').forEach(o => o.classList.remove('selected'));
                e.target.classList.add('selected');
            });
        });

        // Color picker in Create Team modal
        document.querySelectorAll('.color-option').forEach(opt => {
            opt.addEventListener('click', (e) => {
                document.querySelectorAll('.color-option').forEach(o => o.classList.remove('selected'));
                e.target.classList.add('selected');
            });
        });

        // Confirm Create Team
        const confirmCreateTeam = document.getElementById('confirmCreateTeam');
        if (confirmCreateTeam) {
            confirmCreateTeam.addEventListener('click', async () => {
                await this.handleCreateTeam();
            });
        }

        // Clickable player names in leaderboard
        const playerNames = document.querySelectorAll('.clickable-player-name');
        playerNames.forEach(name => {
            name.addEventListener('click', (e) => {
                const playerId = e.target.dataset.playerId;
                this.showPlayerRecentPractice(playerId);
            });
        });

        // H2H Challenge buttons in leaderboard
        document.querySelectorAll('.h2h-challenge-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const playerId = btn.dataset.playerId;
                const displayName = btn.dataset.displayName;
                const profilePictureURL = btn.dataset.profilePicture || null;
                const totalPoints = parseInt(btn.dataset.totalPoints) || 0;

                this.state.h2hChallengeTarget = {
                    id: playerId,
                    displayName,
                    profilePictureURL,
                    totalPoints
                };
                this.state.showH2HChallengeModal = true;
                this.render();
            });
        });

        // Gender filter toggles
        const genderToggles = document.querySelectorAll('.gender-toggle');
        genderToggles.forEach(toggle => {
            toggle.addEventListener('click', (e) => {
                this.state.leaderboardGenderFilter = e.target.dataset.gender;
                this.render();
            });
        });

        // Friends-only toggle
        const friendsToggle = document.querySelector('[data-lb-friends]');
        if (friendsToggle) {
            friendsToggle.addEventListener('click', () => {
                this.state.leaderboardFriendsOnly = !this.state.leaderboardFriendsOnly;
                this.render();
            });
        }

        // Rating tier filter buttons
        document.querySelectorAll('[data-lb-tier]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.state.leaderboardRatingTier = e.target.dataset.lbTier;
                this.render();
            });
        });

        // Add session button
        const addSessionBtn = document.getElementById('addSessionBtn');
        if (addSessionBtn) {
            addSessionBtn.addEventListener('click', () => this.openSimpleScorer());
        }

        // Group scorer button
        const groupScorerBtn = document.getElementById('groupScorerBtn');
        if (groupScorerBtn) {
            groupScorerBtn.addEventListener('click', () => this.openBulkLogWizard('session'));
        }

        // Group scorer event delegation
        const gsOverlay = document.getElementById('groupScorerOverlay');
        if (gsOverlay) {
            gsOverlay.addEventListener('click', (e) => {
                const t = e.target;
                const id = t.id || t.closest('[id]')?.id;
                if (id === 'gsClose' || id === 'gsCancel') { this.closeGroupScorer(); return; }
                if (id === 'gsStartScoring')  { this.groupScorerStartScoring(); return; }
                if (id === 'gsMakeBtn' || t.closest('#gsMakeBtn'))  { this.groupScorerMake(); return; }
                if (id === 'gsMissBtn' || t.closest('#gsMissBtn'))  { this.groupScorerMiss(); return; }
                if (id === 'gsUndo')           { this.groupScorerUndo(); return; }
                if (id === 'gsNextPlayer')     { this.groupScorerAdvancePlayer(); this._groupScorerUpdateUI(); return; }
                if (id === 'gsSubmit')         { this.groupScorerSubmit(); return; }
                if (id === 'gsDone')           { this.closeGroupScorer(); return; }
                if (id === 'gsTimerToggle') {
                    if (this.state.groupScorerTimerRunning) this.groupScorerPauseTimer();
                    else this.groupScorerStartTimer();
                    return;
                }
                // Player pill tap
                const pill = t.closest('.gs-pill');
                if (pill) { this.groupScorerSetActivePlayer(pill.dataset.pid); return; }
                // Player row tap in setup
                const row = t.closest('.gs-player-row');
                if (row) {
                    const pid = row.dataset.gsPlayerId;
                    const isSelf = row.dataset.gsIsSelf === 'true';
                    if (isSelf) return; // can't deselect self
                    const already = this.state.groupScorerPlayers.find(p => p.id === pid);
                    if (already) {
                        this.state.groupScorerPlayers = this.state.groupScorerPlayers.filter(p => p.id !== pid);
                    } else {
                        this.state.groupScorerPlayers.push({
                            id: pid,
                            displayName: row.dataset.gsPlayerName || pid,
                            photoURL: row.dataset.gsPlayerPhoto || null
                        });
                    }
                    this.render();
                    return;
                }
            });

            // Distance slider for group scorer
            this.initDistanceSlider('gsSlider', (d) => {
                this.state.groupScorerDistance = d;
            }, this.state.groupScorerDistance || 20);

            // Auto-advance checkbox
            const autoAdv = document.getElementById('gsAutoAdvance');
            if (autoAdv) {
                autoAdv.addEventListener('change', () => {
                    this.state.groupScorerAutoAdvance = autoAdv.checked;
                });
            }

            // Require approval checkbox
            const reqApproval = document.getElementById('gsRequireApproval');
            if (reqApproval) {
                reqApproval.addEventListener('change', () => {
                    this.state.groupScorerRequireApproval = reqApproval.checked;
                });
            }
        }

        // Simple Scorer event delegation (handles all screens)
        const ssOverlay = document.getElementById('simpleScorerOverlay');
        if (ssOverlay) {
            ssOverlay.addEventListener('click', (e) => {
                const target = e.target.closest('[id]');
                if (!target) return;

                if (target.id === 'ssCancel') {
                    this.closeSimpleScorer();
                } else if (target.id === 'ssMakeBtn' || target.closest('#ssMakeBtn')) {
                    this.simpleScorerMake();
                } else if (target.id === 'ssMissBtn' || target.closest('#ssMissBtn')) {
                    this.simpleScorerMiss();
                } else if (target.id === 'ssUndo') {
                    this.simpleScorerUndo();
                } else if (target.id === 'ssTimerToggle') {
                    this.simpleScorerToggleTimer();
                } else if (target.id === 'ssReset') {
                    this.simpleScorerReset();
                } else if (target.id === 'ssScoreDisplay' || target.id === 'ssScoreBig' || target.closest('#ssScoreDisplay')) {
                    // Tap score to edit inline
                    const display = document.getElementById('ssScoreDisplay');
                    const editor = document.getElementById('ssInlineEdit');
                    if (display && editor) {
                        // Populate with current state values
                        const makesInput = document.getElementById('ssEditMakes');
                        const attemptsInput = document.getElementById('ssEditAttempts');
                        if (makesInput) makesInput.value = this.state.simpleScorerMakes;
                        if (attemptsInput) attemptsInput.value = this.state.simpleScorerMakes + this.state.simpleScorerMisses;
                        display.style.display = 'none';
                        editor.style.display = 'block';
                        if (makesInput) makesInput.focus();
                    }
                } else if (target.id === 'ssEditCancel') {
                    const display = document.getElementById('ssScoreDisplay');
                    const editor = document.getElementById('ssInlineEdit');
                    if (display && editor) {
                        editor.style.display = 'none';
                        display.style.display = '';
                    }
                } else if (target.id === 'ssEditApply') {
                    const makesVal = parseInt(document.getElementById('ssEditMakes')?.value) || 0;
                    const attemptsVal = parseInt(document.getElementById('ssEditAttempts')?.value) || 0;
                    if (attemptsVal > 0 && makesVal <= attemptsVal) {
                        this.state.simpleScorerMakes = makesVal;
                        this.state.simpleScorerMisses = attemptsVal - makesVal;
                        this.state.simpleScorerHistory = [];
                        // Build history from manual values
                        for (let i = 0; i < makesVal; i++) this.state.simpleScorerHistory.push({ type: 'make' });
                        for (let i = 0; i < attemptsVal - makesVal; i++) this.state.simpleScorerHistory.push({ type: 'miss' });
                        // Lock slider since we now have data
                        const sliderContainer = document.getElementById('ssSliderContainer');
                        if (sliderContainer) sliderContainer.classList.add('dist-slider-locked');
                        // Close editor, update DOM
                        const display = document.getElementById('ssScoreDisplay');
                        const editor = document.getElementById('ssInlineEdit');
                        if (display && editor) {
                            editor.style.display = 'none';
                            display.style.display = '';
                        }
                        this.simpleScorerAutoStartTimer();
                        this.simpleScorerUpdateDOM();
                    } else {
                        this.showToast({ type: 'error', title: 'Makes must be ≤ attempts' });
                    }
                } else if (target.id === 'ssSubmit') {
                    this.simpleScorerSubmit();
                } else if (target.id === 'ssNewSession') {
                    this.simpleScorerNewSession();
                } else if (target.id === 'ssDone') {
                    this.closeSimpleScorer();
                }
            });

            // Initialize distance slider for Simple Scorer
            this.initDistanceSlider('ssSlider', (dist) => {
                this.state.simpleScorerDistance = dist;
            }, this.state.simpleScorerDistance || 20);
        }

        // Sync pending button
        const syncPendingBtn = document.getElementById('syncPendingBtn');
        if (syncPendingBtn) {
            syncPendingBtn.addEventListener('click', async () => {
                await this.handleSyncPending();
            });
        }

        // Bulk log routines button
        const bulkLogRoutinesBtn = document.getElementById('bulkLogRoutinesBtn');
        if (bulkLogRoutinesBtn) {
            bulkLogRoutinesBtn.addEventListener('click', () => {
                this.openBulkLogWizard('routine');
            });
        }

        // Group Games button
        const bulkLogGamesBtn = document.getElementById('bulkLogGamesBtn');
        if (bulkLogGamesBtn) {
            bulkLogGamesBtn.addEventListener('click', () => {
                this.openBulkLogWizard('game');
            });
        }

        // Routine tab switches
        const routineTabs = document.querySelectorAll('[data-routine-tab]');
        routineTabs.forEach(tab => {
            tab.addEventListener('click', async (e) => {
                this.state.routineTab = e.target.dataset.routineTab;

                // Load data for the selected tab
                if (this.state.routineTab === 'custom') {
                    await this.loadCustomRoutines();
                } else if (this.state.routineTab === 'community') {
                    await this.loadCommunityRoutines();
                }

                this.render();
            });
        });

        // Create routine button
        const createRoutineBtn = document.getElementById('createRoutineBtn');
        if (createRoutineBtn) {
            createRoutineBtn.addEventListener('click', () => {
                routineBuilder.open();
            });
        }

        // Edit custom routine buttons
        const editCustomRoutineBtns = document.querySelectorAll('.edit-custom-routine-btn');
        editCustomRoutineBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const routineId = e.currentTarget.dataset.routineId;
                const routine = this.state.customRoutines.find(r => r.id === routineId);
                if (routine) {
                    routineBuilder.openEdit(routine);
                }
            });
        });

        // Delete custom routine buttons
        const deleteCustomRoutineBtns = document.querySelectorAll('.delete-custom-routine-btn');
        deleteCustomRoutineBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const routineId = e.currentTarget.dataset.routineId;
                await this.deleteCustomRoutine(routineId);
            });
        });

        // Log custom routine completion buttons
        const logCustomRoutineBtns = document.querySelectorAll('.log-custom-routine-btn');
        logCustomRoutineBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const routineId = e.currentTarget.dataset.routineId;
                this.openCustomRoutineCompletionModal(routineId);
            });
        });

        // Log community routine buttons
        const logCommunityRoutineBtns = document.querySelectorAll('.log-community-routine-btn');
        logCommunityRoutineBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const routineId = e.currentTarget.dataset.routineId;
                this.openCustomRoutineCompletionModal(routineId);
            });
        });

        // Rate routine buttons
        const rateRoutineBtns = document.querySelectorAll('.rate-routine-btn');
        rateRoutineBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const routineId = e.currentTarget.dataset.routineId;
                await this.rateRoutine(routineId);
            });
        });

        // Favorite routine buttons
        const favoriteRoutineBtns = document.querySelectorAll('.favorite-routine-btn');
        favoriteRoutineBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const routineId = e.currentTarget.dataset.routineId;
                const isFavorite = this.state.favoriteRoutineIds.includes(routineId);
                await this.toggleFavoriteRoutine(routineId, !isFavorite);
            });
        });

        // Community filter changes
        const communityLevelFilter = document.getElementById('communityLevelFilter');
        if (communityLevelFilter) {
            communityLevelFilter.addEventListener('change', async (e) => {
                this.state.communityRoutineFilters.level = e.target.value || null;
                await this.loadCommunityRoutines();
                this.render();
            });
        }

        const communitySortFilter = document.getElementById('communitySortFilter');
        if (communitySortFilter) {
            communitySortFilter.addEventListener('change', async (e) => {
                this.state.communityRoutineFilters.sortBy = e.target.value;
                await this.loadCommunityRoutines();
                this.render();
            });
        }

        // Listen for routines saved event from routine builder
        window.addEventListener('routinesSaved', async () => {
            await this.loadCustomRoutines();
            this.render();
        }, { once: false });

        // Game tab switches
        const gameTabs = document.querySelectorAll('[data-game-tab]');
        gameTabs.forEach(tab => {
            tab.addEventListener('click', async (e) => {
                this.state.gameTab = e.target.dataset.gameTab;

                // Load data for the selected tab
                if (this.state.gameTab === 'custom') {
                    await this.loadCustomGames();
                } else if (this.state.gameTab === 'community') {
                    await this.loadCommunityGames();
                }

                this.render();
            });
        });

        // Create game button
        const createGameBtn = document.getElementById('createGameBtn');
        if (createGameBtn) {
            createGameBtn.addEventListener('click', () => {
                this.state.showGameBuilder = true;
                gameBuilder.openCreate();
                this.render();
            });
        }

        // Edit custom game buttons
        const editCustomGameBtns = document.querySelectorAll('.edit-custom-game-btn');
        editCustomGameBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const gameId = e.currentTarget.dataset.gameId;
                await gameBuilder.openEdit(gameId);
                this.state.showGameBuilder = true;
                this.render();
            });
        });

        // Delete custom game buttons
        const deleteCustomGameBtns = document.querySelectorAll('.delete-custom-game-btn');
        deleteCustomGameBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const gameId = e.currentTarget.dataset.gameId;
                await this.deleteCustomGame(gameId);
            });
        });

        // Log custom game buttons
        const logCustomGameBtns = document.querySelectorAll('.log-custom-game-btn');
        logCustomGameBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const gameId = e.currentTarget.dataset.gameId;
                const game = this.state.customGames.find(g => g.id === gameId);
                if (game) {
                    // Open game score logging modal
                    this.openCustomGameScoreModal(game);
                }
            });
        });

        // Log community game buttons
        const logCommunityGameBtns = document.querySelectorAll('.log-community-game-btn');
        logCommunityGameBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const gameId = e.currentTarget.dataset.gameId;
                const game = this.state.communityGames.find(g => g.id === gameId);
                if (game) {
                    // Open game score logging modal
                    this.openCustomGameScoreModal(game);
                }
            });
        });

        // Game builder form submission
        const gameBuilderForm = document.getElementById('gameBuilderForm');
        if (gameBuilderForm) {
            gameBuilderForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleGameBuilderSubmit(e);
            });
        }

        // Game builder chip selections (level + scoring type)
        document.querySelectorAll('.rb-level-chip input[name="gameLevel"], .rb-scoring-chip input[name="scoringType"]').forEach(radio => {
            radio.addEventListener('change', () => {
                const group = radio.name === 'gameLevel' ? '.rb-level-chip' : '.rb-scoring-chip';
                document.querySelectorAll(`#gameBuilderModal ${group}`).forEach(c => c.classList.remove('selected'));
                radio.closest(group)?.classList.add('selected');
            });
        });

        // Game builder close buttons
        const closeGameBuilderBtn = document.getElementById('closeGameBuilder');
        if (closeGameBuilderBtn) {
            closeGameBuilderBtn.addEventListener('click', () => {
                this.state.showGameBuilder = false;
                this.render();
            });
        }

        const cancelGameBuilderBtn = document.getElementById('cancelGameBuilder');
        if (cancelGameBuilderBtn) {
            cancelGameBuilderBtn.addEventListener('click', () => {
                this.state.showGameBuilder = false;
                this.render();
            });
        }

        // Listen for games saved event
        window.addEventListener('gamesSaved', async () => {
            await this.loadCustomGames();
            this.render();
        }, { once: false });

        // Show achievements in stats
        const showAchievementsBtn = document.getElementById('showAchievementsBtn');
        if (showAchievementsBtn) {
            showAchievementsBtn.addEventListener('click', () => {
                this.state.showAchievementsInStats = true;
                this.render();
            });
        }

        // Hide achievements in stats
        const hideAchievementsBtn = document.getElementById('hideAchievementsBtn');
        if (hideAchievementsBtn) {
            hideAchievementsBtn.addEventListener('click', () => {
                this.state.showAchievementsInStats = false;
                this.render();
            });
        }

        // Show recent practice in stats
        const viewRecentPracticeBtn = document.getElementById('viewRecentPracticeBtn');
        if (viewRecentPracticeBtn) {
            viewRecentPracticeBtn.addEventListener('click', () => {
                this.state.showRecentPracticeInStats = true;
                this.render();
            });
        }

        // Hide recent practice in stats
        const hideRecentPracticeBtn = document.getElementById('hideRecentPracticeBtn');
        if (hideRecentPracticeBtn) {
            hideRecentPracticeBtn.addEventListener('click', () => {
                this.state.showRecentPracticeInStats = false;
                this.render();
            });
        }

        // Toggle charts button
        const toggleChartsBtn = document.getElementById('toggleChartsBtn');
        if (toggleChartsBtn) {
            toggleChartsBtn.addEventListener('click', () => {
                this.state.showCharts = !this.state.showCharts;
                this.render();

                // Initialize charts after render if showing
                if (this.state.showCharts) {
                    const sessions = userManager.sessions || [];
                    const games = this.state.recentGames || [];
                    const routines = this.state.recentRoutines || [];
                    initializeCharts(sessions, games, routines);
                }
            });
        }

        // Close player practice modal
        const closePlayerPracticeModal = document.getElementById('closePlayerPracticeModal');
        if (closePlayerPracticeModal) {
            closePlayerPracticeModal.addEventListener('click', () => {
                this.state.showLeaderboardPlayerPractice = null;
                this.render();
            });
        }

        // Close modal when clicking overlay
        const playerPracticeModalOverlay = document.getElementById('playerPracticeModalOverlay');
        if (playerPracticeModalOverlay) {
            playerPracticeModalOverlay.addEventListener('click', (e) => {
                if (e.target === playerPracticeModalOverlay) {
                    this.state.showLeaderboardPlayerPractice = null;
                    this.render();
                }
            });
        }

        // Delete session buttons
        const deleteSessionBtns = document.querySelectorAll('.btn-delete-session');
        deleteSessionBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const sessionId = e.currentTarget.dataset.sessionId;
                if (sessionId) {
                    await this.deleteSession(sessionId);
                }
            });
        });

        // Edit session buttons
        const editSessionBtns = document.querySelectorAll('.btn-edit-session');
        editSessionBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const sessionId = e.currentTarget.dataset.sessionId;
                if (sessionId) {
                    this.editSession(sessionId);
                }
            });
        });

        // Accept session buttons
        const acceptSessionBtns = document.querySelectorAll('.accept-session-btn');
        acceptSessionBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const sessionId = e.currentTarget.dataset.sessionId;
                if (sessionId) {
                    setButtonLoading(e.currentTarget);
                    try {
                        await this.acceptPendingSession(sessionId);
                    } finally {
                        removeButtonLoading(e.currentTarget);
                    }
                }
            });
        });

        // Reject session buttons
        const rejectSessionBtns = document.querySelectorAll('.reject-session-btn');
        rejectSessionBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const sessionId = e.currentTarget.dataset.sessionId;
                if (sessionId) {
                    setButtonLoading(e.currentTarget);
                    try {
                        await this.rejectPendingSession(sessionId);
                    } finally {
                        removeButtonLoading(e.currentTarget);
                    }
                }
            });
        });

        // Accept routine buttons
        const acceptRoutineBtns = document.querySelectorAll('.accept-routine-btn');
        acceptRoutineBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const routineId = e.currentTarget.dataset.routineId;
                if (routineId) {
                    setButtonLoading(e.currentTarget);
                    try {
                        await this.acceptPendingRoutine(routineId);
                    } finally {
                        removeButtonLoading(e.currentTarget);
                    }
                }
            });
        });

        // Reject routine buttons
        const rejectRoutineBtns = document.querySelectorAll('.reject-routine-btn');
        rejectRoutineBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const routineId = e.currentTarget.dataset.routineId;
                if (routineId) {
                    setButtonLoading(e.currentTarget);
                    try {
                        await this.rejectPendingRoutine(routineId);
                    } finally {
                        removeButtonLoading(e.currentTarget);
                    }
                }
            });
        });

        // Accept game buttons
        const acceptGameBtns = document.querySelectorAll('.accept-game-btn');
        acceptGameBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const gameId = e.currentTarget.dataset.gameId;
                if (gameId) {
                    setButtonLoading(e.currentTarget);
                    try {
                        await this.acceptPendingGame(gameId);
                    } finally {
                        removeButtonLoading(e.currentTarget);
                    }
                }
            });
        });

        // Reject game buttons
        const rejectGameBtns = document.querySelectorAll('.reject-game-btn');
        rejectGameBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const gameId = e.currentTarget.dataset.gameId;
                if (gameId) {
                    setButtonLoading(e.currentTarget);
                    try {
                        await this.rejectPendingGame(gameId);
                    } finally {
                        removeButtonLoading(e.currentTarget);
                    }
                }
            });
        });

        // Delete routine buttons
        const deleteRoutineBtns = document.querySelectorAll('.btn-delete-routine');
        deleteRoutineBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const routineId = e.currentTarget.dataset.routineId;
                if (routineId) {
                    await this.deleteRoutine(routineId);
                }
            });
        });

        // Edit routine buttons
        const editRoutineBtns = document.querySelectorAll('.btn-edit-routine');
        editRoutineBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const routineId = e.currentTarget.dataset.routineId;
                if (routineId) {
                    this.editRoutine(routineId);
                }
            });
        });

        // Delete game buttons
        const deleteGameBtns = document.querySelectorAll('.btn-delete-game');
        deleteGameBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const gameId = e.currentTarget.dataset.gameId;
                if (gameId) {
                    await this.deleteGame(gameId);
                }
            });
        });

        // Edit game buttons
        const editGameBtns = document.querySelectorAll('.btn-edit-game');
        editGameBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const gameId = e.currentTarget.dataset.gameId;
                if (gameId) {
                    this.editGame(gameId);
                }
            });
        });

        // Start routine buttons
        const startRoutineBtns = document.querySelectorAll('.start-routine-btn');
        startRoutineBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const routineId = e.currentTarget.dataset.routine;
                this.startRoutine(routineId);
            });
        });

        // Log routine completion buttons
        const logRoutineBtns = document.querySelectorAll('.log-routine-btn');
        logRoutineBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const routineId = e.currentTarget.dataset.routine;
                this.openRoutineCompletionModal(routineId);
            });
        });

        // Toggle game details buttons
        const toggleGameBtns = document.querySelectorAll('.toggle-game-btn');
        toggleGameBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const gameId = e.currentTarget.dataset.game;
                this.state.selectedGame = this.state.selectedGame === gameId ? null : gameId;
                this.render();
            });
        });

        // Log score buttons
        const logScoreBtns = document.querySelectorAll('.log-score-btn');
        logScoreBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const gameId = e.currentTarget.dataset.game;
                this.openGameScoreModal(gameId);
            });
        });

        // Play buttons for interactive games - opens wizard for player selection
        const playGameBtns = document.querySelectorAll('.play-game-btn');
        playGameBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const gameId = e.currentTarget.dataset.game;
                this.openBulkLogWizard('game', gameId);
            });
        });

        // Header username click (open own profile)
        const headerUsername = document.getElementById('headerUsername');
        const headerProfile = document.querySelector('.header-user-profile');

        const openOwnProfile = () => {
            // Don't open if already showing profile modal
            if (this.state.showProfileModal || this.state.isOpeningProfile) {
                return;
            }
            const currentUser = userManager.getCurrentUser();
            if (currentUser) {
                this.openProfileModal(currentUser.id);
            }
        };

        if (headerUsername) {
            headerUsername.addEventListener('click', openOwnProfile);
        }

        if (headerProfile) {
            headerProfile.addEventListener('click', openOwnProfile);
        }

        // Profile modal buttons (always attach if modal is open)
        if (this.state.showProfileModal) {
            const closeProfileBtn = document.getElementById('closeProfileModal');
            if (closeProfileBtn) {
                closeProfileBtn.addEventListener('click', () => this.closeProfileModal());
            }
            
            const cancelProfileBtn = document.getElementById('cancelProfileBtn');
            if (cancelProfileBtn) {
                cancelProfileBtn.addEventListener('click', () => this.closeProfileModal());
            }
            
            const saveProfileBtn = document.getElementById('saveProfileBtn');
            if (saveProfileBtn) {
                saveProfileBtn.addEventListener('click', () => this.handleProfileSave());
            }

            // Version button opens What's New
            document.getElementById('profileVersionBtn')?.addEventListener('click', () => window.showWhatsNew?.());

            // ── Reminders (web push) ──────────────────────────────────────────
            const pushToggle = document.getElementById('profilePushToggle');
            if (pushToggle) {
                const prefsBox = document.getElementById('pushPrefs');
                const hint = document.getElementById('pushHint');
                const streakBox = document.getElementById('pushPrefStreak');
                const dailyBox = document.getElementById('pushPrefDaily');
                const refresh = () => {
                    const on = pushManager.isEnabled();
                    pushToggle.textContent = on ? 'Turn off reminders' : 'Turn on reminders';
                    if (prefsBox) prefsBox.style.display = on ? '' : 'none';
                };
                if (pushManager.isEnabled()) {
                    pushManager.getPrefs().then(p => {
                        if (streakBox) streakBox.checked = p.streak !== false;
                        if (dailyBox) dailyBox.checked = p.daily !== false;
                    });
                }
                pushToggle.addEventListener('click', async () => {
                    pushToggle.disabled = true;
                    try {
                        if (pushManager.isEnabled()) {
                            await pushManager.disable();
                            if (hint) hint.textContent = 'Reminders are off on this device.';
                        } else {
                            const r = await pushManager.enable({ streak: !streakBox || streakBox.checked, daily: !dailyBox || dailyBox.checked });
                            if (hint) hint.textContent = r.ok ? 'Reminders are on for this device.'
                                : r.reason === 'denied' ? 'Notifications are blocked for this site in your browser settings.'
                                : 'Reminders were not turned on.';
                        }
                    } catch (err) {
                        console.warn('Reminder toggle failed:', err);
                        if (hint) hint.textContent = 'Could not change reminders. Please try again.';
                    }
                    pushToggle.disabled = false;
                    refresh();
                });
                const savePrefs = () => pushManager.setPrefs({ streak: !!streakBox?.checked, daily: !!dailyBox?.checked }).catch(() => {});
                streakBox?.addEventListener('change', savePrefs);
                dailyBox?.addEventListener('change', savePrefs);
            }

            // ── Background picker events ──────────────────────────────────────
            const bgRotationToggle = document.getElementById('bgRotationToggle');
            if (bgRotationToggle) {
                bgRotationToggle.addEventListener('change', () => {
                    const rotationOn = bgRotationToggle.checked;
                    const currentBgId = document.body.dataset.backgroundId || 'sonoran_desert';
                    const user = userManager.getCurrentUser();
                    backgroundManager.savePreference(user, currentBgId, rotationOn);
                    if (rotationOn) {
                        backgroundManager.init(user);
                    } else {
                        backgroundManager.stopRotation();
                        backgroundManager.apply(currentBgId, user);
                    }
                    // Toggle grid muted state
                    const grid = document.getElementById('bgPickerGrid');
                    if (grid) grid.classList.toggle('bg-grid-muted', rotationOn);
                    // Deselect all swatches visually when rotation on
                    document.querySelectorAll('.bg-swatch-selected').forEach(el => {
                        if (rotationOn) el.classList.remove('bg-swatch-selected');
                    });
                });
            }

            // Swatch click — pick a background
            const bgGrid = document.getElementById('bgPickerGrid');
            if (bgGrid) {
                bgGrid.addEventListener('click', (e) => {
                    const swatch = e.target.closest('.bg-swatch');
                    if (!swatch) return;
                    if (swatch.dataset.unlocked !== 'true') return;

                    const bgId = swatch.dataset.bgId;
                    const user = userManager.getCurrentUser();

                    // Turn off rotation
                    const rotToggle = document.getElementById('bgRotationToggle');
                    if (rotToggle) rotToggle.checked = false;
                    bgGrid.classList.remove('bg-grid-muted');
                    backgroundManager.stopRotation();

                    // Apply immediately
                    backgroundManager.apply(bgId, user);
                    backgroundManager.savePreference(user, bgId, false);

                    // Update selected state
                    document.querySelectorAll('.bg-swatch').forEach(s => s.classList.remove('bg-swatch-selected'));
                    swatch.classList.add('bg-swatch-selected');

                    // Update checkmark inside preview
                    document.querySelectorAll('.bg-active-check').forEach(c => c.remove());
                    const preview = swatch.querySelector('.bg-swatch-preview');
                    if (preview) {
                        const check = document.createElement('div');
                        check.className = 'bg-active-check';
                        check.textContent = '✓';
                        preview.appendChild(check);
                    }
                });
            }
            
            const profileModalOverlay = document.getElementById('profileModal');
            if (profileModalOverlay) {
                profileModalOverlay.addEventListener('click', (e) => {
                    if (e.target === profileModalOverlay) {
                        this.closeProfileModal();
                    }
                });
            }
            
            // Friend search button
            const searchFriendBtn = document.getElementById('searchFriendBtn');
            if (searchFriendBtn) {
                searchFriendBtn.addEventListener('click', () => this.handleFriendSearch());
            }
            
            // Friend search input - Enter key
            const friendSearchInput = document.getElementById('friendSearchInput');
            if (friendSearchInput) {
                friendSearchInput.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') {
                        this.handleFriendSearch();
                    }
                });
            }
            
            // Remove friend buttons
            const removeFriendBtns = document.querySelectorAll('.remove-friend-btn[data-friend-id]');
            removeFriendBtns.forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const friendId = e.currentTarget.dataset.friendId;
                    this.handleRemoveFriend(friendId);
                });
            });
        }

        // Cancel session button
        const cancelSessionBtn = document.getElementById('cancelSessionBtn');
        if (cancelSessionBtn) {
            cancelSessionBtn.addEventListener('click', () => {
                this.state.showAddSession = false;
                this.state.editingSession = null;
                this.newSession = {
                    date: getLocalDateString(),
                    distance: '10',
                    makes: '',
                    attempts: '',
                    routineName: null
                };
                this.render();
            });
        }

        // Session form submit
        const sessionForm = document.getElementById('sessionForm');
        if (sessionForm) {
            sessionForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleAddSession(e);
            });
        }

        // Session duration timer controls
        const startSessionTimer = document.getElementById('startSessionTimer');
        const resetSessionTimer = document.getElementById('resetSessionTimer');
        const sessionDurationDisplay = document.getElementById('sessionDurationDisplay');

        if (startSessionTimer) {
            startSessionTimer.addEventListener('click', () => {
                if (!this.state.sessionTimerRunning) {
                    // Start timer
                    this.state.sessionTimerRunning = true;
                    this.sessionStartTime = Date.now() - (this.state.sessionTimerSeconds * 1000); // Account for paused time
                    startSessionTimer.innerHTML = '⏸️ Pause';
                    startSessionTimer.classList.add('running');

                    this.sessionTimerInterval = setInterval(() => {
                        this.state.sessionTimerSeconds = Math.floor((Date.now() - this.sessionStartTime) / 1000);
                        const display = document.getElementById('sessionDurationDisplay');
                        if (display) {
                            display.querySelector('.timer-value').textContent = this.formatTimerDisplay(this.state.sessionTimerSeconds);
                        }
                        const hiddenInput = document.getElementById('sessionDurationMinutes');
                        if (hiddenInput) {
                            hiddenInput.value = Math.ceil(this.state.sessionTimerSeconds / 60);
                        }
                    }, 1000);
                } else {
                    // Pause timer
                    this.state.sessionTimerRunning = false;
                    if (this.sessionTimerInterval) {
                        clearInterval(this.sessionTimerInterval);
                        this.sessionTimerInterval = null;
                    }
                    startSessionTimer.innerHTML = '▶️ Resume';
                    startSessionTimer.classList.remove('running');
                }
            });
        }

        if (resetSessionTimer) {
            resetSessionTimer.addEventListener('click', () => {
                if (this.sessionTimerInterval) {
                    clearInterval(this.sessionTimerInterval);
                    this.sessionTimerInterval = null;
                }
                this.state.sessionTimerRunning = false;
                this.state.sessionTimerSeconds = 0;
                this.sessionStartTime = null;

                const display = document.getElementById('sessionDurationDisplay');
                if (display) {
                    display.querySelector('.timer-value').textContent = '0:00';
                }
                document.getElementById('sessionDurationMinutes').value = '0';
                if (startSessionTimer) {
                    startSessionTimer.innerHTML = '▶️ Start Timer';
                    startSessionTimer.classList.remove('running');
                }
            });
        }

        // Quick distance buttons
        // Initialize session form distance slider
        this.initDistanceSlider('sessionSlider', (dist) => {
            this.newSession.distance = dist.toString();
            const hiddenInput = document.getElementById('distance');
            if (hiddenInput) hiddenInput.value = dist;
        }, parseInt(this.newSession.distance) || 20);

        // Stats page search
        const searchPlayerBtn = document.getElementById('searchPlayerBtn');
        if (searchPlayerBtn) {
            searchPlayerBtn.addEventListener('click', () => this.handlePlayerSearch());
        }

        const playerSearchInput = document.getElementById('playerSearch');
        if (playerSearchInput) {
            playerSearchInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.handlePlayerSearch();
                }
            });
        }

        const viewMyStatsBtn = document.getElementById('viewMyStatsBtn');
        if (viewMyStatsBtn) {
            viewMyStatsBtn.addEventListener('click', () => {
                this.state.searchedPlayer = null;
                this.render();
            });
        }

        // Share Performance button
        const sharePerformanceBtn = document.getElementById('sharePerformanceBtn');
        if (sharePerformanceBtn) {
            sharePerformanceBtn.addEventListener('click', () => this.handleSharePerformance());
        }

        // Feedback modal listeners
        const closeFeedbackModal = document.getElementById('closeFeedbackModal');
        if (closeFeedbackModal) {
            closeFeedbackModal.addEventListener('click', () => {
                this.state.showFeedbackModal = false;
                this.render();
            });
        }

        const cancelFeedback = document.getElementById('cancelFeedback');
        if (cancelFeedback) {
            cancelFeedback.addEventListener('click', () => {
                this.state.showFeedbackModal = false;
                this.render();
            });
        }

        // Feedback form submission tracking
        const feedbackForm = document.getElementById('feedbackForm');
        if (feedbackForm) {
            feedbackForm.addEventListener('submit', async (e) => {
                e.preventDefault(); // Prevent default to ensure tracking completes
                
                const type = document.getElementById('feedbackType').value;
                const user = userManager.getCurrentUser();
                const formData = new FormData(feedbackForm);

                try {
                    // Submit form via fetch first
                    await fetch(feedbackForm.action, {
                        method: 'POST',
                        body: formData,
                        headers: { 'Accept': 'application/json' }
                    });
                    
                    console.log('✅ Feedback submitted to FormSubmit');
                } catch (error) {
                    console.error('Error submitting feedback form:', error);
                    // Continue anyway to track locally
                }

                if (user) {
                    try {
                        // Initialize communityStats if not exists
                        if (!user.communityStats) user.communityStats = {};

                        // Track submission
                        user.communityStats.feedbackSubmissions = (user.communityStats.feedbackSubmissions || 0) + 1;

                        // Track specific types
                        if (type === 'Bug Report') {
                            user.communityStats.bugReports = (user.communityStats.bugReports || 0) + 1;
                        } else if (type === 'Feature Request') {
                            user.communityStats.featureRequests = (user.communityStats.featureRequests || 0) + 1;
                        }

                        // Save to Firestore
                        await storageManager.saveUser(user);

                        // Update current user
                        userManager.currentUser = user;

                        // Check for achievements
                        const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);

                        console.log('✅ Feedback tracked:', {
                            type,
                            totalSubmissions: user.communityStats.feedbackSubmissions,
                            bugReports: user.communityStats.bugReports,
                            featureRequests: user.communityStats.featureRequests,
                            newAchievements
                        });
                        
                        // Show success message
                        this.showToast({
                            type: 'success',
                            title: 'Feedback Sent!',
                            message: newAchievements?.length > 0 ? '🏆 Achievement Unlocked!' : 'Thank you for your feedback!',
                            duration: 3000
                        });
                    } catch (error) {
                        console.error('Error tracking feedback:', error);
                    }
                }

                // Close modal
                this.state.showFeedbackModal = false;
                this.render();
            });
        }

        // Achievement and routine category toggles
        const categoryTitles = document.querySelectorAll('.category-title.clickable, .difficulty-title.clickable');
        categoryTitles.forEach(title => {
            title.addEventListener('click', (e) => {
                const category = e.currentTarget.dataset.category;
                this.state.collapsedCategories[category] = !this.state.collapsedCategories[category];
                const scrollTop = (document.querySelector('.main-content') || {}).scrollTop || 0;
                this.render();
                requestAnimationFrame(() => {
                    const mc = document.querySelector('.main-content');
                    if (mc) mc.scrollTop = scrollTop;
                });
            });
        });

        // Edit routine form
        const editRoutineForm = document.getElementById('editRoutineForm');
        if (editRoutineForm) {
            editRoutineForm.addEventListener('submit', (e) => this.handleRoutineUpdate(e));
        }

        // Edit routine modal close buttons
        const closeEditRoutineBtn = document.querySelector('#editRoutineModal .close-modal-btn');
        if (closeEditRoutineBtn) {
            closeEditRoutineBtn.addEventListener('click', () => this.closeEditRoutineModal());
        }

        const cancelEditRoutineBtn = document.querySelector('#editRoutineForm .btn-secondary');
        if (cancelEditRoutineBtn) {
            cancelEditRoutineBtn.addEventListener('click', () => this.closeEditRoutineModal());
        }

        // Edit game form
        const editGameForm = document.getElementById('editGameForm');
        if (editGameForm) {
            editGameForm.addEventListener('submit', (e) => this.handleGameUpdate(e));
        }

        // Edit game modal close buttons
        const closeEditGameBtn = document.querySelector('#editGameModal .close-modal-btn');
        if (closeEditGameBtn) {
            closeEditGameBtn.addEventListener('click', () => this.closeEditGameModal());
        }

        const cancelEditGameBtn = document.querySelector('#editGameForm .btn-secondary');
        if (cancelEditGameBtn) {
            cancelEditGameBtn.addEventListener('click', () => this.closeEditGameModal());
        }

        // Empty state action buttons
        document.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = e.currentTarget.dataset.action;
                switch(action) {
                    case 'add-session':
                        this.openSimpleScorer();
                        break;
                    case 'browse-routines':
                        this.state.showRoutines = true;
                        this.render();
                        break;
                    case 'play-game':
                        this.state.showGames = true;
                        this.render();
                        break;
                }
            });
        });
    }

    /**
     * Start a routine
     */
    startRoutine(routineId) {
        const routine = SUGGESTED_ROUTINES.find(r => r.id === routineId);
        if (routine) {
            this.state.activeRoutine = routine;
            this.state.currentDrill = 0;
            this.state.routineProgress = [];
            this.state.showRoutines = false;
            this.state.showAddSession = true;

            // Pre-fill the form with first drill
            const firstDrill = routine.drills[0];
            this.newSession.distance = firstDrill.distance.toString();
            this.newSession.attempts = firstDrill.attempts.toString();
            this.newSession.routineName = routine.name;

            this.render();
            this.showCustomAlert(`Starting ${routine.name}! Drill 1: ${firstDrill.description}`, 'info');
        }
    }

    /**
     * Handle adding a new session
     */
    async handleAddSession(e) {
        const distance = parseInt(document.getElementById('distance').value);
        const makes = parseInt(document.getElementById('makes').value);
        const attempts = parseInt(document.getElementById('attempts').value);
        const durationMinutes = parseInt(document.getElementById('sessionDurationMinutes')?.value || 0);
        const isEditing = this.state.editingSession !== null;

        // For editing, get date/time from form; for new sessions, use current time
        let sessionDate, sessionTime, timestamp;
        if (isEditing) {
            sessionDate = document.getElementById('sessionDate').value;
            sessionTime = document.getElementById('sessionTime').value;
            timestamp = new Date(`${sessionDate}T${sessionTime}`).toISOString();
        } else {
            const now = new Date();
            sessionDate = getLocalDateString(now);
            sessionTime = now.toTimeString().slice(0, 5);
            timestamp = now.toISOString();
        }

        if (makes > attempts) {
            this.showCustomAlert('Makes cannot be greater than attempts!', 'warning');
            return;
        }

        // Check if offline
        if (!offlineQueueManager.checkOnline()) {
            const sessionData = {
                distance,
                makes,
                attempts,
                date: sessionDate,
                time: sessionTime,
                duration: durationMinutes
            };
            offlineQueueManager.addToQueue('session', sessionData);
            this.showToast({
                type: 'warning',
                title: '📵 Offline Mode',
                message: 'Session saved locally. Will sync when online.',
                duration: 5000
            });
            // Close form
            this.state.showAddSession = false;
            this.render();
            return;
        }

        // Clear timer if running
        if (this.sessionTimerInterval) {
            clearInterval(this.sessionTimerInterval);
            this.sessionTimerInterval = null;
        }
        this.sessionStartTime = null;
        this.state.sessionTimerRunning = false;
        this.state.sessionTimerSeconds = 0;

        try {
            showSpinner(isEditing ? 'Updating session...' : 'Saving session...');
            
            // Build session data object
            const sessionData = {
                distance,
                makes,
                attempts,
                date: sessionDate,
                timestamp,
                duration: durationMinutes > 0 ? durationMinutes : null
            };

            if (isEditing) {
                // Update existing session
                await userManager.updateSession(this.state.editingSession, sessionData);
                this.showCustomAlert('Session updated successfully!', 'success');
            } else {
                // Add new session for current user
                await userManager.addSession(sessionData);
                this.showCustomAlert('Session added successfully!', 'success');
            }

            // Reset form and hide
            this.state.showAddSession = false;
            this.state.editingSession = null;
            this.newSession = {
                date: getLocalDateString(),
                distance: '10',
                makes: '',
                attempts: '',
                routineName: null
            };

            // Reload current user to ensure stats are fresh
            await userManager.reloadCurrentUser();

            // Reload data
            await userManager.loadSessions(); // Reload sessions to get fresh data
            
            // Get the latest session for challenge updates
            const latestSession = userManager.sessions[0];
            console.warn('=== CHALLENGE UPDATE START ===');
            console.warn('Session points:', latestSession?.points);
            
            // Update H2H challenges if any are active
            console.warn('H2H count:', this.state.h2hChallenges?.length || 0);
            console.warn('Friend challenges count:', this.state.challenges?.length || 0);
            
            try {
                await this.updateActiveH2HChallenges(latestSession);
            } catch (h2hError) {
                console.error('H2H update error:', h2hError);
            }

            // Update regular friend challenges if any are active
            try {
                await this.updateActiveFriendChallenges(latestSession);
            } catch (friendError) {
                console.error('Friend challenge error:', friendError);
            }
            
            console.warn('=== CHALLENGE UPDATE END ===');
            
            await this.loadLeaderboard();
            await this.loadRecentPractice();
            
            // Reload social data to get updated challenge scores
            await this.loadSocialData();

            // Check daily challenge progress
            try {
                const dailyResult = await insightsManager.checkDailyChallengeProgress({
                    distance,
                    makes,
                    attempts,
                    percentage: (makes / attempts) * 100
                });

                if (dailyResult?.completed) {
                    this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                    this.showCustomAlert(`🎯 Daily Challenge Complete! +${dailyResult.reward} points!`, 'success');
                    // Award season XP for daily challenge
                    await this.awardSeasonXp('dailyChallenge');
                } else {
                    this.state.dailyChallenge = await insightsManager.getDailyChallenge();
                }
            } catch (error) {
                console.error('Error checking daily challenge:', error);
            }

            // Check achievements and show splash
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
            if (newAchievements && newAchievements.length > 0) {
                this.showAchievementSplash(newAchievements[0]);
            }

            // Reload user after achievements to ensure points are updated
            await userManager.reloadCurrentUser();

            removeSpinner();
            
            // Re-render
            this.render();

        } catch (error) {
            removeSpinner();
            console.error('Error saving session:', error);
            this.showCustomAlert('Failed to save session: ' + error.message, 'error');
        }
    }

    /**
     * Track disc usage for suggestions
     */
    async trackDiscUsage(discName) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;

            // Get or initialize recent discs array
            let recentDiscs = user.recentDiscs || [];

            // Add to front, remove duplicates, keep last 10
            recentDiscs = [discName, ...recentDiscs.filter(d => d !== discName)].slice(0, 10);

            // Save to user profile
            user.recentDiscs = recentDiscs;
            await storageManager.saveUser(user);
        } catch (error) {
            console.error('Error tracking disc usage:', error);
        }
    }

    /**
     * Add session for another user
     */
    async addSessionForUser(userId, sessionData, requireApproval = false) {
        const { makes, attempts, distance, date, timestamp } = sessionData;

        console.log('📝 addSessionForUser called:', {
            userId,
            makes,
            attempts,
            distance,
            requireApproval
        });

        // Calculate points and percentage
        const { calculateSessionPoints } = await import('./utils/calculations.js');
        const { points, percentage } = calculateSessionPoints(makes, attempts, distance);

        console.log('💰 Session points calculated:', {
            points,
            percentage,
            makes,
            attempts,
            distance
        });

        // Fetch weather data for target user if enabled
        let weatherData = null;
        try {
            const targetUser = await storageManager.getUser(userId);
            if (targetUser?.weatherEnabled && targetUser?.location?.zipCode) {
                const { weatherService } = await import('./modules/weather.js');
                weatherData = await weatherService.getWeatherByZipCode(
                    targetUser.location.zipCode,
                    targetUser.location.country || 'us'
                );
            }
        } catch (error) {
            // Silently fail - weather is optional
        }

        // Create session object
        const session = {
            id: `session_${Date.now()}`,
            date: date || getLocalDateString(),
            timestamp: timestamp || new Date().toISOString(),
            distance,
            makes,
            attempts,
            percentage,
            points,
            loggedBy: userManager.getCurrentUser().id,
            loggedByName: userManager.getCurrentUser().displayName,
            pending: requireApproval,
            weather: weatherData
        };

        // Save session for target user
        await storageManager.saveSession(userId, session);

        // Only update stats if not requiring approval
        if (!requireApproval) {
            // Use atomic updateUser (FieldValue.increment) to avoid race conditions
            const updates = {
                totalPoints: firebase.firestore.FieldValue.increment(points),
                totalSessions: firebase.firestore.FieldValue.increment(1),
                totalPutts: firebase.firestore.FieldValue.increment(attempts),
                totalMakes: firebase.firestore.FieldValue.increment(makes),
            };

            // Best accuracy — requires read first (can't increment)
            try {
                const targetUser = await storageManager.getUser(userId);
                if (targetUser) {
                    if (!targetUser.bestAccuracy || percentage > targetUser.bestAccuracy) {
                        updates.bestAccuracy = percentage;
                    }
                    if (!targetUser.bestSession || points > (targetUser.bestSession.points || 0)) {
                        updates.bestSession = { distance, makes, attempts, percentage, points, date: session.date };
                    }
                }
            } catch (e) { /* non-critical */ }

            await storageManager.updateUser(userId, updates);
            console.log('✅ Session stats updated (atomic):', { userId, pointsAdded: points });

            // Award Season XP — same as Group Scorer path
            await this.awardSeasonXpForUser(userId, 'practiceSession');

            // Check achievements — same as Group Scorer path
            try {
                const { achievementManager } = await import('./modules/achievements.js');
                if (achievementManager) {
                    await achievementManager.checkAchievementsForUser(userId);
                }
            } catch (e) { console.error('Achievement check error for', userId, e); }
        }

        return session;
    }

    /**
     * Update selected player count
     */
    updateSelectedCount() {
        const selectedCountSpan = document.querySelector('.selected-count');
        if (selectedCountSpan) {
            const checkedCount = document.querySelectorAll('.bulk-player-checkbox:checked').length;
            selectedCountSpan.textContent = `${checkedCount} selected`;
        }
    }

    /**
     * Add routine for another user
     */
    async addRoutineForUser(userId, routineId, drillResults, duration, requireApproval = false) {
        // Look up routine from all sources: built-in, custom, community
        let routine = SUGGESTED_ROUTINES.find(r => r.id === routineId);
        if (!routine) {
            // Try custom routines from state
            routine = this.state.customRoutines?.find(r => r.id === routineId);
        }
        if (!routine) {
            // Try community routines from state
            routine = this.state.communityRoutines?.find(r => r.id === routineId);
        }
        if (!routine) {
            // Try the currently selected bulk routine (covers cases where state has it)
            routine = this.state.bulkSelectedRoutine?.id === routineId ? this.state.bulkSelectedRoutine : null;
        }
        if (!routine) {
            console.error(`addRoutineForUser: routine ${routineId} not found in any source`);
            return;
        }

        // Calculate total stats from drill results
        const totalMakes = drillResults.reduce((sum, d) => sum + d.makes, 0);
        const totalAttempts = drillResults.reduce((sum, d) => sum + d.attempts, 0);
        const overallPercentage = totalAttempts > 0 ? (totalMakes / totalAttempts * 100) : 0;

        // Calculate points using proper calculateRoutinePoints function
        const { calculateRoutinePoints } = await import('./utils/calculations.js');
        const points = calculateRoutinePoints(drillResults);

        console.log('💰 Routine points calculated for bulk log:', {
            routineId: routine.id,
            routineName: routine.name,
            totalMakes,
            totalAttempts,
            points
        });

        const routineCompletion = {
            id: `routine_${Date.now()}_${userId}`,
            routineId: routine.id,
            routineName: routine.name,
            drillResults: drillResults,
            totalStats: {
                totalMakes,
                totalAttempts,
                overallPercentage
            },
            duration: duration,
            date: getLocalDateString(),
            timestamp: new Date().toISOString(),
            endTime: new Date().toISOString(),
            points: points,
            loggedBy: userManager.getCurrentUser().id,
            loggedByName: userManager.getCurrentUser().displayName,
            pending: requireApproval
        };

        // Save routine for target user
        await storageManager.saveRoutineCompletion(userId, routineCompletion);

        // Update user stats if not pending
        if (!requireApproval) {
            // Atomic increments — avoid race conditions on concurrent bulk logs
            await storageManager.updateUser(userId, {
                totalPoints: firebase.firestore.FieldValue.increment(points),
                totalRoutines: firebase.firestore.FieldValue.increment(1),
                totalMakes: firebase.firestore.FieldValue.increment(totalMakes),
                totalPutts: firebase.firestore.FieldValue.increment(totalAttempts),
            });
            console.log('✅ Routine stats updated (atomic):', { userId, pointsAdded: points });

            // Award Season XP — same as Group Scorer path
            await this.awardSeasonXpForUser(userId, 'completeRoutine');

            // Check achievements — same as Group Scorer path
            try {
                const { achievementManager } = await import('./modules/achievements.js');
                if (achievementManager) {
                    await achievementManager.checkAchievementsForUser(userId);
                }
            } catch (e) { console.error('Achievement check error for', userId, e); }

            // Update challenges if this is for the current user
            const currentUser = userManager.getCurrentUser();
            if (currentUser && userId === currentUser.id) {
                await this.updateChallengesAfterActivity({
                    id: routineCompletion.id,
                    date: routineCompletion.date,
                    points: points,
                    makes: totalMakes,
                    attempts: totalAttempts,
                    distance: drillResults[0]?.distance || 0
                }, 'routine');
            }
        }

        return routineCompletion;
    }

    /**
     * Add game for another user
     */
    async addGameForUser(userId, gameId, scoreData, requireApproval = false) {
        // Look up game from all sources: built-in, custom, community
        let game = PUTTING_GAMES.find(g => g.id === gameId);
        if (!game) {
            game = this.state.customGames?.find(g => g.id === gameId);
        }
        if (!game) {
            game = this.state.communityGames?.find(g => g.id === gameId);
        }
        if (!game) {
            game = this.state.bulkSelectedGame?.id === gameId ? this.state.bulkSelectedGame : null;
        }
        if (!game) {
            // Fallback: create a minimal game object so we can still save with basic points
            console.warn(`addGameForUser: game ${gameId} not found, using fallback`);
            game = { id: gameId, name: gameId, scoring: { type: 'points', goal: '' } };
        }

        // Score is either a number or an object with detailed data
        const score = typeof scoreData === 'object' ? scoreData.score : scoreData;

        // Prepare the full score data for proper point calculation
        const fullScoreData = typeof scoreData === 'object' ? { ...scoreData } : { score: scoreData };

        // Calculate points using the proper calculateGamePoints function
        const points = calculateGamePoints(game, fullScoreData);

        console.log('💰 Points calculated for bulk game:', {
            gameId: game.id,
            gameName: game.name,
            scoringType: game.scoring.type,
            playerCount: fullScoreData.playerCount || 1,
            points: points,
            scoreData: fullScoreData
        });

        const now = new Date().toISOString();
        const gameCompletion = {
            id: `game_${Date.now()}_${userId}`,
            gameId: game.id,
            gameName: game.name,
            score: score,
            points: points,
            date: getLocalDateString(),
            timestamp: now,
            endTime: now,
            loggedBy: userManager.getCurrentUser().id,
            loggedByName: userManager.getCurrentUser().displayName,
            pending: requireApproval,
            scoringType: game.scoring.type
        };

        // Add additional fields based on game type if scoreData is an object
        if (typeof scoreData === 'object') {
            if (scoreData.playerCount !== undefined) gameCompletion.playerCount = scoreData.playerCount;
            if (scoreData.time) gameCompletion.time = scoreData.time;
            if (scoreData.strokes) gameCompletion.strokes = scoreData.strokes;
            if (scoreData.points) gameCompletion.gamePoints = scoreData.points;
            if (scoreData.putts) gameCompletion.totalPutts = scoreData.putts;
            if (scoreData.maxDistance) gameCompletion.maxDistance = scoreData.maxDistance;
            if (scoreData.rounds) gameCompletion.rounds = scoreData.rounds;
            if (scoreData.streak) gameCompletion.streak = scoreData.streak;
            if (scoreData.attempts) gameCompletion.attempts = scoreData.attempts;
            if (scoreData.totalMakes !== undefined) gameCompletion.totalMakes = scoreData.totalMakes;
            if (scoreData.totalAttempts !== undefined) gameCompletion.totalAttempts = scoreData.totalAttempts;
            if (scoreData.percentage !== undefined) gameCompletion.percentage = scoreData.percentage;
            if (scoreData.distance !== undefined) gameCompletion.distance = scoreData.distance;
        }

        // Save game for target user
        const gameCompletionId = await storageManager.saveGameCompletion(userId, gameCompletion);

        // Update user stats if not pending
        if (!requireApproval) {
            // Atomic increments — avoid race conditions on concurrent bulk logs
            const updates = {
                totalPoints: firebase.firestore.FieldValue.increment(points),
                totalGames: firebase.firestore.FieldValue.increment(1),
            };
            if (gameCompletion.totalMakes !== undefined) {
                updates.totalMakes = firebase.firestore.FieldValue.increment(gameCompletion.totalMakes || 0);
                updates.totalPutts = firebase.firestore.FieldValue.increment(gameCompletion.totalAttempts || 0);
            }
            await storageManager.updateUser(userId, updates);
            console.log('✅ Game stats updated (atomic):', { userId, pointsAdded: points });

            // Award Season XP — same as Group Scorer path
            await this.awardSeasonXpForUser(userId, 'playGame');

            // Check achievements — same as Group Scorer path
            try {
                const { achievementManager } = await import('./modules/achievements.js');
                if (achievementManager) {
                    await achievementManager.checkAchievementsForUser(userId);
                }
            } catch (e) { console.error('Achievement check error for', userId, e); }

            // Update challenges if this is for the current user
            const currentUser = userManager.getCurrentUser();
            if (currentUser && userId === currentUser.id) {
                await this.updateChallengesAfterActivity({
                    id: gameCompletionId,
                    date: gameCompletion.date,
                    points: points,
                    makes: gameCompletion.totalMakes || 0,
                    attempts: gameCompletion.totalAttempts || 0,
                    distance: gameCompletion.distance || 0
                }, 'game');
            }
        }

        return gameCompletion;
    }

    /**
     * Handle sharing performance stats
     */
    async handleSharePerformance() {
        const user = userManager.getCurrentUser();
        const stats = userManager.getStatistics();

        const avgAccuracy = stats.totalPutts > 0
            ? Math.round((stats.totalMakes / stats.totalPutts) * 100)
            : 0;

        const shareText = `🎯 My Putting Stats - ${user.displayName}

📊 Performance:
• Avg Accuracy: ${avgAccuracy}%
• Total Makes: ${stats.totalMakes}
• Total Attempts: ${stats.totalPutts}
• Best Session: ${stats.bestSession ? `${(() => {
    const pct = stats.bestSession.percentage;
    if (pct !== undefined && pct !== null) {
        const val = typeof pct === 'number' ? pct : parseFloat(pct);
        return (!isNaN(val) && isFinite(val)) ? val.toFixed(1) : '0.0';
    }
    return '0.0';
})()}% at ${stats.bestSession.distance}ft` : 'N/A'}
• Longest Streak: ${stats.longestStreak || 0} days

🎯 Total Sessions: ${user.totalSessions || 0}
📋 Total Routines: ${user.totalRoutines || 0}
🎮 Total Games: ${user.totalGames || 0}
⭐ Points: ${user.totalPoints || 0}

#DiscGolf #PuttingPractice`;

        // Try to use Web Share API if available
        if (navigator.share) {
            try {
                await navigator.share({
                    title: 'My Putting Stats',
                    text: shareText
                });
                this.showCustomAlert('Stats shared successfully!', 'success');
            } catch (error) {
                if (error.name !== 'AbortError') {
                    // Fall back to clipboard
                    this.copyToClipboard(shareText);
                }
            }
        } else {
            // Fall back to clipboard
            this.copyToClipboard(shareText);
        }
    }

    /**
     * Copy text to clipboard
     */
    copyToClipboard(text) {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text).then(() => {
                this.showCustomAlert('Stats copied to clipboard!', 'success');
            }).catch(() => {
                this.showCustomAlert('Could not copy stats', 'error');
            });
        } else {
            // Fallback for older browsers
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            try {
                document.execCommand('copy');
                this.showCustomAlert('Stats copied to clipboard!', 'success');
            } catch (err) {
                this.showCustomAlert('Could not copy stats', 'error');
            }
            document.body.removeChild(textarea);
        }
    }

    /**
     * Show achievement unlock splash screen
     */
    showBgUnlockToast(bg) {
        // Remove any existing toast
        document.querySelectorAll('.bg-unlock-toast').forEach(t => t.remove());
        const toast = document.createElement('div');
        toast.className = 'bg-unlock-toast';
        toast.innerHTML = `🎨 New Background Unlocked!<br><strong>${bg.emoji} ${bg.name}</strong><br><span style="font-size:0.75rem;opacity:0.85">Open Profile to use it</span>`;
        document.body.appendChild(toast);
        requestAnimationFrame(() => {
            requestAnimationFrame(() => toast.classList.add('show'));
        });
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 400);
        }, 4500);
    }

    showAchievementSplash(achievementId) {
        const achievement = ACHIEVEMENTS_CONFIG.find(a => a.id === achievementId);
        if (!achievement) return;

        this.state.achievementSplash = {
            id: achievement.id,
            name: achievement.name,
            icon: achievement.icon,
            desc: achievement.desc,
            points: achievement.points
        };

        this.render();

        // Trigger confetti animation
        this.triggerConfetti();

        // Track achievement unlock
        analyticsManager.trackAchievementUnlocked(achievement);

        // Auto-hide after 5 seconds
        setTimeout(() => {
            this.state.achievementSplash = null;
            this.render();
        }, 5000);
    }

    /**
     * Trigger confetti animation
     */
    triggerConfetti() {
        // Simple CSS confetti using emojis
        const confettiColors = ['🎉', '🎊', '⭐', '✨', '🏆', '🥇'];
        const confettiContainer = document.createElement('div');
        confettiContainer.className = 'confetti-container';
        confettiContainer.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:10001';
        document.body.appendChild(confettiContainer);

        // Create 30 confetti pieces
        for (let i = 0; i < 30; i++) {
            const confetti = document.createElement('div');
            confetti.textContent = confettiColors[Math.floor(Math.random() * confettiColors.length)];
            confetti.style.cssText = `
                position:absolute;
                left:${Math.random() * 100}%;
                top:-20px;
                font-size:${20 + Math.random() * 20}px;
                animation: confettiFall ${2 + Math.random() * 2}s linear forwards;
                opacity: ${0.7 + Math.random() * 0.3};
            `;
            confettiContainer.appendChild(confetti);
        }

        // Remove confetti after animation
        setTimeout(() => {
            document.body.removeChild(confettiContainer);
        }, 4000);
    }

    /**
     * Show custom styled alert
     */
    showCustomAlert(message, type = 'info') {
        // Use toast notifications instead of custom alert modal
        this.showToast({
            type: type,
            title: type === 'success' ? 'Success!' :
                   type === 'error' ? 'Error' :
                   type === 'warning' ? 'Warning' : 'Info',
            message: message,
            duration: type === 'error' ? 5000 : 4000
        });
    }

    /**
     * Load and calculate stats for another player
     */
    /**
     * Show player's recent practice in a modal
     */
    async showPlayerRecentPractice(playerId) {
        try {
            // Show loading state
            this.state.showLeaderboardPlayerPractice = playerId;
            this.state.loadingPlayerStats = true;
            this.render();

            // Load the player's data
            await this.loadOtherPlayerStats(playerId);

            // Clear loading state
            this.state.loadingPlayerStats = false;
            this.render();
        } catch (error) {
            console.error('Error showing player practice:', error);
            this.state.loadingPlayerStats = false;
            this.state.showLeaderboardPlayerPractice = null;
            this.showCustomAlert('Failed to load player stats. Please try again.', 'error');
        }
    }

    /**
     * Load other player's stats (sessions, games, routines)
     */
    async loadOtherPlayerStats(playerId) {
        try {
            // Check if already loaded for this player (and has achievements)
            if (this.state.otherPlayerStats && 
                this.state.otherPlayerStats.playerId === playerId &&
                this.state.otherPlayerStats.achievements !== undefined) {
                return;
            }

            // Fetch their data in parallel (including user doc for achievements)
            const [sessions, games, routines, playerDoc] = await Promise.all([
                storageManager.getUserSessions(playerId),
                storageManager.getGameCompletions(playerId),
                storageManager.getRoutineCompletions(playerId),
                storageManager.getUser(playerId)
            ]);

            // Calculate stats from sessions
            const totalPutts = sessions.reduce((sum, s) => sum + s.attempts, 0);
            const totalMakes = sessions.reduce((sum, s) => sum + s.makes, 0);
            const accuracy = totalPutts > 0 ? parseFloat(((totalMakes / totalPutts) * 100).toFixed(1)) : 0;

            // Find best session
            let bestSession = null;
            if (sessions.length > 0) {
                bestSession = sessions.reduce((best, s) =>
                    !best || s.points > best.points ? s : best
                , null);
            }

            // Find best accuracy
            let bestAccuracy = 0;
            if (sessions.length > 0) {
                const percentages = sessions.map(s => s.percentage).filter(p => p !== undefined && p !== null);
                if (percentages.length > 0) {
                    const maxVal = Math.max(...percentages);
                    bestAccuracy = (!isNaN(maxVal) && isFinite(maxVal)) ? parseFloat(maxVal.toFixed(1)) : 0;
                }
            }

            // Calculate average distance
            const totalDistance = sessions.reduce((sum, s) => sum + (s.distance * s.attempts), 0);
            const avgDistance = totalPutts > 0 ? parseFloat((totalDistance / totalPutts).toFixed(1)) : 0;

            // Cache the calculated stats with games, routines, sessions, and achievements
            this.state.otherPlayerStats = {
                playerId: playerId,
                stats: {
                    totalPutts,
                    totalMakes,
                    accuracy,
                    bestSession,
                    bestAccuracy,
                    avgDistance,
                    currentStreak: 0, // Would need date-based calculation
                    longestStreak: 0  // Would need date-based calculation
                },
                games: games || [],
                routines: routines || [],
                sessions: sessions || [],
                achievements: playerDoc?.achievements || []
            };

            // Don't render here - let the caller handle rendering

        } catch (error) {
            console.error('Error loading other player stats:', error);
            throw error; // Re-throw so caller can handle
        }
    }

    /**
     * Handle player search
     */
    async handlePlayerSearch() {
        const searchInput = document.getElementById('playerSearch');
        if (!searchInput) return;

        const searchQuery = searchInput.value.trim().toLowerCase();
        if (!searchQuery) {
            this.showCustomAlert('Please enter a player name', 'warning');
            return;
        }

        // Search in leaderboard
        const player = this.state.leaderboard.find(p =>
            p.displayName && p.displayName.toLowerCase().includes(searchQuery)
        );

        if (player) {
            // Clear cached stats when searching for a new player
            if (this.state.searchedPlayer !== player.id) {
                this.state.otherPlayerStats = null;
            }
            this.state.searchedPlayer = player.id;
            this.render();
        } else {
            this.showCustomAlert(`No player found matching "${searchQuery}"`, 'info');
        }
    }

    /**
     * Open game score modal
     */
    openGameScoreModal(gameId) {
        const game = PUTTING_GAMES.find(g => g.id === gameId);

        // For interactive games, launch bulk log wizard in single-player mode
        if (game && (gameId === 'around_the_world' || gameId === 'horse' || gameId === 'ladder_challenge')) {
            this.openBulkLogWizard('game', gameId);
            return;
        }

        // For other games, show traditional modal
        this.state.showGameScoreModal = true;
        this.state.selectedGameForScore = gameId;
        this.render();

        // Attach modal event listeners after render
        setTimeout(() => {
            const closeBtn = document.getElementById('closeGameScoreModal');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => this.closeGameScoreModal());
            }

            const cancelBtn = document.getElementById('cancelGameScore');
            if (cancelBtn) {
                cancelBtn.addEventListener('click', () => this.closeGameScoreModal());
            }

            const form = document.getElementById('gameScoreForm');
            if (form) {
                form.addEventListener('submit', (e) => this.handleGameScoreSubmit(e));
            }

            // Initialize game distance slider
            this.initDistanceSlider('gameDistSlider', (dist) => {
                const hidden = document.getElementById('puttingDistance');
                if (hidden) hidden.value = dist;
            }, 20);

            // Handle playerCount changes
            const playerCountInput = document.getElementById('playerCount');
            const playerSelectGroup = document.getElementById('playerSelectGroup');
            const scoringForPlayer = document.getElementById('scoringForPlayer');

            if (playerCountInput && playerSelectGroup && scoringForPlayer) {
                // Populate friends list
                const currentUser = authManager.getCurrentUser();
                const friendsList = this.state.friends || [];

                // Rebuild options when player count changes
                playerCountInput.addEventListener('input', () => {
                    const count = parseInt(playerCountInput.value || 1);

                    if (count > 1) {
                        // Show player selection
                        playerSelectGroup.style.display = 'block';

                        // Rebuild select options with current user + friends
                        scoringForPlayer.innerHTML = `
                            <option value="self">Myself (${currentUser?.displayName || 'Current User'})</option>
                            ${friendsList.map(friend => `
                                <option value="${friend.id}">${friend.displayName || friend.email || 'Friend'}</option>
                            `).join('')}
                        `;
                    } else {
                        // Hide player selection for single player
                        playerSelectGroup.style.display = 'none';
                    }
                });

                // Initial check
                playerCountInput.dispatchEvent(new Event('input'));
            }

            // Close on overlay click
            const overlay = document.getElementById('gameScoreModal');
            if (overlay) {
                overlay.addEventListener('click', (e) => {
                    if (e.target === overlay) {
                        this.closeGameScoreModal();
                    }
                });
            }
        }, 100);
    }

    /**
     * Close game score modal
     */
    closeGameScoreModal() {
        this.state.showGameScoreModal = false;
        this.state.selectedGameForScore = null;
        this.render();
    }

    /**
     * Handle game score submission
     */
    async handleGameScoreSubmit(e) {
        e.preventDefault();

        const game = PUTTING_GAMES.find(g => g.id === this.state.selectedGameForScore);
        if (!game) return;

        try {
            showSpinner('Saving game...');
            
            let scoreData = {};

            // Collect score data based on game type
            switch (game.scoring.type) {
                case 'time':
                    const completionTime = parseFloat(document.getElementById('gameTime').value);
                    scoreData = {
                        score: completionTime,
                        timeInMinutes: completionTime,
                        completionTime: completionTime, // For Around the World tracking
                        targetTime: 15,
                        completed: true // Mark as completed
                    };
                    break;

                case 'strokes':
                    scoreData = {
                        score: parseInt(document.getElementById('gameStrokes').value),
                        par: 18 // Could be dynamic
                    };
                    break;

                case 'points':
                    scoreData = {
                        score: parseInt(document.getElementById('gamePoints').value),
                        targetScore: 100,
                        totalPutts: parseInt(document.getElementById('totalPutts')?.value || 0)
                    };
                    break;

                case 'distance':
                    const maxDist = parseInt(document.getElementById('maxDistance').value);
                    scoreData = {
                        score: maxDist,
                        maxDistance: maxDist,
                        targetDistance: 40,
                        totalRounds: parseInt(document.getElementById('totalRounds')?.value || 0),
                        completed: maxDist >= 40 // Completed if reached 40ft
                    };
                    break;

                case 'streak':
                    const bestStreak = parseInt(document.getElementById('bestStreak').value);
                    scoreData = {
                        score: bestStreak,
                        streak: bestStreak,
                        perfectStreak: bestStreak,
                        targetStreak: 10,
                        totalAttempts: parseInt(document.getElementById('totalAttempts')?.value || 0),
                        completed: bestStreak >= 10,
                        allMade: bestStreak >= 10 // For Perfect Ten tracking
                    };
                    break;

                case 'elimination':
                    const won = document.querySelector('input[name="won"]:checked')?.value === 'true';
                    scoreData = {
                        score: won ? 1 : 0,
                        won: won,
                        lost: !won,
                        opponent: document.getElementById('opponentName')?.value || 'Unknown'
                    };
                    break;

                case 'rotations':
                    // Collect all 10 turn scores (makes and attempts)
                    const turns = [];
                    let totalMakes = 0;
                    let totalAttempts = 0;

                    for (let i = 1; i <= 10; i++) {
                        const makes = parseInt(document.getElementById(`turn${i}Makes`).value);
                        const attempts = parseInt(document.getElementById(`turn${i}Attempts`).value);

                        // Validate makes <= attempts
                        if (makes > attempts) {
                            this.showCustomAlert(`Turn ${i}: Makes cannot exceed attempts`, 'warning');
                            return;
                        }

                        turns.push({
                            turn: i,
                            makes: makes,
                            attempts: attempts,
                            percentage: attempts > 0 ? (makes / attempts * 100) : 0
                        });

                        totalMakes += makes;
                        totalAttempts += attempts;
                    }

                    const distance = parseInt(document.getElementById('puttingDistance').value);
                    const overallPercentage = totalAttempts > 0 ? (totalMakes / totalAttempts * 100) : 0;

                    scoreData = {
                        score: totalMakes,
                        totalMakes: totalMakes,
                        totalAttempts: totalAttempts,
                        percentage: overallPercentage,
                        distance: distance,
                        turns: turns,
                        targetScore: 70
                    };
                    break;

                case 'percentage':
                    const totalMakesPerc = parseInt(document.getElementById('totalMakes').value);
                    const totalAttemptsPerc = parseInt(document.getElementById('totalAttempts').value);
                    const percentageValue = (totalMakesPerc / totalAttemptsPerc * 100);

                    scoreData = {
                        score: totalMakesPerc,
                        totalMakes: totalMakesPerc,
                        totalAttempts: totalAttemptsPerc,
                        percentage: percentageValue,
                        distance: parseInt(document.getElementById('puttingDistance')?.value || 20),
                        targetPercentage: 70
                    };

                    break;
            }

            // Add player count (always capture this)
            const playerCount = parseInt(document.getElementById('playerCount')?.value || 1);
            scoreData.playerCount = playerCount;

            // Get selected player for scoring (if multiplayer)
            let targetUserId = null;
            if (playerCount > 1) {
                const scoringForPlayer = document.getElementById('scoringForPlayer');
                if (scoringForPlayer && scoringForPlayer.value !== 'self') {
                    targetUserId = scoringForPlayer.value;
                }
            }

            // Add notes if provided
            const notes = document.getElementById('gameNotes')?.value;
            if (notes) {
                scoreData.notes = notes;
            }

            console.log('🎮 Starting game with scoreData:', {
                gameType: game.scoring.type,
                scoreData: scoreData,
                targetUserId: targetUserId
            });

            // Check if offline - save locally
            if (!offlineQueueManager.checkOnline()) {
                const gameData = {
                    gameId: game.id,
                    gameName: game.name,
                    scoringType: game.scoring.type,
                    scoreData: scoreData,
                    targetUserId: targetUserId,
                    timestamp: new Date().toISOString()
                };
                offlineQueueManager.addToQueue('game', gameData);
                this.showToast({
                    type: 'warning',
                    title: '📵 Offline Mode',
                    message: 'Game saved locally. Will sync when online.',
                    duration: 5000
                });
                this.closeGameScoreModal();
                this.render();
                return;
            }

            // Start and complete game in one go
            gameTracker.startGame(game);
            const completedGame = await gameTracker.completeGame(scoreData, targetUserId);


            // Check achievements and show splash
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);

            // Award season XP for playing game
            const currentUser = userManager.getCurrentUser();
            if (currentUser && (!targetUserId || targetUserId === currentUser.id)) {
                await this.awardSeasonXp('playGame');
            }

            // Update challenges with game data
            if (currentUser && (!targetUserId || targetUserId === currentUser.id)) {
                await this.updateChallengesAfterActivity({
                    id: completedGame.id,
                    date: completedGame.date || getLocalDateString(),
                    points: completedGame.points || 0,
                    makes: scoreData.totalMakes || 0,
                    attempts: scoreData.totalAttempts || 0,
                    distance: scoreData.distance || 0
                }, 'game');
            }

            // Reload user after achievements to ensure points are updated
            await userManager.reloadCurrentUser();

            // Reload leaderboard and recent practice
            await this.loadLeaderboard();
            await this.loadRecentPractice();

            // Close modal
            this.closeGameScoreModal();

            removeSpinner();
            
            // Re-render to show new data
            this.render();

            // Show achievement splash if any
            if (newAchievements && newAchievements.length > 0) {
                this.showAchievementSplash(newAchievements[0]);
            }

            // Show success toast with points
            const wonText = scoreData.won !== undefined ? (scoreData.won ? ' - You won! 🎉' : ' - Better luck next time!') : '';
            this.showCustomAlert(`${game.name} logged! ${completedGame.points} points earned${wonText}`, 'success');

        } catch (error) {
            removeSpinner();
            console.error('Error logging game score:', error);
            this.showCustomAlert('Failed to log score: ' + error.message, 'error');
        }
    }

    /**
     * Render routine completion modal (matches practice session form style)
     */
    renderRoutineCompletionModal() {
        const routine = SUGGESTED_ROUTINES.find(r => r.id === this.state.selectedRoutineForCompletion);
        const currentUser = authManager.getCurrentUser();
        const user = userManager.getCurrentUser();
        if (!routine) return '';

        // Get current date/time
        const now = new Date();
        const dateValue = getLocalDateString(now);
        const timeValue = now.toTimeString().slice(0, 5);

        return `
            <div class="modal-overlay" id="routineCompletionModal">
                <div class="modal routine-completion-modal">
                    <div class="modal-header">
                        <h3>✅ Log Routine: ${routine.name}</h3>
                        <button type="button" class="close-modal-btn" id="closeRoutineCompletionModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <form id="routineCompletionForm" class="routine-completion-form">
                            <!-- Date & Time Row -->
                            <div class="form-row">
                                <div class="form-group">
                                    <label for="routineDate">📅 Date</label>
                                    <input type="date" id="routineDate" value="${dateValue}" required>
                                </div>
                                <div class="form-group">
                                    <label for="routineTime">🕐 Time</label>
                                    <input type="time" id="routineTime" value="${timeValue}" required>
                                </div>
                            </div>

                            <!-- Duration Timer -->
                            <div class="form-group timer-group">
                                <label>⏱️ Routine Duration</label>
                                <div class="duration-controls">
                                    <button type="button" class="btn btn-timer ${this.state.routineTimerRunning ? 'running' : ''}" id="startRoutineTimer">
                                        ${this.state.routineTimerRunning ? '⏸️ Pause' : '▶️ Start'} Timer
                                    </button>
                                    <div class="timer-display" id="routineDurationDisplay">
                                        <span class="timer-value">${this.formatTimerDisplay(this.state.routineTimerSeconds || 0)}</span>
                                    </div>
                                    <button type="button" class="btn btn-secondary btn-small" id="resetRoutineTimer" ${(this.state.routineTimerSeconds || 0) === 0 ? 'disabled' : ''}>
                                        🔄 Reset
                                    </button>
                                </div>
                                <input type="hidden" id="routineDurationMinutes" value="${Math.floor((this.state.routineTimerSeconds || 0) / 60)}">
                            </div>

                            <!-- Drill Results -->
                            <div class="drills-section">
                                <label class="section-label">🎯 Drill Results</label>
                                ${routine.drills.map((drill, idx) => `
                                    <div class="drill-completion-group">
                                        <h4>Drill ${idx + 1}: ${drill.distance}ft - ${drill.attempts} attempts</h4>
                                        <p class="drill-desc">${drill.description}</p>
                                        <div class="form-row">
                                            <div class="form-group">
                                                <label for="drill${idx}Makes">✅ Makes</label>
                                                <input type="number" id="drill${idx}Makes" min="0" max="${drill.attempts}" required>
                                            </div>
                                            <div class="form-group">
                                                <label for="drill${idx}Attempts">🎯 Attempts</label>
                                                <input type="number" id="drill${idx}Attempts" value="${drill.attempts}" min="1" max="100" required>
                                            </div>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>

                            <div class="form-actions">
                                <button type="submit" class="btn btn-primary btn-large">✅ Save Routine</button>
                                <button type="button" class="btn btn-secondary" id="cancelRoutineCompletion">Cancel</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render permissions modal
     */
    renderPermissionsModal() {
        const currentUser = userManager.getCurrentUser();

        return `
            <div class="modal-overlay" id="permissionsModal">
                <div class="modal permissions-modal">
                    <div class="modal-header">
                        <h3>🔐 Logging Permissions</h3>
                        <button type="button" class="close-modal-btn" id="closePermissionsModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <p class="modal-description">Manage who can log practice sessions on your behalf</p>

                        <!-- Pending Requests -->
                        <div class="permissions-section">
                            <h4>Pending Approvals</h4>
                            ${this.state.permissionRequests && this.state.permissionRequests.length > 0 ? `
                                <div class="permission-list">
                                    ${this.state.permissionRequests.map(req => `
                                        <div class="permission-item">
                                            <div class="permission-info">
                                                <span class="permission-name">${req.fromName}</span>
                                                <span class="permission-detail">${req.activityType} logged ${req.date}</span>
                                            </div>
                                            <div class="permission-actions">
                                                <button class="btn btn-success btn-small" data-request-id="${req.id}">
                                                    ✓ Approve
                                                </button>
                                                <button class="btn btn-danger btn-small" data-request-id="${req.id}">
                                                    ✕ Deny
                                                </button>
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : emptyStates.noPending()}
                        </div>

                        <!-- Logging History -->
                        <div class="permissions-section">
                            <h4>Recent Logging Activity</h4>
                            <p class="section-hint">Sessions logged by others on your behalf</p>
                            <div class="logging-history">
                                <p class="empty-state">View this in Recent Practice section</p>
                            </div>
                        </div>

                        <div class="form-actions">
                            <button type="button" class="btn btn-secondary" id="closePermissions">Close</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Open routine completion modal
     */
    openRoutineCompletionModal(routineId) {
        // Find the routine in SUGGESTED_ROUTINES
        const routine = SUGGESTED_ROUTINES.find(r => r.id === routineId);
        if (!routine) {
            this.showCustomAlert('Routine not found', 'error');
            return;
        }

        // Open the same bulk log wizard used by custom routines
        const currentUser = userManager.getCurrentUser();
        this.state.showBulkLogWizard = true;
        this.state.bulkLogStep = 1;
        this.state.bulkLogActivity = 'custom-routine';
        this.state.bulkSelectedRoutine = routine;
        this.state.bulkLogPlayers = currentUser ? [currentUser.id] : [];
        this.state.bulkActivityTab = 'routine';
        this.render();
        this.scheduleWizardListeners();
    }

    /**
     * Toggle routine timer start/pause
     */
    toggleRoutineTimer() {
        if (this.state.routineTimerRunning) {
            // Pause timer
            clearInterval(this.state.routineTimerInterval);
            this.state.routineTimerInterval = null;
            this.state.routineTimerRunning = false;
        } else {
            // Start timer
            this.state.routineTimerRunning = true;
            this.state.routineTimerInterval = setInterval(() => {
                this.state.routineTimerSeconds++;
                // Update display without full re-render
                const display = document.getElementById('routineDurationDisplay');
                if (display) {
                    display.querySelector('.timer-value').textContent = this.formatTimerDisplay(this.state.routineTimerSeconds);
                }
                // Update hidden input
                const hiddenInput = document.getElementById('routineDurationMinutes');
                if (hiddenInput) {
                    hiddenInput.value = Math.floor(this.state.routineTimerSeconds / 60);
                }
            }, 1000);
        }
        // Update button text
        const btn = document.getElementById('startRoutineTimer');
        if (btn) {
            btn.textContent = this.state.routineTimerRunning ? '⏸️ Pause Timer' : '▶️ Start Timer';
            btn.classList.toggle('running', this.state.routineTimerRunning);
        }
        // Enable reset button
        const resetBtn = document.getElementById('resetRoutineTimer');
        if (resetBtn) {
            resetBtn.disabled = this.state.routineTimerSeconds === 0;
        }
    }

    /**
     * Reset routine timer
     */
    resetRoutineTimer() {
        // Stop if running
        if (this.state.routineTimerInterval) {
            clearInterval(this.state.routineTimerInterval);
            this.state.routineTimerInterval = null;
        }
        this.state.routineTimerRunning = false;
        this.state.routineTimerSeconds = 0;
        
        // Update display
        const display = document.getElementById('routineDurationDisplay');
        if (display) {
            display.querySelector('.timer-value').textContent = this.formatTimerDisplay(0);
        }
        // Update button
        const btn = document.getElementById('startRoutineTimer');
        if (btn) {
            btn.textContent = '▶️ Start Timer';
            btn.classList.remove('running');
        }
        // Update hidden input
        const hiddenInput = document.getElementById('routineDurationMinutes');
        if (hiddenInput) {
            hiddenInput.value = 0;
        }
        // Disable reset button
        const resetBtn = document.getElementById('resetRoutineTimer');
        if (resetBtn) {
            resetBtn.disabled = true;
        }
    }

    /**
     * Close routine completion modal
     */
    closeRoutineCompletionModal() {
        // Clean up timer
        if (this.state.routineTimerInterval) {
            clearInterval(this.state.routineTimerInterval);
            this.state.routineTimerInterval = null;
        }
        this.state.routineTimerRunning = false;
        this.state.routineTimerSeconds = 0;
        
        this.state.showRoutineCompletionModal = false;
        this.state.selectedRoutineForCompletion = null;
        this.render();
    }

    /**
     * Handle routine completion submission
     */
    async handleRoutineCompletionSubmit(e) {
        e.preventDefault();

        const routine = SUGGESTED_ROUTINES.find(r => r.id === this.state.selectedRoutineForCompletion);
        if (!routine) return;

        try {
            showSpinner('Saving routine...');
            
            // Get date and time values
            const routineDate = document.getElementById('routineDate').value;
            const routineTime = document.getElementById('routineTime').value;
            const durationMinutes = parseInt(document.getElementById('routineDurationMinutes')?.value || 0);

            // Combine date and time into timestamp
            const timestamp = new Date(`${routineDate}T${routineTime}`).toISOString();

            // Collect drill data
            const drills = routine.drills.map((drill, idx) => {
                const makes = parseInt(document.getElementById(`drill${idx}Makes`).value);
                const attempts = parseInt(document.getElementById(`drill${idx}Attempts`).value);

                return {
                    drillNumber: idx + 1,
                    distance: drill.distance,
                    targetAttempts: drill.attempts,
                    description: drill.description,
                    makes,
                    attempts,
                    percentage: (makes / attempts) * 100,
                    completed: true
                };
            });

            // Calculate overall stats
            const totalMakes = drills.reduce((sum, d) => sum + d.makes, 0);
            const totalAttempts = drills.reduce((sum, d) => sum + d.attempts, 0);
            const overallPercentage = (totalMakes / totalAttempts) * 100;

            // Calculate points for routine
            const routinePoints = calculateRoutinePoints(drills);

            // Clear timer if running
            if (this.state.routineTimerInterval) {
                clearInterval(this.state.routineTimerInterval);
                this.state.routineTimerInterval = null;
            }
            this.state.routineTimerRunning = false;
            this.state.routineTimerSeconds = 0;

            // Fetch weather data if enabled
            const currentUser = userManager.getCurrentUser();
            let weatherData = null;
            try {
                const weatherModule = await import('./modules/weather.js');
                const weatherService = weatherModule.weatherService;
                weatherData = await fetchWeatherForPlayer(currentUser?.id, weatherService);
            } catch (error) {
                // Silently fail - weather is optional
            }

            // Create completion record
            const completion = {
                routineId: routine.id,
                routineName: routine.name,
                date: routineDate,
                timestamp,
                startTime: new Date(new Date(timestamp).getTime() - durationMinutes * 60000).toISOString(),
                endTime: timestamp,
                duration: durationMinutes > 0 ? durationMinutes : null,
                drills,
                points: routinePoints,
                weather: weatherData,
                totalStats: {
                    totalDrills: drills.length,
                    completedDrills: drills.length,
                    totalMakes,
                    totalAttempts,
                    overallPercentage: Math.round(overallPercentage * 10) / 10
                },
                completed: true
            };

            // Check if offline - save locally
            if (!offlineQueueManager.checkOnline()) {
                offlineQueueManager.addToQueue('routine', completion);
                this.showToast({
                    type: 'warning',
                    title: '📵 Offline Mode',
                    message: 'Routine saved locally. Will sync when online.',
                    duration: 5000
                });
                this.closeRoutineCompletionModal();
                this.render();
                return;
            }

            const recipientUserId = currentUser?.id;

            if (recipientUserId) {
                const recipientUser = currentUser;

                // Save to Firestore
                if (recipientUser) {
                    await storageManager.saveRoutineCompletion(recipientUserId, completion);

                    // Increment the routine's timesCompleted counter
                    await storageManager.incrementRoutineCompletion(routine.id);

                    // Increment totalRoutines counter and add points + makes/putts
                    recipientUser.totalRoutines = (recipientUser.totalRoutines || 0) + 1;
                    recipientUser.totalPoints = (recipientUser.totalPoints || 0) + routinePoints;
                    recipientUser.totalMakes = (recipientUser.totalMakes || 0) + totalMakes;
                    recipientUser.totalPutts = (recipientUser.totalPutts || 0) + totalAttempts;
                    await storageManager.saveUser(recipientUser);
                }
            }

            // Check achievements and show splash
            const newAchievements = await achievementManager.checkAchievements(this.state.recentRoutines || [], this.state.recentGames || []);
            if (newAchievements && newAchievements.length > 0) {
                this.showAchievementSplash(newAchievements[0]);
            }

            // Award season XP for completing routine
            await this.awardSeasonXp('completeRoutine');

            // Update challenges with routine data
            await this.updateChallengesAfterActivity({
                id: completion.routineId,
                date: completion.date,
                points: routinePoints,
                makes: totalMakes,
                attempts: totalAttempts,
                distance: drills[0]?.distance || 0
            }, 'routine');

            // Reload user after achievements to ensure points are updated
            await userManager.reloadCurrentUser();

            // Reload leaderboard and recent practice
            await this.loadLeaderboard();
            await this.loadRecentPractice();

            // Close modal
            this.closeRoutineCompletionModal();

            removeSpinner();
            
            // Re-render to show new data
            this.render();

            // Show success toast with points
            this.showCustomAlert(`Routine logged! ${routine.name}: ${totalMakes}/${totalAttempts} (${Math.round(overallPercentage)}%) - ${routinePoints} points earned`, 'success');

        } catch (error) {
            removeSpinner();
            console.error('Error logging routine completion:', error);
            this.showCustomAlert('Failed to log routine completion: ' + error.message, 'error');
        }
    }

    /**
     * Render friends list in profile (includes pending requests)
     */
    renderFriendsList(user) {
        const friends = this.state.friends || [];
        const pendingRequests = this.state.pendingFriendRequests || [];

        let html = '';

        // Show pending friend requests first
        if (pendingRequests.length > 0) {
            html += `
                <div class="profile-friend-requests">
                    <h5>📨 Friend Requests (${pendingRequests.length})</h5>
                    ${pendingRequests.map(req => `
                        <div class="friend-item pending" data-friend-id="${req.fromUserId || req.id}">
                            <div class="friend-avatar">
                                ${req.fromProfilePicture
                                    ? `<img src="${req.fromProfilePicture}" alt="${req.fromDisplayName}">`
                                    : `<div class="avatar-placeholder">${(req.fromDisplayName || 'U')[0].toUpperCase()}</div>`
                                }
                            </div>
                            <div class="friend-info">
                                <div class="friend-name">${req.fromDisplayName || 'Unknown'}</div>
                                <div class="friend-stats">${req.fromTotalPoints || 0} points</div>
                            </div>
                            <div class="friend-actions">
                                <button type="button" class="btn btn-success btn-small accept-friend-btn" data-id="${req.fromUserId || req.id}">
                                    ✓
                                </button>
                                <button type="button" class="btn btn-secondary btn-small decline-friend-btn" data-id="${req.fromUserId || req.id}">
                                    ✕
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        // Show friends list
        if (friends.length === 0 && pendingRequests.length === 0) {
            return emptyStates.noFriends();
        }

        if (friends.length > 0) {
            html += friends.map(friend => `
                <div class="friend-item" data-friend-id="${friend.id}">
                    <div class="friend-avatar">
                        ${friend.photoURL || friend.profilePictureURL
                            ? `<img src="${friend.photoURL || friend.profilePictureURL}" alt="${friend.displayName}">`
                            : `<div class="avatar-placeholder">${(friend.displayName || 'U')[0].toUpperCase()}</div>`
                        }
                    </div>
                    <div class="friend-info">
                        <div class="friend-name">${friend.displayName || 'Unknown'}</div>
                        <div class="friend-stats">${friend.totalPoints || 0} points • ${friend.totalSessions || 0} sessions</div>
                    </div>
                    <button type="button" class="btn btn-danger btn-small remove-friend-btn" data-friend-id="${friend.id}">
                        Remove
                    </button>
                </div>
            `).join('');
        }

        return html;
    }

    /**
     * Render Friends slide-out panel
     */
    renderFriendsPanel() {
        const friends = this.state.friends || [];
        const pendingRequests = this.state.pendingFriendRequests || [];
        const sentRequests = this.state.sentFriendRequests || [];
        const searchResults = this.state.friendSearchResults || [];
        const leaderboardPlayers = this.state.leaderboard || [];

        // Get current user and existing friend IDs to filter suggestions
        const currentUser = userManager.getCurrentUser();
        const friendIds = friends.map(f => f.id);
        const pendingIds = pendingRequests.map(r => r.fromUserId || r.id);
        const sentIds = sentRequests.map(r => r.toUserId);

        // Suggest players from leaderboard who aren't already friends or pending (either direction)
        const suggestedPlayers = leaderboardPlayers
            .filter(p => p.id !== currentUser?.id && !friendIds.includes(p.id) && !pendingIds.includes(p.id))
            .slice(0, 5);

        const addFriendBtn = (playerId) => {
            if (sentIds.includes(playerId)) {
                return `<button class="btn btn-sm btn-secondary" disabled>⏳ Pending</button>`;
            }
            return `<button class="btn btn-sm btn-primary add-friend-panel-btn" data-id="${playerId}">+ Add</button>`;
        };

        return `
            <div class="slide-panel-overlay" id="friendsPanelOverlay">
                <div class="slide-panel friends-panel">
                    <div class="slide-panel-header">
                        <h3>👥 Friends</h3>
                        <button class="slide-panel-close" id="closeFriendsPanel">✕</button>
                    </div>

                    <div class="slide-panel-content">
                        <!-- Pending Friend Requests Section -->
                        ${pendingRequests.length > 0 ? `
                            <div class="panel-section">
                                <h4>📨 Friend Requests (${pendingRequests.length})</h4>
                                <div class="friend-requests-list">
                                    ${pendingRequests.map(req => `
                                        <div class="friend-request-item pending" data-id="${req.fromUserId || req.id}">
                                            <div class="friend-avatar">
                                                ${req.fromProfilePicture
                                                    ? `<img src="${req.fromProfilePicture}" alt="${req.fromDisplayName}">`
                                                    : `<div class="avatar-placeholder">${(req.fromDisplayName || '?')[0].toUpperCase()}</div>`
                                                }
                                            </div>
                                            <div class="friend-info">
                                                <span class="friend-name">${req.fromDisplayName}</span>
                                                <span class="friend-meta">${req.fromTotalPoints?.toLocaleString() || 0} pts</span>
                                            </div>
                                            <div class="friend-actions">
                                                <button class="btn btn-sm btn-success accept-friend-btn" data-id="${req.fromUserId || req.id}" title="Accept">✓</button>
                                                <button class="btn btn-sm btn-secondary decline-friend-btn" data-id="${req.fromUserId || req.id}" title="Decline">✕</button>
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}

                        <!-- My Friends Section -->
                        <div class="panel-section">
                            <h4>👥 My Friends (${friends.length})</h4>
                            ${friends.length > 0 ? `
                                <div class="friends-list">
                                    ${friends.map(friend => `
                                        <div class="friend-item" data-id="${friend.id}">
                                            <div class="friend-avatar">
                                                ${friend.profilePictureURL
                                                    ? `<img src="${friend.profilePictureURL}" alt="${friend.displayName}">`
                                                    : `<div class="avatar-placeholder">${(friend.displayName || '?')[0].toUpperCase()}</div>`
                                                }
                                            </div>
                                            <div class="friend-info">
                                                <span class="friend-name">${friend.displayName}</span>
                                                <span class="friend-meta">${friend.totalPoints?.toLocaleString() || 0} pts</span>
                                            </div>
                                            <div class="friend-actions">
                                                <button class="btn btn-sm btn-primary challenge-friend-btn" data-id="${friend.id}" title="Challenge">⚔️</button>
                                                <button class="btn btn-sm btn-accent compare-friend-btn" data-id="${friend.id}" title="Compare">⚖️</button>
                                                <button class="btn btn-sm btn-secondary view-friend-btn" data-id="${friend.id}" title="View Stats">📊</button>
                                                <button class="btn btn-sm btn-secondary remove-friend-btn" data-id="${friend.id}" title="Remove">✕</button>
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : `
                                <div class="empty-state-small">
                                    <p>No friends yet!</p>
                                    <p class="text-muted">Search or add from suggestions below.</p>
                                </div>
                            `}
                        </div>

                        <!-- Friend Activity Feed Section -->
                        <div class="panel-section">
                            <h4>📰 Friend Activity</h4>
                            ${this.renderFriendActivityInPanel()}
                        </div>

                        <!-- Search Section -->
                        <div class="panel-section">
                            <h4>🔍 Find Friends</h4>
                            <div class="add-friend-section">
                                <input type="text" class="form-input" id="panelFriendSearchInput" placeholder="Search by name...">
                                <button class="btn btn-primary btn-sm" id="panelSearchFriendBtn">Search</button>
                            </div>
                            ${searchResults.length > 0 ? `
                                <div class="search-results">
                                    <p class="search-results-label">Search Results:</p>
                                    ${searchResults.map(player => `
                                        <div class="friend-request-item">
                                            <div class="friend-avatar">
                                                ${player.profilePictureURL
                                                    ? `<img src="${player.profilePictureURL}" alt="${player.displayName}">`
                                                    : `<div class="avatar-placeholder">${(player.displayName || '?')[0].toUpperCase()}</div>`
                                                }
                                            </div>
                                            <div class="friend-info">
                                                <span class="friend-name">${player.displayName}</span>
                                                <span class="friend-meta">${player.totalPoints?.toLocaleString() || 0} pts</span>
                                            </div>
                                            ${addFriendBtn(player.id)}
                                        </div>
                                    `).join('')}
                                </div>
                            ` : ''}
                        </div>

                        <!-- Suggested Players Section -->
                        ${suggestedPlayers.length > 0 ? `
                            <div class="panel-section">
                                <h4>💡 Suggested Players</h4>
                                <div class="search-results">
                                    ${suggestedPlayers.map(player => `
                                        <div class="friend-request-item">
                                            <div class="friend-avatar">
                                                ${player.profilePictureURL
                                                    ? `<img src="${player.profilePictureURL}" alt="${player.displayName}">`
                                                    : `<div class="avatar-placeholder">${(player.displayName || '?')[0].toUpperCase()}</div>`
                                                }
                                            </div>
                                            <div class="friend-info">
                                                <span class="friend-name">${player.displayName}</span>
                                                <span class="friend-meta">${player.totalPoints?.toLocaleString() || 0} pts</span>
                                            </div>
                                            ${addFriendBtn(player.id)}
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render friend activity for the Friends Panel
     */
    renderFriendActivityInPanel() {
        const activities = this.state.activityFeed || [];
        const currentUser = userManager.getCurrentUser();

        if (activities.length === 0) {
            return `
                <div class="empty-state-small">
                    <span class="empty-icon">📭</span>
                    <p>No friend activity yet</p>
                    <p class="text-muted">Add friends to see their practice sessions!</p>
                </div>
            `;
        }

        return `
            <div class="friend-activity-list">
                ${activities.slice(0, 10).map(activity => {
                    let activityIcon = '🎯';
                    let activityText = 'practiced';

                    if (activity.type === 'session') {
                        activityIcon = '🎯';
                        activityText = `${activity.makes}/${activity.attempts} from ${activity.distance}ft`;
                    } else if (activity.type === 'routine') {
                        activityIcon = '📋';
                        activityText = `completed ${activity.routineName}`;
                    } else if (activity.type === 'game') {
                        activityIcon = '🎮';
                        activityText = `played ${activity.gameName}`;
                    } else if (activity.type === 'achievement') {
                        activityIcon = '🏆';
                        activityText = `earned ${activity.achievementName}`;
                    }

                    return `
                        <div class="friend-activity-item">
                            <div class="friend-avatar-small">
                                ${activity.userProfilePicture
                                    ? `<img src="${activity.userProfilePicture}" alt="${activity.userDisplayName}">`
                                    : `<div class="avatar-placeholder-sm">${(activity.userDisplayName || 'U')[0].toUpperCase()}</div>`
                                }
                            </div>
                            <div class="activity-info">
                                <span class="activity-user">${activity.userDisplayName}</span>
                                <span class="activity-detail">${activityIcon} ${activityText}</span>
                                <span class="activity-time">${activity.timeAgo || this.getTimeAgo(activity.timestamp)}</span>
                            </div>
                            ${activity.points ? `<span class="activity-pts">+${activity.points}</span>` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    /**
     * Render Notifications slide-out panel
     */
    renderNotificationsPanel() {
        const notifications = this.state.allNotifications || [];
        const unreadCount = this.state.unreadNotifications?.length || 0;
        const currentUser = userManager.getCurrentUser();
        
        // H2H challenges pending (points-based)
        const pendingChallenges = (this.state.challenges || []).filter(c =>
            c.status === 'pending' && c.toUserId === currentUser?.id
        );
        
        // H2H challenges pending (ELO-based)
        const pendingH2HChallenges = (this.state.h2hChallenges || []).filter(c =>
            c.status === 'pending' && c.toUserId === currentUser?.id
        );

        return `
            <div class="slide-panel-overlay" id="notificationsPanelOverlay">
                <div class="slide-panel notifications-panel">
                    <div class="slide-panel-header">
                        <h3>🔔 Notifications ${unreadCount > 0 ? `(${unreadCount} new)` : ''}</h3>
                        <button class="slide-panel-close" id="closeNotificationsPanel">✕</button>
                    </div>

                    <div class="slide-panel-content">
                        ${pendingH2HChallenges.length > 0 ? `
                            <div class="panel-section">
                                <h4>⚔️ H2H Challenge Requests</h4>
                                <div class="challenges-list">
                                    ${pendingH2HChallenges.map(c => `
                                        <div class="challenge-item h2h-challenge" data-id="${c.id}">
                                            <div class="challenge-info">
                                                <div class="challenge-from">
                                                    <strong>${c.fromDisplayName}</strong> wants a Head-to-Head!
                                                </div>
                                                <div class="challenge-desc">${
                                                    c.type === 'points' ? '💰 Most Points' :
                                                    c.type === 'accuracy' ? '🎯 Best Accuracy' :
                                                    '📊 Most Sessions'
                                                } over ${c.duration} days</div>
                                                ${c.message ? `<div class="challenge-message">"${c.message}"</div>` : ''}
                                            </div>
                                            <div class="challenge-actions">
                                                <button class="btn btn-sm btn-success accept-h2h-btn" data-id="${c.id}">Accept</button>
                                                <button class="btn btn-sm btn-secondary decline-h2h-btn" data-id="${c.id}">Decline</button>
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}

                        ${pendingChallenges.length > 0 ? `
                            <div class="panel-section">
                                <h4>🎯 H2H Challenge Requests</h4>
                                <div class="challenges-list">
                                    ${pendingChallenges.map(c => `
                                        <div class="challenge-item" data-id="${c.id}">
                                            <div class="challenge-info">
                                                <div class="challenge-from">
                                                    <strong>${c.fromDisplayName}</strong> challenged you!
                                                </div>
                                                <div class="challenge-desc">${c.description}</div>
                                                <div class="challenge-meta">
                                                    ${c.duration} days • ${c.wagerPoints || 0} pts wager
                                                </div>
                                            </div>
                                            <div class="challenge-actions">
                                                <button class="btn btn-sm btn-success accept-challenge-btn" data-id="${c.id}">Accept</button>
                                                <button class="btn btn-sm btn-secondary decline-challenge-btn" data-id="${c.id}">Decline</button>
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}

                        ${unreadCount > 0 ? `
                            <button class="btn btn-secondary btn-sm btn-block" id="markAllReadBtn" style="margin-bottom: 1rem;">
                                ✓ Mark all as read
                            </button>
                        ` : ''}

                        ${notifications.length > 0 ? `
                            <div class="notifications-list">
                                ${notifications.filter(n => !n.type || n.type !== 'challenge').map(n => `
                                    <div class="notification-item ${!n.read ? 'unread' : ''}" data-id="${n.id}">
                                        <span class="notification-icon">${n.icon}</span>
                                        <div class="notification-content">
                                            <span class="notification-text">${n.text}</span>
                                            <span class="notification-time">${n.time || this.getTimeAgo(n.timestamp)}</span>
                                        </div>
                                        ${!n.read ? '<span class="unread-dot"></span>' : ''}
                                    </div>
                                `).join('')}
                            </div>
                            ${notifications.length > 10 ? `
                                <button class="btn btn-secondary btn-sm btn-block" id="clearOldNotificationsBtn" style="margin-top: 1rem;">
                                    🗑️ Clear old notifications
                                </button>
                            ` : ''}
                        ` : `
                            ${pendingChallenges.length === 0 ? `
                                <div class="empty-state-small">
                                    <p>🔔 No notifications yet</p>
                                    <p class="text-muted">Notifications will appear here as you use the app.</p>
                                </div>
                            ` : ''}
                        `}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Get time ago string from timestamp
     */
    getTimeAgo(timestamp) {
        if (!timestamp) return '';
        const seconds = Math.floor((new Date() - new Date(timestamp)) / 1000);
        if (seconds < 60) return 'Just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
        return `${Math.floor(seconds / 86400)}d ago`;
    }

    /**
     * Render social icons (Friends, Notifications, Teams, Season) for tab headers
     */
    renderSocialIcons(suffix = '') {
        const pendingCount = this.state.pendingFriendRequests?.length || 0;
        const unreadCount = this.state.unreadNotifications?.length || 0;
        const hasTeam = !!this.state.userTeam;
        const seasonLevel = this.state.seasonProgress?.level || 1;

        return `
            <button class="section-icon-btn" id="seasonBtn${suffix}" title="Season Pass">
                🎮
                <span class="section-badge-small">${seasonLevel}</span>
            </button>

            <button class="section-icon-btn" id="friendsBtn${suffix}" title="Friends">
                👥
                ${pendingCount > 0 ? `<span class="section-badge">${pendingCount}</span>` : ''}
            </button>
            <button class="section-icon-btn" id="notificationsBtn${suffix}" title="Notifications">
                🔔
                ${unreadCount > 0 ? `<span class="section-badge">${unreadCount}</span>` : ''}
            </button>
        `;
    }

    /**
     * Get season tooltip with dates
     */
    getSeasonTooltip() {
        const season = this.state.currentSeason || teamsLeaguesManager.getCurrentSeason();
        if (!season) return 'Season XP rankings - Earn XP from activities to level up!';
        
        const startDate = season.startDate ? new Date(season.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
        const endDate = season.endDate ? new Date(season.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
        
        return `${season.name || 'Season'}: ${startDate} - ${endDate}. Earn XP from activities to level up and unlock rewards!`;
    }

    /**
     * Render Challenge Modal
     */
    renderChallengeModal() {
        const target = this.state.challengeTarget;
        if (!target) return '';

        return `
            <div class="modal-overlay" id="challengeModal">
                <div class="modal challenge-modal">
                    <div class="modal-header">
                        <h3>⚔️ Challenge ${target.displayName}</h3>
                        <button class="modal-close" id="closeChallengeModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <div class="challenge-target-info">
                            <div class="friend-avatar">
                                ${target.profilePictureURL
                                    ? `<img src="${target.profilePictureURL}" alt="${target.displayName}">`
                                    : `<div class="avatar-placeholder">${(target.displayName || '?')[0].toUpperCase()}</div>`
                                }
                            </div>
                            <div>
                                <strong>${target.displayName}</strong>
                                <p>${target.totalPoints?.toLocaleString() || 0} points</p>
                            </div>
                        </div>

                        <div class="form-group">
                            <label>Challenge Type</label>
                            <select id="challengeType" class="form-select">
                                <option value="accuracy" ${this.state.challengeType === 'accuracy' ? 'selected' : ''}>Best Accuracy This Week</option>
                                <option value="points" ${this.state.challengeType === 'points' ? 'selected' : ''}>Most Points Earned</option>
                                <option value="sessions" ${this.state.challengeType === 'sessions' ? 'selected' : ''}>Most Practice Sessions</option>
                                <option value="distance" ${this.state.challengeType === 'distance' ? 'selected' : ''}>Longest Putt Made</option>
                            </select>
                        </div>

                        <div class="form-group">
                            <label>Duration</label>
                            <select id="challengeDuration" class="form-select">
                                <option value="3" ${this.state.challengeDuration === 3 ? 'selected' : ''}>3 Days</option>
                                <option value="7" ${this.state.challengeDuration === 7 ? 'selected' : ''}>1 Week</option>
                                <option value="14" ${this.state.challengeDuration === 14 ? 'selected' : ''}>2 Weeks</option>
                                <option value="30" ${this.state.challengeDuration === 30 ? 'selected' : ''}>1 Month</option>
                            </select>
                        </div>

                        <div class="form-group">
                            <label>Wager Points (Winner takes all!)</label>
                            <input type="number" id="challengeWager" class="form-input"
                                   value="${this.state.challengeWager || 100}" min="0" max="1000" step="50">
                            <p class="form-help">Both players put up this amount. Winner gets both!</p>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" id="cancelChallengeBtn">Cancel</button>
                        <button class="btn btn-primary" id="sendChallengeBtn">⚔️ Send Challenge</button>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render edit routine modal
     */
    renderEditRoutineModal() {
        const routine = this.state.recentRoutines.find(r => r.id === this.state.editingRoutine);
        if (!routine) return '';

        // Parse the existing date and time using local time
        const endTime = new Date(routine.endTime);
        const dateStr = getLocalDateString(endTime);
        const timeStr = endTime.toTimeString().slice(0, 5);

        // Support both 'drills' (built-in routines) and 'drillScores' (custom routines)
        const drillData = routine.drills || routine.drillScores || [];
        const hasDrills = drillData.length > 0;

        return `
            <div class="modal-overlay" id="editRoutineModal">
                <div class="modal">
                    <div class="modal-header">
                        <h3>✏️ Edit Routine: ${routine.routineName}</h3>
                        <button type="button" class="close-modal-btn">✕</button>
                    </div>
                    <div class="modal-body">
                        <form id="editRoutineForm">
                            <div class="form-row" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                                <div class="form-group">
                                    <label for="editRoutineDate">Date</label>
                                    <input type="date" id="editRoutineDate" value="${dateStr}" required>
                                </div>
                                <div class="form-group">
                                    <label for="editRoutineTime">Time</label>
                                    <input type="time" id="editRoutineTime" value="${timeStr}" required>
                                </div>
                            </div>

                            <div class="form-group">
                                <label for="editRoutineDuration">Duration (minutes)</label>
                                <input type="number" id="editRoutineDuration" min="1" max="180" value="${parseInt(routine.duration) || 30}" required>
                            </div>

                            ${hasDrills ? `
                                <h4 style="margin-top: 20px; margin-bottom: 10px;">Drill Performance</h4>
                                ${drillData.map((drill, idx) => `
                                    <div class="drill-edit-group" style="background: var(--bg-secondary, #f5f5f5); padding: 15px; margin-bottom: 10px; border-radius: 8px;">
                                        <h5>Drill ${idx + 1}: ${drill.distance}ft</h5>
                                        <div class="form-row" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                                            <div class="form-group">
                                                <label for="editDrill${idx}Makes">Makes</label>
                                                <input type="number"
                                                       id="editDrill${idx}Makes"
                                                       min="0"
                                                       max="${drill.attempts || 100}"
                                                       value="${drill.makes || 0}"
                                                       required>
                                            </div>
                                            <div class="form-group">
                                                <label for="editDrill${idx}Attempts">Attempts</label>
                                                <input type="number"
                                                       id="editDrill${idx}Attempts"
                                                       min="1"
                                                       max="100"
                                                       value="${drill.attempts || 10}"
                                                       required>
                                            </div>
                                        </div>
                                    </div>
                                `).join('')}
                            ` : ''}

                            <div class="form-actions">
                                <button type="submit" class="btn btn-primary">Update Routine</button>
                                <button type="button" class="btn btn-secondary">Cancel</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render edit game modal
     */
    renderEditGameModal() {
        const game = this.state.recentGames.find(g => g.id === this.state.editingGame);
        if (!game) return '';

        // Parse the existing date and time using local time
        const endTime = new Date(game.endTime);
        const dateStr = getLocalDateString(endTime);
        const timeStr = endTime.toTimeString().slice(0, 5);

        return `
            <div class="modal-overlay" id="editGameModal">
                <div class="modal">
                    <div class="modal-header">
                        <h3>✏️ Edit Game: ${game.gameName}</h3>
                        <button type="button" class="close-modal-btn">✕</button>
                    </div>
                    <div class="modal-body">
                        <form id="editGameForm">
                            <div class="form-row" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                                <div class="form-group">
                                    <label for="editGameDate">Date</label>
                                    <input type="date" id="editGameDate" value="${dateStr}" required>
                                </div>
                                <div class="form-group">
                                    <label for="editGameTime">Time</label>
                                    <input type="time" id="editGameTime" value="${timeStr}" required>
                                </div>
                            </div>

                            <div class="form-group">
                                <label for="editGameScore">Score</label>
                                <input type="number" id="editGameScore" min="0" max="1000" value="${game.score || 0}" required>
                            </div>

                            ${game.totalMakes !== undefined && game.totalAttempts !== undefined ? `
                                <div class="form-row" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                                    <div class="form-group">
                                        <label for="editGameMakes">Total Makes</label>
                                        <input type="number" id="editGameMakes" min="0" value="${game.totalMakes || 0}" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="editGameAttempts">Total Attempts</label>
                                        <input type="number" id="editGameAttempts" min="1" value="${game.totalAttempts || 0}" required>
                                    </div>
                                </div>
                            ` : ''}

                            ${game.distance !== undefined ? `
                                <div class="form-group">
                                    <label for="editGameDistance">Distance (feet)</label>
                                    <input type="number" id="editGameDistance" min="10" max="50" value="${game.distance || 20}" required>
                                </div>
                            ` : ''}

                            ${game.timeInMinutes !== undefined ? `
                                <div class="form-group">
                                    <label for="editGameDuration">Duration (minutes)</label>
                                    <input type="number" id="editGameDuration" min="0.5" step="0.5" max="120" value="${game.timeInMinutes || 0}" required>
                                </div>
                            ` : ''}

                            <div class="form-group">
                                <label for="editGamePlayerCount">Player Count</label>
                                <input type="number" id="editGamePlayerCount" min="1" max="8" value="${game.playerCount || 1}" required>
                            </div>

                            <div class="form-actions">
                                <button type="submit" class="btn btn-primary">Update Game</button>
                                <button type="button" class="btn btn-secondary">Cancel</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Close edit routine modal
     */
    closeEditRoutineModal() {
        this.state.showEditRoutineModal = false;
        this.state.editingRoutine = null;
        this.render();
    }

    /**
     * Close edit game modal
     */
    closeEditGameModal() {
        this.state.showEditGameModal = false;
        this.state.editingGame = null;
        this.render();
    }

    /**
     * Handle manual sync of pending items
     */
    async handleSyncPending() {
        const queueCount = offlineQueueManager.getQueueCount();
        
        if (queueCount === 0) {
            this.showToast({
                type: 'info',
                title: 'No Pending Items',
                message: 'All data is synced!',
                duration: 2000
            });
            return;
        }

        if (!navigator.onLine) {
            this.showToast({
                type: 'warning',
                title: 'Offline',
                message: 'You\'re offline. Items will sync automatically when you\'re back online.',
                duration: 3000
            });
            return;
        }

        this.showToast({
            type: 'info',
            title: 'Syncing...',
            message: `Syncing ${queueCount} pending item${queueCount > 1 ? 's' : ''}...`,
            duration: 2000
        });

        offlineQueueManager.resetAttempts();
        const result = await offlineQueueManager.processQueue();
        if (result && result.count > 0) {
            await this.syncOfflineQueue(result.queue);
        }
        
        this.render();
    }

    /**
     * Around the World - Handle Make
     */
    handleAroundTheWorldMake() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.aroundTheWorldState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            // Find next unchecked checkpoint
            const nextCheckpoint = currentPlayer.checkpoints.findIndex(c => !c);

            if (nextCheckpoint !== -1) {
                // Mark checkpoint as completed
                currentPlayer.checkpoints[nextCheckpoint] = true;
                currentPlayer.totalAttempts++;

                // Check if player completed all 8
                if (currentPlayer.checkpoints.every(c => c)) {
                    currentPlayer.isComplete = true;
                }
            }

            // Re-render without alert
            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleAroundTheWorldMake:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Around the World - Handle Miss
     */
    handleAroundTheWorldMiss() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.aroundTheWorldState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            // Reset all checkpoints to false
            currentPlayer.checkpoints = [false, false, false, false, false, false, false, false];
            currentPlayer.totalAttempts++;


            // Just re-render without alert
            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleAroundTheWorldMiss:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Around the World - Move to next player
     */
    handleAroundTheWorldNextPlayer() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.aroundTheWorldState;

            if (!gameState || !gameState.playerProgress) {
                console.error('❌ Invalid game state');
                this.isProcessingGameAction = false;
                return;
            }

            const totalPlayers = gameState.playerProgress.length;
            const currentIdx = gameState.currentPlayerIdx;


            // Simple increment with wrap-around
            gameState.currentPlayerIdx = (currentIdx + 1) % totalPlayers;


            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleAroundTheWorldNextPlayer:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Around the World - Reset game
     */
    async handleAroundTheWorldReset() {
        if (await this.confirmAction('Reset the game? All progress will be lost.', { title: 'Reset game', confirmText: 'Reset' })) {
            this.state.aroundTheWorldState = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Around the World - Submit results
     */
    async handleAroundTheWorldSubmit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            const gameState = this.state.aroundTheWorldState;
            const gameId = 'around_the_world';
            const game = PUTTING_GAMES.find(g => g.id === gameId);
            const currentUserId = userManager.getCurrentUser()?.id;

            const now = new Date();
            const date = getLocalDateString(now);
            const time = now.toTimeString().slice(0, 5);

            // Find the winner (first to complete)
            const winner = gameState.playerProgress.find(p => p.isComplete);

            if (!winner) {
                this.showCustomAlert('No winner yet! Complete the game first.', 'error');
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

            // Save completion for each player
            for (const player of gameState.playerProgress) {
                // Calculate points for this player
                // Around the World is a time-based game
                const scoreData = {
                    score: player.totalAttempts,
                    timeInMinutes: player.totalAttempts / 2, // Rough time estimate
                    targetTime: 15,
                    playerCount: gameState.playerProgress.length,
                    won: player.isComplete
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'time' } },
                    scoreData
                );

                // Fetch weather data for this player
                const weatherData = await fetchWeatherForPlayer(player.playerId, weatherService);

                const gameCompletion = {
                    userId: player.playerId,
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'time',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: player.isComplete ? 1 : 0, // 1 for winner, 0 for others
                    points: points, // Add calculated points!
                    playerCount: gameState.playerProgress.length,
                    weather: weatherData, // Add weather data
                    metadata: {
                        totalAttempts: player.totalAttempts,
                        checkpointsCompleted: player.checkpoints.filter(c => c).length,
                        isWinner: player.isComplete
                    }
                };

                console.log(`💰 Around the World points for ${player.playerName}:`, {
                    attempts: player.totalAttempts,
                    isWinner: player.isComplete,
                    points: points,
                    playerCount: gameState.playerProgress.length
                });

                // If logging for self, save directly; otherwise save as pending (if friends)
                if (player.playerId === currentUserId) {
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);
                    
                    // Update challenges
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.score || 0,
                        attempts: gameCompletion.score || 0
                    }, 'game');
                } else {
                    // Check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `${gameId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                        // Save to YOUR account (for your records, excluded from stats)
                        const yourRecord = {
                            id: completionId,
                            userId: currentUserId,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            ...gameCompletion,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser().displayName,
                            excludeFromStats: true
                        };

                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);

                        // Try to save to THEIR account as pending
                        try {
                            const theirGame = {
                                id: completionId,
                                userId: player.playerId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser().displayName,
                                pending: true,
                                excludeFromStats: true
                            };

                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirGame);
                        } catch (error) {
                            console.error(`❌ Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            // Reload user to get updated points
            await userManager.reloadCurrentUser();

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.aroundTheWorldState = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins Around the World!`, 'success');

        } catch (error) {
            console.error('Error submitting Around the World:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * HORSE GAME HANDLERS
     */

    /**
     * Horse - Handle Made It (no letter)
     */
    handleHorseMade() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            // Just re-render - no letter added
            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleHorseMade:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Horse - Handle Missed (add letter)
     */
    handleHorseMissed() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.horseState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            // Find next empty letter slot
            const nextLetterIdx = currentPlayer.letters.findIndex(l => !l);

            if (nextLetterIdx !== -1) {
                // Add the letter
                currentPlayer.letters[nextLetterIdx] = true;

                // Check if player spelled HORSE (all 5 letters)
                if (currentPlayer.letters.every(l => l)) {
                    currentPlayer.isOut = true;
                }
            }


            // Re-render
            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleHorseMissed:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Horse - Move to next player
     */
    handleHorseNextPlayer() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.horseState;

            if (!gameState || !gameState.playerProgress) {
                console.error('❌ Invalid game state');
                this.isProcessingGameAction = false;
                return;
            }

            const totalPlayers = gameState.playerProgress.length;
            let attempts = 0;

            // Find next player who isn't out
            do {
                gameState.currentPlayerIdx = (gameState.currentPlayerIdx + 1) % totalPlayers;
                attempts++;
            } while (gameState.playerProgress[gameState.currentPlayerIdx].isOut && attempts < totalPlayers);


            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleHorseNextPlayer:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Horse - Reset game
     */
    async handleHorseReset() {
        if (await this.confirmAction('Reset the game? All progress will be lost.', { title: 'Reset game', confirmText: 'Reset' })) {
            this.state.horseState = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Horse - Submit results
     */
    async handleHorseSubmit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            const gameState = this.state.horseState;
            const gameId = 'horse';
            const game = PUTTING_GAMES.find(g => g.id === gameId);

            const now = new Date();
            const date = getLocalDateString(now);
            const time = now.toTimeString().slice(0, 5);

            // Find the winner (player who isn't out)
            const winner = gameState.playerProgress.find(p => !p.isOut);

            if (!winner) {
                this.showCustomAlert('No winner yet! Complete the game first.', 'error');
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

            // Save completion for each player
            const currentUserId = userManager.getCurrentUser()?.id;

            for (const player of gameState.playerProgress) {
                // Calculate points - HORSE is elimination type
                const won = !player.isOut && gameState.playerProgress.filter(p => !p.isOut).length === 1;
                const scoreData = {
                    won: won,
                    playerCount: gameState.playerProgress.length
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'elimination' } },
                    scoreData
                );

                // Fetch weather data for this player
                const weatherData = await fetchWeatherForPlayer(player.playerId, weatherService);

                const gameData = {
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'elimination',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: player.isOut ? 0 : 1,
                    points: points,
                    playerCount: gameState.playerProgress.length,
                    weather: weatherData,
                    metadata: {
                        lettersCollected: player.letters.filter(l => l).length,
                        isWinner: won
                    }
                };


                // If logging for self, save directly; otherwise save as pending (if friends)
                if (player.playerId === currentUserId) {
                    // Save to own account
                    const gameCompletionId = await storageManager.addGameScore({
                        userId: player.playerId,
                        ...gameData
                    });
                    
                    // Update challenges
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameData.date,
                        points: gameData.points,
                        makes: gameData.score || 0,
                        attempts: gameData.score || 0
                    }, 'game');
                } else {
                    // Check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `${gameId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                        // Save to YOUR account (for your records, excluded from stats)
                        const yourRecord = {
                            id: completionId,
                            userId: currentUserId,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            ...gameData,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser().displayName,
                            excludeFromStats: true
                        };

                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);

                        // Try to save to THEIR account as pending
                        try {
                            const theirGame = {
                                id: completionId,
                                userId: player.playerId,
                                ...gameData,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser().displayName,
                                pending: true,
                                excludeFromStats: true
                            };

                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirGame);
                        } catch (error) {
                            console.error(`❌ Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            // Reload user to get updated points
            await userManager.reloadCurrentUser();

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.horseState = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins HORSE!`, 'success');

        } catch (error) {
            console.error('Error submitting Horse:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * LADDER CHALLENGE HANDLERS
     */

    /**
     * Ladder - Handle score (0-3)
     */
    handleLadderScore(score) {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.ladderState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
            const distances = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

            // Record the score
            currentPlayer.scores[currentPlayer.currentLevel] = score;

            if (score === 0) {
                // Game over for this player
                currentPlayer.isComplete = true;
                currentPlayer.maxDistance = distances[currentPlayer.currentLevel];
            } else {
                // Advance to next level
                currentPlayer.maxDistance = distances[currentPlayer.currentLevel];
                currentPlayer.currentLevel++;

                // Check if completed all 10 levels
                if (currentPlayer.currentLevel >= 10) {
                    currentPlayer.isComplete = true;
                    currentPlayer.maxDistance = 55;
                }
            }

            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleLadderScore:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Ladder - Move to next player
     */
    handleLadderNextPlayer() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.ladderState;

            if (!gameState || !gameState.playerProgress) {
                console.error('❌ Invalid game state');
                this.isProcessingGameAction = false;
                return;
            }

            const totalPlayers = gameState.playerProgress.length;
            let attempts = 0;

            // Find next player who isn't complete
            do {
                gameState.currentPlayerIdx = (gameState.currentPlayerIdx + 1) % totalPlayers;
                attempts++;
            } while (gameState.playerProgress[gameState.currentPlayerIdx].isComplete && attempts < totalPlayers);


            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleLadderNextPlayer:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Ladder - Reset game
     */
    async handleLadderReset() {
        if (await this.confirmAction('Reset the game? All progress will be lost.', { title: 'Reset game', confirmText: 'Reset' })) {
            this.state.ladderState = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Ladder - Submit results
     */
    async handleLadderSubmit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            const gameState = this.state.ladderState;
            const gameId = 'ladder_challenge';
            const game = PUTTING_GAMES.find(g => g.id === gameId);

            const now = new Date();
            const date = getLocalDateString(now);
            const time = now.toTimeString().slice(0, 5);

            // Find the winner (highest distance)
            const maxDistance = Math.max(...gameState.playerProgress.map(p => p.maxDistance));
            const winner = gameState.playerProgress.find(p => p.maxDistance === maxDistance);

            // Save completion for each player
            const currentUserId = userManager.getCurrentUser()?.id;

            for (const player of gameState.playerProgress) {
                // Calculate points - Ladder is distance type
                const scoreData = {
                    maxDistance: player.maxDistance,
                    targetDistance: 40,
                    playerCount: gameState.playerProgress.length
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'distance' } },
                    scoreData
                );

                const gameCompletion = {
                    userId: player.playerId,
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'distance',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: player.maxDistance,
                    points: points,
                    playerCount: gameState.playerProgress.length,
                    maxDistance: player.maxDistance,
                    metadata: {
                        maxDistance: player.maxDistance,
                        levelsCompleted: player.currentLevel,
                        scores: player.scores.filter(s => s !== null),
                        isWinner: player.playerId === winner.playerId
                    }
                };


                // If logging for self, save directly; otherwise save as pending (if friends)
                if (player.playerId === currentUserId) {
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);
                    
                    // Update challenges
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.score || 0,
                        attempts: gameCompletion.score || 0
                    }, 'game');
                } else {
                    // Check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `${gameId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                        // Save to YOUR account
                        const yourRecord = {
                            id: completionId,
                            userId: currentUserId,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            ...gameCompletion,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser().displayName,
                            excludeFromStats: true
                        };

                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);

                        // Try to save to THEIR account as pending
                        try {
                            const theirGame = {
                                id: completionId,
                                userId: player.playerId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser().displayName,
                                pending: true,
                                excludeFromStats: true
                            };

                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirGame);
                        } catch (error) {
                            console.error(`❌ Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            // Reload user to get updated points
            await userManager.reloadCurrentUser();

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.ladderState = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins with ${maxDistance}ft!`, 'success');

        } catch (error) {
            console.error('Error submitting Ladder:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * PAR GAME HANDLERS
     */

    /**
     * Par Game - Handle score (1-15)
     */
    handleParScore(score) {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.parGameState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            // Record the score for current hole
            currentPlayer.scores[gameState.currentHole] = score;

            // Update total score
            currentPlayer.totalScore = currentPlayer.scores.reduce((sum, s) => sum + (s || 0), 0);


            // Move to next player
            let nextPlayerIdx = (gameState.currentPlayerIdx + 1) % gameState.playerProgress.length;

            // Skip players who already completed this hole
            let attempts = 0;
            while (gameState.playerProgress[nextPlayerIdx].scores[gameState.currentHole] !== null && attempts < gameState.playerProgress.length) {
                nextPlayerIdx = (nextPlayerIdx + 1) % gameState.playerProgress.length;
                attempts++;
            }

            gameState.currentPlayerIdx = nextPlayerIdx;

            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleParScore:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Par Game - Move to next hole
     */
    handleParNextHole() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.parGameState;

            // Move to next hole
            gameState.currentHole++;

            // Reset to first player
            gameState.currentPlayerIdx = 0;

            // Check if game is complete (all 9 holes done)
            if (gameState.currentHole >= 9) {
                gameState.playerProgress.forEach(p => p.isComplete = true);
            }

            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleParNextHole:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Par Game - Reset game
     */
    async handleParReset() {
        if (await this.confirmAction('Reset the game? All progress will be lost.', { title: 'Reset game', confirmText: 'Reset' })) {
            this.state.parGameState = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Par Game - Submit results
     */
    async handleParSubmit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            const gameState = this.state.parGameState;
            const gameId = 'par_game';
            const game = PUTTING_GAMES.find(g => g.id === gameId);

            const now = new Date();
            const date = getLocalDateString(now);

            // Find the winner (lowest score)
            const minScore = Math.min(...gameState.playerProgress.map(p => p.totalScore));
            const winner = gameState.playerProgress.find(p => p.totalScore === minScore);

            // Save completion for each player
            const currentUserId = userManager.getCurrentUser()?.id;

            for (const player of gameState.playerProgress) {
                // Calculate points - Par is strokes type
                const scoreData = {
                    score: player.totalScore,
                    par: 18, // 9 holes x 2 par
                    playerCount: gameState.playerProgress.length
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'strokes' } },
                    scoreData
                );

                const gameCompletion = {
                    userId: player.playerId,
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'strokes',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: player.totalScore,
                    points: points,
                    playerCount: gameState.playerProgress.length,
                    metadata: {
                        totalScore: player.totalScore,
                        scores: player.scores,
                        birdies: player.scores.filter(s => s === 1).length,
                        pars: player.scores.filter(s => s === 2).length,
                        bogeys: player.scores.filter(s => s === 3).length,
                        isWinner: player.playerId === winner.playerId
                    }
                };


                // If logging for self, save directly; otherwise save as pending (if friends)
                if (player.playerId === currentUserId) {
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);
                    
                    // Update challenges
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.score || 0,
                        attempts: gameCompletion.score || 0
                    }, 'game');
                } else {
                    // Check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `${gameId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                        // Save to YOUR account
                        const yourRecord = {
                            id: completionId,
                            userId: currentUserId,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            ...gameCompletion,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser().displayName,
                            excludeFromStats: true
                        };

                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);

                        // Try to save to THEIR account as pending
                        try {
                            const theirGame = {
                                id: completionId,
                                userId: player.playerId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser().displayName,
                                pending: true,
                                excludeFromStats: true
                            };

                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirGame);
                        } catch (error) {
                            console.error(`❌ Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            // Reload user to get updated points
            await userManager.reloadCurrentUser();

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.parGameState = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins with ${minScore} strokes!`, 'success');

        } catch (error) {
            console.error('Error submitting Par Game:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * PERFECT 10 HANDLERS
     */

    /**
     * Perfect 10 - Select Distance
     */
    handlePerfect10SelectDistance(distance) {
        this.state.perfect10State.selectedDistance = distance;
        this.updateBulkLogWizardUI();
    }

    /**
     * Perfect 10 - Handle score (0-10)
     */
    handlePerfect10Score(score) {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.perfect10State;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            // Find next empty attempt slot
            const nextAttemptIdx = currentPlayer.attempts.findIndex(a => a === null);

            if (nextAttemptIdx !== -1) {
                // Record the score
                currentPlayer.attempts[nextAttemptIdx] = score;
                currentPlayer.totalAttempts++;

                // If it's a perfect 10, increment counter and move distance back
                if (score === 10) {
                    currentPlayer.tens++;

                    // Move back 5 feet (increase difficulty)
                    gameState.selectedDistance += 5;

                    // Check if player got all 10
                    if (currentPlayer.tens >= 10) {
                        currentPlayer.isComplete = true;
                    }
                }
            }

            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handlePerfect10Score:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Perfect 10 - Move to next player
     */
    handlePerfect10NextPlayer() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.perfect10State;

            if (!gameState || !gameState.playerProgress) {
                console.error('❌ Invalid game state');
                this.isProcessingGameAction = false;
                return;
            }

            const totalPlayers = gameState.playerProgress.length;
            let attempts = 0;

            // Find next player who isn't complete
            do {
                gameState.currentPlayerIdx = (gameState.currentPlayerIdx + 1) % totalPlayers;
                attempts++;
            } while (gameState.playerProgress[gameState.currentPlayerIdx].isComplete && attempts < totalPlayers);


            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handlePerfect10NextPlayer:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Perfect 10 - Reset game
     */
    async handlePerfect10Reset() {
        const confirmed = await showConfirmModal({
            title: 'Reset Game',
            message: 'Reset the game? All progress will be lost.',
            type: 'warning',
            confirmText: 'Reset',
            cancelText: 'Cancel'
        });

        if (confirmed) {
            this.state.perfect10State = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Perfect 10 - Submit results
     */
    async handlePerfect10Submit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            const gameState = this.state.perfect10State;
            const gameId = 'perfect_10';
            const game = PUTTING_GAMES.find(g => g.id === gameId);
            const currentUserId = userManager.getCurrentUser()?.id;

            const now = new Date();
            const date = getLocalDateString(now);

            // Find winner (most tens, or fewest attempts if tied)
            const sorted = [...gameState.playerProgress].sort((a, b) => {
                if (b.tens !== a.tens) return b.tens - a.tens;
                return a.totalAttempts - b.totalAttempts;
            });
            const winner = sorted[0];

            // Save completion for each player
            for (const player of gameState.playerProgress) {
                // Calculate points - Perfect 10 is streak type
                const scoreData = {
                    streak: player.tens * 10, // Each "ten" is a streak of 10
                    targetStreak: 10,
                    playerCount: gameState.playerProgress.length
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'streak' } },
                    scoreData
                );

                const gameCompletion = {
                    userId: player.playerId,
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'streak',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: player.tens,
                    points: points,
                    playerCount: gameState.playerProgress.length,
                    streak: player.tens * 10,
                    metadata: {
                        tens: player.tens,
                        totalAttempts: player.totalAttempts,
                        attempts: player.attempts.filter(a => a !== null),
                        isWinner: player.playerId === winner.playerId
                    }
                };

                // If logging for self, save directly; otherwise save as pending
                if (player.playerId === currentUserId) {
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);
                    
                    // Update challenges for current user
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.score || 0,
                        attempts: gameCompletion.score || 0
                    }, 'game');
                } else {
                    // Saving for another player - check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `perfect10_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        
                        // Save to YOUR account (for your records)
                        const yourRecord = {
                            id: completionId,
                            ...gameCompletion,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser()?.displayName,
                            excludeFromStats: true
                        };
                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);
                        
                        // Save to THEIR account as pending
                        try {
                            const theirRecord = {
                                id: completionId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser()?.displayName,
                                pending: true,
                                excludeFromStats: true
                            };
                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirRecord);
                        } catch (error) {
                            console.error(`Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.perfect10State = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins with ${winner.tens} perfect 10s!`, 'success');

        } catch (error) {
            console.error('Error submitting Perfect 10:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * POINTS POKER HANDLERS
     */

    /**
     * Points Poker - Start Timer
     */
    handlePokerStartTimer() {
        this.state.pointsPokerState.timerStarted = true;
        this.state.pointsPokerState.startTime = Date.now();

        // Set up timer to update display every second
        this.pokerTimerInterval = setInterval(() => {
            if (!this.state.pointsPokerState || !this.state.pointsPokerState.timerStarted) {
                clearInterval(this.pokerTimerInterval);
                this.pokerTimerInterval = null;
                return;
            }

            // Calculate time remaining
            const elapsed = Math.floor((Date.now() - this.state.pointsPokerState.startTime) / 1000);
            const totalSeconds = this.state.pointsPokerState.timeLimit * 60;
            const timeRemaining = Math.max(0, totalSeconds - elapsed);

            // Update timer display directly in DOM
            const timerElement = document.querySelector('.poker-timer h3');
            if (timerElement) {
                const mins = Math.floor(timeRemaining / 60);
                const secs = timeRemaining % 60;
                timerElement.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;

                // Update warning class
                const timerContainer = document.querySelector('.poker-timer');
                if (timerContainer) {
                    if (timeRemaining <= 60) {
                        timerContainer.classList.add('timer-warning');
                    } else {
                        timerContainer.classList.remove('timer-warning');
                    }
                }
            }

            // If time runs out, complete current player and re-render
            if (timeRemaining === 0) {
                const currentPlayer = this.state.pointsPokerState.playerProgress[this.state.pointsPokerState.currentPlayerIdx];
                if (!currentPlayer.isComplete) {
                    currentPlayer.isComplete = true;
                    clearInterval(this.pokerTimerInterval);
                    this.pokerTimerInterval = null;
                    this.updateBulkLogWizardUI();
                }
            }
        }, 1000);

        this.updateBulkLogWizardUI();
    }

    /**
     * Points Poker - Handle Shot
     */
    handlePokerShot(distance) {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.pointsPokerState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            // Calculate base points
            const pointsMap = {
                'inside': 1,
                '20': 2,
                '30': 3,
                '40': 5
            };

            let basePoints = pointsMap[distance];
            let actualPoints = basePoints;
            let isStreak = false;

            // Check for streak bonus (3 in a row from same distance)
            if (currentPlayer.lastThree.length === 3 &&
                currentPlayer.lastThree[0].distance === distance &&
                currentPlayer.lastThree[1].distance === distance &&
                currentPlayer.lastThree[2].distance === distance) {
                // 2x multiplier for streak!
                actualPoints = basePoints * 2;
                isStreak = true;
                currentPlayer.streaks++;
            }

            // Add shot to history
            const shot = {
                distance: distance,
                basePoints: basePoints,
                actualPoints: actualPoints,
                bonus: isStreak
            };

            currentPlayer.shots.push(shot);
            currentPlayer.score += actualPoints;

            // Update last three
            currentPlayer.lastThree.push(shot);
            if (currentPlayer.lastThree.length > 3) {
                currentPlayer.lastThree.shift();
            }


            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handlePokerShot:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Points Poker - Finish
     */
    handlePokerFinish() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.pointsPokerState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            currentPlayer.isComplete = true;

            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handlePokerFinish:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Points Poker - Next Player
     */
    handlePokerNextPlayer() {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.pointsPokerState;

            const totalPlayers = gameState.playerProgress.length;
            let attempts = 0;

            // Find next player who isn't complete
            do {
                gameState.currentPlayerIdx = (gameState.currentPlayerIdx + 1) % totalPlayers;
                attempts++;
            } while (gameState.playerProgress[gameState.currentPlayerIdx].isComplete && attempts < totalPlayers);


            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handlePokerNextPlayer:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Points Poker - Reset
     */
    async handlePokerReset() {
        const confirmed = await showConfirmModal({
            title: 'Reset Game',
            message: 'Reset the game? All progress will be lost.',
            type: 'warning',
            confirmText: 'Reset',
            cancelText: 'Cancel'
        });

        if (confirmed) {
            // Clear timer if running
            if (this.pokerTimerInterval) {
                clearInterval(this.pokerTimerInterval);
                this.pokerTimerInterval = null;
            }

            this.state.pointsPokerState = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Points Poker - Submit
     */
    async handlePokerSubmit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            // Clear timer if running
            if (this.pokerTimerInterval) {
                clearInterval(this.pokerTimerInterval);
                this.pokerTimerInterval = null;
            }

            const gameState = this.state.pointsPokerState;
            const gameId = 'points_poker';
            const game = PUTTING_GAMES.find(g => g.id === gameId);
            const currentUserId = userManager.getCurrentUser()?.id;

            const now = new Date();
            const date = getLocalDateString(now);

            // Find winner (highest score)
            const maxScore = Math.max(...gameState.playerProgress.map(p => p.score));
            const winner = gameState.playerProgress.find(p => p.score === maxScore);

            // Save completion for each player
            for (const player of gameState.playerProgress) {
                // Calculate points - Points Poker is points type
                const scoreData = {
                    score: player.score,
                    targetScore: 100,
                    playerCount: gameState.playerProgress.length
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'points' } },
                    scoreData
                );

                const gameCompletion = {
                    userId: player.playerId,
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'points',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: player.score,
                    points: points,
                    playerCount: gameState.playerProgress.length,
                    metadata: {
                        finalScore: player.score,
                        totalShots: player.shots.length,
                        streaks: player.streaks,
                        shotBreakdown: {
                            inside: player.shots.filter(s => s.distance === 'inside').length,
                            twenty: player.shots.filter(s => s.distance === '20').length,
                            thirty: player.shots.filter(s => s.distance === '30').length,
                            forty: player.shots.filter(s => s.distance === '40').length
                        },
                        achieved100Plus: player.score >= 100,
                        isWinner: player.playerId === winner.playerId
                    }
                };

                // If logging for self, save directly; otherwise save as pending
                if (player.playerId === currentUserId) {
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);
                    
                    // Update challenges for current user
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.score || 0,
                        attempts: gameCompletion.score || 0
                    }, 'game');
                } else {
                    // Saving for another player - check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `poker_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        
                        // Save to YOUR account (for your records)
                        const yourRecord = {
                            id: completionId,
                            ...gameCompletion,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser()?.displayName,
                            excludeFromStats: true
                        };
                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);
                        
                        // Save to THEIR account as pending
                        try {
                            const theirRecord = {
                                id: completionId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser()?.displayName,
                                pending: true,
                                excludeFromStats: true
                            };
                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirRecord);
                        } catch (error) {
                            console.error(`Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.pointsPokerState = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins with ${maxScore} points!`, 'success');

        } catch (error) {
            console.error('Error submitting Points Poker:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * PUTT 100 HANDLERS
     */

    /**
     * Putt 100 - Handle score
     */
    /**
     * Recompute a Putt 100 player's totals from their scores array.
     * Totals were previously accumulated incrementally (totalMade += score), which
     * is fine for append-only play but silently corrupts if a round is edited.
     * Deriving from the array makes totals correct no matter how scores change.
     */
    recomputePutt100Player(player, config) {
        const logged = player.scores.filter(s => s !== null);
        player.totalMade = logged.reduce((sum, s) => sum + s, 0);
        player.totalAttempts = logged.length * config.maxScore;
        player.percentage = player.totalAttempts > 0
            ? (player.totalMade / player.totalAttempts) * 100
            : 0;
        return player;
    }

    /**
     * Begin editing a single already-logged round.
     */
    handlePutt100EditRound(playerIdx, attemptIdx) {
        const gameState = this.state.putt100State;
        if (!gameState) return;
        const player = gameState.playerProgress[playerIdx];
        if (!player || player.scores[attemptIdx] === null) return; // nothing logged yet
        gameState.editing = { playerIdx, attemptIdx };
        this.updateBulkLogWizardUI();
    }

    /**
     * Cancel an in-progress round edit.
     */
    handlePutt100CancelEdit() {
        const gameState = this.state.putt100State;
        if (!gameState) return;
        gameState.editing = null;
        this.updateBulkLogWizardUI();
    }

    /**
     * Apply a new score to the round currently being edited.
     */
    handlePutt100ApplyEdit(score) {
        const gameState = this.state.putt100State;
        if (!gameState?.editing) return;

        const gameConfigs = {
            'putt_100_by_10': { attempts: 10, maxScore: 10 },
            'putt_100_by_5': { attempts: 20, maxScore: 5 },
            'putt_100_by_2': { attempts: 50, maxScore: 2 }
        };
        const config = gameConfigs[gameState.gameId];
        if (!config) return;

        const { playerIdx, attemptIdx } = gameState.editing;
        const player = gameState.playerProgress[playerIdx];
        if (!player) return;

        player.scores[attemptIdx] = score;
        this.recomputePutt100Player(player, config);

        gameState.editing = null;
        this.updateBulkLogWizardUI();
        this.showToast({
            type: 'success',
            title: 'Round Updated',
            message: `${player.playerName} — round ${attemptIdx + 1} set to ${score}/${config.maxScore}`,
            duration: 2500
        });
    }

    handlePutt100Score(score) {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.putt100State;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];

            const gameConfigs = {
                'putt_100_by_10': { attempts: 10, maxScore: 10 },
                'putt_100_by_5': { attempts: 20, maxScore: 5 },
                'putt_100_by_2': { attempts: 50, maxScore: 2 }
            };
            const config = gameConfigs[gameState.gameId];

            // Record the score, then derive totals from the scores array so that a
            // later edit of any round stays consistent.
            currentPlayer.scores[gameState.currentAttempt] = score;
            this.recomputePutt100Player(currentPlayer, config);

            // Move to next player for this same attempt
            let nextPlayerIdx = (gameState.currentPlayerIdx + 1) % gameState.playerProgress.length;

            // If we've cycled back to first player, move to next attempt
            if (nextPlayerIdx === 0) {
                gameState.currentAttempt++;

                // Check if game is complete
                if (gameState.currentAttempt >= config.attempts) {
                    gameState.playerProgress.forEach(p => p.isComplete = true);
                }
            }

            gameState.currentPlayerIdx = nextPlayerIdx;

            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handlePutt100Score:', error);
            this.isProcessingGameAction = false;
        }
    }

    async handlePutt100Reset() {
        const confirmed = await showConfirmModal({
            title: 'Reset Game',
            message: 'Reset the game? All progress will be lost.',
            type: 'warning',
            confirmText: 'Reset',
            cancelText: 'Cancel'
        });

        if (confirmed) {
            this.state.putt100State = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Putt 100 - Submit
     */
    async handlePutt100Submit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            const gameState = this.state.putt100State;
            const gameId = gameState.gameId;
            const game = PUTTING_GAMES.find(g => g.id === gameId) || { name: gameId };
            const currentUserId = userManager.getCurrentUser()?.id;

            const now = new Date();
            const date = getLocalDateString(now);

            // Find winner (highest percentage)
            const maxPercentage = Math.max(...gameState.playerProgress.map(p => p.percentage));
            const winner = gameState.playerProgress.find(p => p.percentage === maxPercentage);

            // Get the distance from game state
            const distance = gameState.distance || 20;

            // Save completion for each player
            for (const player of gameState.playerProgress) {
                // Calculate points for this player
                const scoreData = {
                    totalMakes: player.totalMade,
                    totalAttempts: player.totalAttempts,
                    percentage: player.percentage,
                    distance: distance, // Use actual distance from game state
                    playerCount: gameState.playerProgress.length
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'percentage' } },
                    scoreData
                );

                const gameCompletion = {
                    userId: player.playerId,
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'percentage',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: Math.round(player.percentage), // Percentage as score
                    points: points, // Add calculated points!
                    totalMakes: player.totalMade,
                    totalAttempts: player.totalAttempts,
                    percentage: player.percentage,
                    distance: distance, // Store distance in game completion
                    playerCount: gameState.playerProgress.length,
                    metadata: {
                        totalMade: player.totalMade,
                        totalAttempts: player.totalAttempts,
                        percentage: player.percentage,
                        distance: distance, // Include distance in metadata
                        scores: player.scores,
                        isWinner: player.playerId === winner.playerId
                    }
                };

                console.log(`💰 Putt 100 points for ${player.playerName}:`, {
                    percentage: player.percentage,
                    distance: distance,
                    points: points,
                    playerCount: gameState.playerProgress.length
                });

                // If logging for self, save directly; otherwise save as pending
                if (player.playerId === currentUserId) {
                    // Save to own account - you get points!
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);

                    // Update challenges for current user
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.totalMakes || 0,
                        attempts: gameCompletion.totalAttempts || 0
                    }, 'game');
                } else {
                    // Saving for another player - check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `putt100_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        
                        // Save to YOUR account (for your records, excluded from your stats)
                        const yourRecord = {
                            id: completionId,
                            ...gameCompletion,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser()?.displayName,
                            excludeFromStats: true
                        };
                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);
                        
                        // Save to THEIR account as pending
                        try {
                            const theirRecord = {
                                id: completionId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser()?.displayName,
                                pending: true,
                                excludeFromStats: true // Don't count until accepted
                            };
                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirRecord);
                        } catch (error) {
                            console.error(`Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.putt100State = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins with ${winner.percentage?.toFixed(1) || '0.0'}% @ ${distance}ft!`, 'success');

        } catch (error) {
            console.error('Error submitting Putt 100:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * JOE'S MONDAY NIGHT HANDLERS
     */

    /**
     * Joe's Monday Night - Handle result (made/missed)
     */
    handleJoesResult(made) {
        if (this.isProcessingGameAction) {
            console.warn('⚠️ Already processing an action, please wait...');
            return;
        }

        this.isProcessingGameAction = true;

        try {
            const gameState = this.state.joesMondayState;
            const currentPlayer = gameState.playerProgress[gameState.currentPlayerIdx];
            const stationPoints = [1, 2, 3, 4, 5, 6];

            // Record the result
            currentPlayer.stations[gameState.currentStation][gameState.currentPutt] = made;

            // Add points if made
            if (made) {
                const points = stationPoints[gameState.currentStation];
                currentPlayer.totalScore += points;
            }

            // Move to next putt
            gameState.currentPutt++;

            // If finished 2 putts, move to next player
            if (gameState.currentPutt >= 2) {
                gameState.currentPutt = 0;
                gameState.currentPlayerIdx++;

                // If all players finished this station, move to next station
                if (gameState.currentPlayerIdx >= gameState.playerProgress.length) {
                    gameState.currentPlayerIdx = 0;
                    gameState.currentStation++;

                    // If finished all 6 stations, game complete
                    if (gameState.currentStation >= 6) {
                        gameState.playerProgress.forEach(p => p.isComplete = true);
                    }
                }
            }

            this.updateBulkLogWizardUI();
            this.isProcessingGameAction = false;
        } catch (error) {
            console.error('Error in handleJoesResult:', error);
            this.isProcessingGameAction = false;
        }
    }

    /**
     * Joe's Monday Night - Reset
     */
    async handleJoesReset() {
        const confirmed = await showConfirmModal({
            title: 'Reset Game',
            message: 'Reset the game? All progress will be lost.',
            type: 'warning',
            confirmText: 'Reset',
            cancelText: 'Cancel'
        });

        if (confirmed) {
            this.state.joesMondayState = null;
            this.updateBulkLogWizardUI();
        }
    }

    /**
     * Joe's Monday Night - Submit
     */
    async handleJoesSubmit() {
        // Prevent double-submission
        if (this.state.isSavingGame) {
            return;
        }

        try {
            this.state.isSavingGame = true;
            showSpinner('Saving game results...');

            const gameState = this.state.joesMondayState;
            const gameId = 'joes_monday_night';
            const game = PUTTING_GAMES.find(g => g.id === gameId);
            const currentUserId = userManager.getCurrentUser()?.id;

            const now = new Date();
            const date = getLocalDateString(now);

            // Find winner (highest score)
            const maxScore = Math.max(...gameState.playerProgress.map(p => p.totalScore));
            const winner = gameState.playerProgress.find(p => p.totalScore === maxScore);

            // Save completion for each player
            for (const player of gameState.playerProgress) {
                // Calculate points - Joe's Monday Night is points type
                const scoreData = {
                    score: player.totalScore,
                    targetScore: 30,
                    playerCount: gameState.playerProgress.length
                };

                const points = calculateGamePoints(
                    { scoring: { type: 'points' } },
                    scoreData
                );

                const gameCompletion = {
                    userId: player.playerId,
                    gameId: gameId,
                    gameName: game.name,
                    scoringType: 'points',
                    date: date,
                    timestamp: now.toISOString(),
                    endTime: now.toISOString(),
                    timeInMinutes: this._bulkScoringStartTime ? Math.max(1, Math.ceil((Date.now() - this._bulkScoringStartTime) / 60000)) : null,
                    score: player.totalScore,
                    points: points,
                    playerCount: gameState.playerProgress.length,
                    metadata: {
                        totalScore: player.totalScore,
                        stationScores: player.stations.map((putts, idx) => ({
                            station: idx + 1,
                            made: putts.filter(p => p === true).length,
                            points: putts.filter(p => p === true).length * (idx + 1)
                        })),
                        isWinner: player.playerId === winner.playerId
                    }
                };

                // If logging for self, save directly; otherwise save as pending
                if (player.playerId === currentUserId) {
                    const gameCompletionId = await storageManager.addGameScore(gameCompletion);
                    
                    // Update challenges for current user
                    await userManager.reloadCurrentUser();
                    await this.updateChallengesAfterActivity({
                        id: gameCompletionId, // Use actual game completion ID
                        date: gameCompletion.date,
                        points: gameCompletion.points,
                        makes: gameCompletion.score || 0,
                        attempts: gameCompletion.score || 0
                    }, 'game');
                } else {
                    // Saving for another player - check if friends first
                    const isFriend = await storageManager.areFriends(currentUserId, player.playerId);
                    
                    if (isFriend) {
                        const completionId = `joes_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        
                        // Save to YOUR account (for your records)
                        const yourRecord = {
                            id: completionId,
                            ...gameCompletion,
                            forUserId: player.playerId,
                            forUserName: player.playerName,
                            loggedBy: currentUserId,
                            loggedByName: userManager.getCurrentUser()?.displayName,
                            excludeFromStats: true
                        };
                        await storageManager.set(`users/${currentUserId}/gameCompletions`, completionId, yourRecord);
                        
                        // Save to THEIR account as pending
                        try {
                            const theirRecord = {
                                id: completionId,
                                ...gameCompletion,
                                loggedBy: currentUserId,
                                loggedByName: userManager.getCurrentUser()?.displayName,
                                pending: true,
                                excludeFromStats: true
                            };
                            await storageManager.set(`users/${player.playerId}/gameCompletions`, completionId, theirRecord);
                        } catch (error) {
                            console.error(`Failed to save to ${player.playerName}'s account:`, error);
                        }
                    } else {
                        console.warn(`Skipping save for ${player.playerName} - not friends`);
                    }
                }
            }

            await this.loadRecentPractice();
            await this.loadLeaderboard();

            // Reset game state
            this.state.joesMondayState = null;
            this.state.isSavingGame = false;

            removeSpinner();
            this.closeBulkLogWizard();
            this.render();
            this.showCustomAlert(`🏆 ${winner.playerName} wins with ${maxScore} points!`, 'success');

        } catch (error) {
            console.error('Error submitting Joe\'s Monday Night:', error);
            removeSpinner();
            this.state.isSavingGame = false;
            this.render();
            this.showCustomAlert('Error saving game results. Please try again.', 'error');
        }
    }

    /**
     * Handle routine update
     */
    async handleRoutineUpdate(e) {
        e.preventDefault();

        try {
            const routine = this.state.recentRoutines.find(r => r.id === this.state.editingRoutine);
            if (!routine) return;

            // Get date and time
            const newDate = document.getElementById('editRoutineDate').value;
            const newTime = document.getElementById('editRoutineTime').value;
            const newDateTime = new Date(`${newDate}T${newTime}`);

            const newDuration = parseInt(document.getElementById('editRoutineDuration').value);
            const oldPoints = routine.points || 0;

            // Support both 'drills' (built-in routines) and 'drillScores' (custom routines)
            const originalDrills = routine.drills || routine.drillScores || [];
            const useDrillScores = !routine.drills && routine.drillScores; // Track which field to update

            // Update drill data if drills exist
            const updatedDrills = [];
            if (originalDrills.length > 0) {
                originalDrills.forEach((drill, idx) => {
                    const makesInput = document.getElementById(`editDrill${idx}Makes`);
                    const attemptsInput = document.getElementById(`editDrill${idx}Attempts`);
                    
                    const makes = makesInput ? parseInt(makesInput.value) : (drill.makes || 0);
                    const attempts = attemptsInput ? parseInt(attemptsInput.value) : (drill.attempts || 10);

                    updatedDrills.push({
                        ...drill,
                        makes: makes,
                        attempts: attempts
                    });
                });
            }

            // Recalculate points with new drill data
            const drillsToCalculate = updatedDrills.length > 0 ? updatedDrills : originalDrills;
            const newPoints = drillsToCalculate.length > 0 ? calculateRoutinePoints(drillsToCalculate) : oldPoints;

            // Calculate point difference
            const pointsDiff = newPoints - oldPoints;

            // Build update object - use correct field name based on original data
            const updateData = {
                duration: newDuration,
                points: newPoints,
                endTime: newDateTime.toISOString(),
                timestamp: newDateTime.toISOString()
            };

            // Update the correct drill field
            if (useDrillScores) {
                updateData.drillScores = drillsToCalculate;
                // Also update totalStats for custom routines
                const totalMakes = drillsToCalculate.reduce((sum, d) => sum + (d.makes || 0), 0);
                const totalAttempts = drillsToCalculate.reduce((sum, d) => sum + (d.attempts || 0), 0);
                updateData.totalStats = { totalMakes, totalAttempts };
            } else {
                updateData.drills = drillsToCalculate;
            }

            // Update routine in Firestore
            const user = userManager.getCurrentUser();
            await storageManager.updateRoutineCompletion(user.id, this.state.editingRoutine, updateData);

            // Update user's total points
            if (pointsDiff !== 0) {
                const userRef = await storageManager.get(`users/${user.id}`);
                if (userRef) {
                    await storageManager.set('users', user.id, {
                        ...userRef,
                        totalPoints: (userRef.totalPoints || 0) + pointsDiff
                    });
                }
            }

            // Update user's total makes/putts if drill scores changed
            if (updatedDrills.length > 0 && originalDrills.length > 0) {
                const oldMakes = originalDrills.reduce((sum, d) => sum + (d.makes || 0), 0);
                const oldAttempts = originalDrills.reduce((sum, d) => sum + (d.attempts || 0), 0);
                const newMakes = updatedDrills.reduce((sum, d) => sum + (d.makes || 0), 0);
                const newAttempts = updatedDrills.reduce((sum, d) => sum + (d.attempts || 0), 0);
                
                const makesDiff = newMakes - oldMakes;
                const attemptsDiff = newAttempts - oldAttempts;
                
                if (makesDiff !== 0 || attemptsDiff !== 0) {
                    const userRef = await storageManager.get(`users/${user.id}`);
                    if (userRef) {
                        await storageManager.set('users', user.id, {
                            ...userRef,
                            totalMakes: Math.max(0, (userRef.totalMakes || 0) + makesDiff),
                            totalPutts: Math.max(0, (userRef.totalPutts || 0) + attemptsDiff)
                        });
                    }
                }
            }

            // Reload current user to get updated totalPoints
            await userManager.reloadCurrentUser();

            // Reload data
            await this.loadRecentPractice();
            await this.loadLeaderboard();

            this.closeEditRoutineModal();
            this.showCustomAlert(`Routine updated! Points: ${oldPoints} → ${newPoints}`, 'success');

        } catch (error) {
            console.error('Error updating routine:', error);
            this.showCustomAlert('Failed to update routine: ' + error.message, 'error');
        }
    }

    /**
     * Handle game update
     */
    async handleGameUpdate(e) {
        e.preventDefault();

        try {
            const game = this.state.recentGames.find(g => g.id === this.state.editingGame);
            if (!game) return;

            // Get date and time
            const newDate = document.getElementById('editGameDate').value;
            const newTime = document.getElementById('editGameTime').value;
            const newDateTime = new Date(`${newDate}T${newTime}`);

            // Collect all edited values
            const newScore = parseInt(document.getElementById('editGameScore').value);
            const newPlayerCount = parseInt(document.getElementById('editGamePlayerCount').value);

            // Optional fields
            const newMakes = document.getElementById('editGameMakes') ?
                parseInt(document.getElementById('editGameMakes').value) : game.totalMakes;
            const newAttempts = document.getElementById('editGameAttempts') ?
                parseInt(document.getElementById('editGameAttempts').value) : game.totalAttempts;
            const newDistance = document.getElementById('editGameDistance') ?
                parseInt(document.getElementById('editGameDistance').value) : game.distance;
            const newDuration = document.getElementById('editGameDuration') ?
                parseFloat(document.getElementById('editGameDuration').value) : game.timeInMinutes;

            const oldPoints = game.points || 0;

            // Build updated game data
            const updatedGameData = {
                score: newScore,
                playerCount: newPlayerCount,
                endTime: newDateTime.toISOString(),
                timestamp: newDateTime.toISOString()
            };

            if (newMakes !== undefined) updatedGameData.totalMakes = newMakes;
            if (newAttempts !== undefined) updatedGameData.totalAttempts = newAttempts;
            if (newDistance !== undefined) updatedGameData.distance = newDistance;
            if (newDuration !== undefined) updatedGameData.timeInMinutes = newDuration;

            // Calculate percentage if we have makes/attempts
            if (newMakes !== undefined && newAttempts !== undefined && newAttempts > 0) {
                updatedGameData.percentage = (newMakes / newAttempts) * 100;
            }

            // Recalculate points with new data
            const gameDefinition = PUTTING_GAMES.find(g => g.name === game.gameName);
            const newPoints = calculateGamePoints(gameDefinition, {
                ...game,
                ...updatedGameData
            });

            updatedGameData.points = newPoints;
            const pointsDiff = newPoints - oldPoints;

            // Update game in Firestore
            const user = userManager.getCurrentUser();
            await storageManager.updateGameCompletion(user.id, this.state.editingGame, updatedGameData);

            // Update user's total points
            if (pointsDiff !== 0) {
                const userRef = await storageManager.get(`users/${user.id}`);
                if (userRef) {
                    await storageManager.set('users', user.id, {
                        ...userRef,
                        totalPoints: (userRef.totalPoints || 0) + pointsDiff
                    });
                }
            }

            // Update user's total makes/putts if game tracks them
            if (game.totalMakes !== undefined || game.totalAttempts !== undefined) {
                const oldMakes = game.totalMakes || 0;
                const oldAttempts = game.totalAttempts || 0;
                const newMakesVal = newMakes !== undefined ? newMakes : oldMakes;
                const newAttemptsVal = newAttempts !== undefined ? newAttempts : oldAttempts;
                
                const makesDiff = newMakesVal - oldMakes;
                const attemptsDiff = newAttemptsVal - oldAttempts;
                
                if (makesDiff !== 0 || attemptsDiff !== 0) {
                    const userRef = await storageManager.get(`users/${user.id}`);
                    if (userRef) {
                        await storageManager.set('users', user.id, {
                            ...userRef,
                            totalMakes: Math.max(0, (userRef.totalMakes || 0) + makesDiff),
                            totalPutts: Math.max(0, (userRef.totalPutts || 0) + attemptsDiff)
                        });
                    }
                }
            }

            // Reload current user to get updated totalPoints
            await userManager.reloadCurrentUser();

            // Reload data
            await this.loadRecentPractice();
            await this.loadLeaderboard();

            this.closeEditGameModal();
            this.showCustomAlert(`Game updated! Points: ${oldPoints} → ${newPoints}`, 'success');

        } catch (error) {
            console.error('Error updating game:', error);
            this.showCustomAlert('Failed to update game: ' + error.message, 'error');
        }
    }

    /**
     * Recalculate user stats from all activities (sessions, routines, games)
     * Fixes Total Makes and Accuracy that may be out of sync
     */
    async handleRecalculateStats() {
        const btn = document.getElementById('recalculateStatsBtn');
        if (!btn) return;

        try {
            // Update button state
            btn.disabled = true;
            btn.innerHTML = '⏳ Recalculating...';

            const user = userManager.getCurrentUser();
            if (!user) {
                throw new Error('No user logged in');
            }

            console.log('🔧 Starting stats recalculation for:', user.displayName);

            let totalMakes = 0;
            let totalPutts = 0;

            const db = firebase.firestore();

            // 1. Fetch ALL SESSIONS from Firebase (not just loaded ones)
            btn.innerHTML = '⏳ Loading sessions...';
            const sessionsSnapshot = await db
                .collection('users')
                .doc(user.id)
                .collection('sessions')
                .get();

            let sessionMakes = 0;
            let sessionPutts = 0;
            let countedSessions = 0;
            sessionsSnapshot.docs.forEach(doc => {
                const session = doc.data();
                
                // Skip sessions logged FOR other users (these are copies on your account)
                if (session.forUserId && session.forUserId !== user.id) {
                    return;
                }
                
                // Skip sessions explicitly excluded
                if (session.excludeFromStats) {
                    return;
                }
                
                // Handle both number and string values
                const makes = Number(session.makes) || 0;
                const attempts = Number(session.attempts) || 0;
                
                sessionMakes += makes;
                sessionPutts += attempts;
                countedSessions++;
            });
            console.log(`   📊 Sessions: ${sessionMakes}/${sessionPutts} (${countedSessions} counted of ${sessionsSnapshot.size} total)`);
            totalMakes += sessionMakes;
            totalPutts += sessionPutts;

            // 2. Fetch ALL ROUTINES from Firebase
            btn.innerHTML = '⏳ Loading routines...';
            const routinesSnapshot = await db
                .collection('users')
                .doc(user.id)
                .collection('routineCompletions')
                .get();

            let routineMakes = 0;
            let routinePutts = 0;
            let countedRoutines = 0;
            routinesSnapshot.docs.forEach(doc => {
                const routine = doc.data();
                if (routine.excludeFromStats) return;
                
                // Check for totalStats object
                if (routine.totalStats) {
                    const makes = Number(routine.totalStats.totalMakes) || 0;
                    const attempts = Number(routine.totalStats.totalAttempts) || 0;
                    routineMakes += makes;
                    routinePutts += attempts;
                    countedRoutines++;
                } else if (routine.drills && Array.isArray(routine.drills)) {
                    // Fallback: sum up drills if totalStats not present
                    let drillMakes = 0;
                    let drillAttempts = 0;
                    routine.drills.forEach(drill => {
                        drillMakes += Number(drill.makes) || 0;
                        drillAttempts += Number(drill.attempts) || 0;
                    });
                    routineMakes += drillMakes;
                    routinePutts += drillAttempts;
                    countedRoutines++;
                }
            });
            console.log(`   🎯 Routines: ${routineMakes}/${routinePutts} (${countedRoutines} counted of ${routinesSnapshot.size} total)`);
            totalMakes += routineMakes;
            totalPutts += routinePutts;

            // 3. Fetch ALL GAMES from Firebase
            btn.innerHTML = '⏳ Loading games...';
            const gamesSnapshot = await db
                .collection('users')
                .doc(user.id)
                .collection('gameCompletions')
                .get();

            let gameMakes = 0;
            let gamePutts = 0;
            let countedGames = 0;
            gamesSnapshot.docs.forEach(doc => {
                const game = doc.data();
                if (game.excludeFromStats) return;
                
                // Check for totalMakes/totalAttempts
                if (game.totalMakes !== undefined && game.totalAttempts !== undefined) {
                    const makes = Number(game.totalMakes) || 0;
                    const attempts = Number(game.totalAttempts) || 0;
                    gameMakes += makes;
                    gamePutts += attempts;
                    countedGames++;
                } else if (game.rounds && Array.isArray(game.rounds)) {
                    // Fallback: sum up rounds if totalMakes not present
                    let roundMakes = 0;
                    let roundAttempts = 0;
                    game.rounds.forEach(round => {
                        roundMakes += Number(round.makes) || 0;
                        roundAttempts += Number(round.attempts) || 0;
                    });
                    gameMakes += roundMakes;
                    gamePutts += roundAttempts;
                    countedGames++;
                }
            });
            console.log(`   🎮 Games: ${gameMakes}/${gamePutts} (${countedGames} counted of ${gamesSnapshot.size} total)`);
            totalMakes += gameMakes;
            totalPutts += gamePutts;

            // Calculate accuracy
            const accuracy = totalPutts > 0 ? ((totalMakes / totalPutts) * 100).toFixed(1) : 0;

            // Log comparison
            const oldMakes = user.totalMakes || 0;
            const oldPutts = user.totalPutts || 0;
            const oldAccuracy = oldPutts > 0 ? ((oldMakes / oldPutts) * 100).toFixed(1) : 0;

            console.log(`   📈 OLD: ${oldMakes}/${oldPutts} (${oldAccuracy}%)`);
            console.log(`   📈 NEW: ${totalMakes}/${totalPutts} (${accuracy}%)`);

            // Update user
            user.totalMakes = totalMakes;
            user.totalPutts = totalPutts;

            // Save to Firebase
            btn.innerHTML = '⏳ Saving...';
            await storageManager.saveUser(user);
            userManager.currentUser = user;

            // Update the profile modal display
            this.state.selectedUserProfile = user;

            // Show success
            btn.innerHTML = '✅ Stats Updated!';
            btn.style.backgroundColor = '#10b981';
            btn.style.borderColor = '#10b981';
            btn.style.color = 'white';

            this.showToast({
                type: 'success',
                title: 'Stats Recalculated!',
                message: `Total Makes: ${totalMakes} | Accuracy: ${accuracy}%`,
                duration: 4000
            });

            console.log('✅ Stats recalculation complete!');

            // Reset button after delay (don't re-render, just update display)
            setTimeout(() => {
                btn.disabled = false;
                btn.innerHTML = '🔧 Recalculate My Stats';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
                
                // Update the stats display in the modal without full re-render
                const statsGrid = document.querySelector('.profile-stats-grid');
                if (statsGrid) {
                    const statValues = statsGrid.querySelectorAll('.profile-stat-value');
                    const statLabels = statsGrid.querySelectorAll('.profile-stat-label');
                    // Find and update Total Makes and Accuracy
                    statLabels.forEach((label, idx) => {
                        if (label.textContent === 'Total Makes' && statValues[idx]) {
                            statValues[idx].textContent = totalMakes;
                        }
                        if (label.textContent === 'Accuracy' && statValues[idx]) {
                            statValues[idx].textContent = accuracy + '%';
                        }
                    });
                }
            }, 2000);

        } catch (error) {
            console.error('❌ Error recalculating stats:', error);
            btn.disabled = false;
            btn.innerHTML = '❌ Error - Try Again';
            btn.style.backgroundColor = '#ef4444';
            btn.style.borderColor = '#ef4444';
            btn.style.color = 'white';

            this.showCustomAlert('Error recalculating stats: ' + error.message, 'error');

            setTimeout(() => {
                btn.innerHTML = '🔧 Recalculate My Stats';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
            }, 3000);
        }
    }

    /**
     * Recalculate weekly challenge progress from all activities
     * This checks if the weekly challenge should be completed based on sessions, routines, and games
     */
    async handleRecalculateChallenges() {
        const btn = document.getElementById('recalculateChallengesBtn');
        if (!btn) return;

        try {
            btn.disabled = true;
            btn.innerHTML = '⏳ Checking challenge...';

            const user = userManager.getCurrentUser();
            if (!user) {
                throw new Error('No user logged in');
            }

            // Load the current weekly challenge
            await challengeManager.loadWeeklyChallenge();
            const challenge = challengeManager.getCurrentChallenge();

            if (!challenge) {
                btn.innerHTML = '❌ No Challenge';
                this.showToast({
                    type: 'warning',
                    title: 'No Weekly Challenge',
                    message: 'There is no active weekly challenge to check.',
                    duration: 3000
                });

                setTimeout(() => {
                    btn.disabled = false;
                    btn.innerHTML = '🏆 Recalculate Weekly Challenge';
                }, 2000);
                return;
            }

            // Check if already completed
            if (challenge.completedBy?.includes(user.id)) {
                btn.innerHTML = '✅ Already Complete!';
                btn.style.backgroundColor = '#10b981';
                btn.style.borderColor = '#10b981';
                btn.style.color = 'white';

                this.showToast({
                    type: 'info',
                    title: 'Already Completed',
                    message: `You've already completed "${challenge.desc}"`,
                    duration: 3000
                });

                setTimeout(() => {
                    btn.disabled = false;
                    btn.innerHTML = '🏆 Recalculate Weekly Challenge';
                    btn.style.backgroundColor = '';
                    btn.style.borderColor = '';
                    btn.style.color = '';
                }, 2000);
                return;
            }

            btn.innerHTML = '⏳ Checking all activities...';

            // Run the recalculation (this includes sessions, routines, and games)
            const wasCompleted = await challengeManager.recalculateWeeklyChallenge();

            if (wasCompleted) {
                btn.innerHTML = '🎉 Challenge Completed!';
                btn.style.backgroundColor = '#10b981';
                btn.style.borderColor = '#10b981';
                btn.style.color = 'white';

                // Reload user to get updated points
                await userManager.reloadCurrentUser();

                // Season XP for the weekly is awarded inside completeChallenge()
                // (idempotent), which recalculateWeeklyChallenge() already calls —
                // so no separate award here, to avoid double-crediting.

                this.showToast({
                    type: 'success',
                    title: 'Challenge Completed!',
                    message: `"${challenge.desc}" - Earned ${challenge.reward} bonus points!`,
                    duration: 5000
                });
            } else {
                // Get progress info
                const progress = await challengeManager.getChallengeProgress();
                
                btn.innerHTML = '📊 Checked - Not Complete';
                btn.style.backgroundColor = '#f59e0b';
                btn.style.borderColor = '#f59e0b';
                btn.style.color = 'white';

                this.showToast({
                    type: 'info',
                    title: 'Challenge In Progress',
                    message: `"${challenge.desc}" - ${progress?.current || 0}/${progress?.target || '?'} (${progress?.percentage || 0}%)`,
                    duration: 4000
                });
            }

            console.log('✅ Weekly challenge recalculation complete!');

            setTimeout(() => {
                btn.disabled = false;
                btn.innerHTML = '🏆 Recalculate Weekly Challenge';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
            }, 3000);

        } catch (error) {
            console.error('❌ Error recalculating challenge:', error);
            btn.disabled = false;
            btn.innerHTML = '❌ Error - Try Again';
            btn.style.backgroundColor = '#ef4444';
            btn.style.borderColor = '#ef4444';
            btn.style.color = 'white';

            this.showCustomAlert('Error recalculating challenge: ' + error.message, 'error');

            setTimeout(() => {
                btn.innerHTML = '🏆 Recalculate Weekly Challenge';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
            }, 3000);
        }
    }

    /**
     * Recalculate daily challenge progress from all today's activities
     */
    async handleRecalculateDailyChallenge() {
        const btn = document.getElementById('recalculateDailyChallengeBtn');
        if (!btn) return;

        try {
            btn.disabled = true;
            btn.innerHTML = '⏳ Checking daily challenge...';

            const user = userManager.getCurrentUser();
            if (!user) {
                throw new Error('No user logged in');
            }

            // Run the recalculation
            const result = await insightsManager.recalculateDailyChallenge();

            if (result.error) {
                throw new Error(result.error);
            }

            if (result.alreadyCompleted) {
                btn.innerHTML = '✅ Already Complete!';
                btn.style.backgroundColor = '#10b981';
                btn.style.borderColor = '#10b981';
                btn.style.color = 'white';

                this.showToast({
                    type: 'info',
                    title: 'Already Completed',
                    message: `You've already completed today's challenge: "${result.challenge?.desc || 'Daily Challenge'}"`,
                    duration: 3000
                });
            } else if (result.completed) {
                btn.innerHTML = '🎉 Challenge Completed!';
                btn.style.backgroundColor = '#10b981';
                btn.style.borderColor = '#10b981';
                btn.style.color = 'white';

                // Reload user to get updated points
                await userManager.reloadCurrentUser();

                // Award season XP for daily challenge completion
                await this.awardSeasonXp('dailyChallenge');

                // Update daily challenge in state
                this.state.dailyChallenge = result.challenge;

                this.showToast({
                    type: 'success',
                    title: 'Daily Challenge Completed!',
                    message: `"${result.challenge?.desc || 'Daily Challenge'}" - Earned ${result.reward} bonus points!`,
                    duration: 5000
                });
            } else {
                btn.innerHTML = '📊 Checked - Not Complete';
                btn.style.backgroundColor = '#f59e0b';
                btn.style.borderColor = '#f59e0b';
                btn.style.color = 'white';

                // Update daily challenge in state
                this.state.dailyChallenge = result.challenge;

                this.showToast({
                    type: 'info',
                    title: 'Daily Challenge In Progress',
                    message: `"${result.challenge?.desc || 'Daily Challenge'}" - ${result.progress || 0}/${result.target || '?'}`,
                    duration: 4000
                });
            }

            console.log('✅ Daily challenge recalculation complete!');

            setTimeout(() => {
                btn.disabled = false;
                btn.innerHTML = '🎯 Recalculate Daily Challenge';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
            }, 3000);

        } catch (error) {
            console.error('❌ Error recalculating daily challenge:', error);
            btn.disabled = false;
            btn.innerHTML = '❌ Error - Try Again';
            btn.style.backgroundColor = '#ef4444';
            btn.style.borderColor = '#ef4444';
            btn.style.color = 'white';

            this.showCustomAlert('Error recalculating daily challenge: ' + error.message, 'error');

            setTimeout(() => {
                btn.innerHTML = '🎯 Recalculate Daily Challenge';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
            }, 3000);
        }
    }

    /**
     * Recalculate Season XP from all historical activities
     * Awards XP for sessions, routines, games, and achievements
     */
    async handleRecalculateSeasonXp() {
        const btn = document.getElementById('recalculateSeasonXpBtn');
        if (!btn) return;

        try {
            btn.disabled = true;
            btn.innerHTML = '⏳ Calculating XP...';

            const user = userManager.getCurrentUser();
            if (!user) {
                throw new Error('No user logged in');
            }

            const db = firebase.firestore();
            let totalXpToAward = 0;
            let breakdown = {
                sessions: 0,
                routines: 0,
                games: 0,
                achievements: 0
            };

            // Count sessions
            const sessions = userManager.sessions || [];
            const validSessions = sessions.filter(s => !s.excludeFromStats && !s.pending);
            breakdown.sessions = validSessions.length;
            totalXpToAward += validSessions.length * SEASON_CONFIG.xpRewards.practiceSession;

            btn.innerHTML = `⏳ Found ${breakdown.sessions} sessions...`;

            // Count routines from Firebase
            const routinesSnapshot = await db.collection('users').doc(user.id).collection('routineCompletions').get();
            const validRoutines = routinesSnapshot.docs.filter(doc => {
                const r = doc.data();
                return !r.excludeFromStats && !r.pending;
            });
            breakdown.routines = validRoutines.length;
            totalXpToAward += validRoutines.length * SEASON_CONFIG.xpRewards.completeRoutine;

            btn.innerHTML = `⏳ Found ${breakdown.routines} routines...`;

            // Count games from Firebase
            const gamesSnapshot = await db.collection('users').doc(user.id).collection('gameCompletions').get();
            const validGames = gamesSnapshot.docs.filter(doc => {
                const g = doc.data();
                return !g.excludeFromStats && !g.pending;
            });
            breakdown.games = validGames.length;
            totalXpToAward += validGames.length * SEASON_CONFIG.xpRewards.playGame;

            btn.innerHTML = `⏳ Found ${breakdown.games} games...`;

            // Count achievements
            const userAchievements = user.achievements || [];
            breakdown.achievements = userAchievements.length;
            totalXpToAward += userAchievements.length * SEASON_CONFIG.xpRewards.earnAchievement;

            btn.innerHTML = `⏳ Found ${breakdown.achievements} achievements...`;

            // Get current season XP from the seasons subcollection (where Season Pass reads from)
            const season = teamsLeaguesManager.getCurrentSeason();
            const seasonRef = db.collection('users').doc(user.id).collection('seasons').doc(season.id);
            const seasonDoc = await seasonRef.get();
            const currentSeasonProgress = seasonDoc.exists ? seasonDoc.data() : { xp: 0, level: 1, claimedRewards: [], activitiesCompleted: {} };
            const currentSeasonXp = currentSeasonProgress.xp || 0;

            // Calculate what the XP should be
            console.log('📊 Season XP Recalculation:');
            console.log(`   Sessions: ${breakdown.sessions} × ${SEASON_CONFIG.xpRewards.practiceSession} = ${breakdown.sessions * SEASON_CONFIG.xpRewards.practiceSession} XP`);
            console.log(`   Routines: ${breakdown.routines} × ${SEASON_CONFIG.xpRewards.completeRoutine} = ${breakdown.routines * SEASON_CONFIG.xpRewards.completeRoutine} XP`);
            console.log(`   Games: ${breakdown.games} × ${SEASON_CONFIG.xpRewards.playGame} = ${breakdown.games * SEASON_CONFIG.xpRewards.playGame} XP`);
            console.log(`   Achievements: ${breakdown.achievements} × ${SEASON_CONFIG.xpRewards.earnAchievement} = ${breakdown.achievements * SEASON_CONFIG.xpRewards.earnAchievement} XP`);
            console.log(`   Total calculated: ${totalXpToAward} XP`);
            console.log(`   Current XP (from seasons collection): ${currentSeasonXp} XP`);

            // Only award if calculated is more than current
            if (totalXpToAward > currentSeasonXp) {
                const xpDifference = totalXpToAward - currentSeasonXp;
                
                // Calculate levels
                const oldLevel = Math.floor(currentSeasonXp / SEASON_CONFIG.xpPerLevel) + 1;
                const newLevel = Math.min(
                    Math.floor(totalXpToAward / SEASON_CONFIG.xpPerLevel) + 1,
                    SEASON_CONFIG.maxLevel
                );
                
                // Update the seasons subcollection (where Season Pass reads from)
                const updatedProgress = {
                    ...currentSeasonProgress,
                    xp: totalXpToAward,
                    level: newLevel,
                    activitiesCompleted: {
                        practiceSessions: breakdown.sessions,
                        routines: breakdown.routines,
                        games: breakdown.games,
                        dailyChallenges: currentSeasonProgress.activitiesCompleted?.dailyChallenges || 0,
                        h2hWins: currentSeasonProgress.activitiesCompleted?.h2hWins || 0,
                        achievements: breakdown.achievements
                    }
                };
                await seasonRef.set(updatedProgress, { merge: true });

                // Also update user document for consistency
                user.seasonXp = totalXpToAward;
                user.seasonLevel = newLevel;
                await storageManager.saveUser(user);

                // Reload user to ensure UI is updated
                await userManager.reloadCurrentUser();

                // Update season progress in state
                this.state.seasonProgress = await teamsLeaguesManager.getSeasonProgress(user.id);

                // Reload leaderboard to reflect changes
                await this.loadLeaderboard();
                this.state.eloLeaderboard = await teamsLeaguesManager.getEloLeaderboard(50);

                btn.innerHTML = '🎉 XP Updated!';
                btn.style.backgroundColor = '#10b981';
                btn.style.borderColor = '#10b981';
                btn.style.color = 'white';

                const levelUpMsg = newLevel > oldLevel ? ` Level up to ${newLevel}!` : '';

                this.showToast({
                    type: 'success',
                    title: 'Season XP Recalculated!',
                    message: `Added ${xpDifference} XP (${breakdown.sessions} sessions, ${breakdown.routines} routines, ${breakdown.games} games, ${breakdown.achievements} achievements)${levelUpMsg}`,
                    duration: 6000
                });

                // Check for level up
                if (newLevel > oldLevel) {
                    this.showCustomAlert(`🎉 Level Up! You're now level ${newLevel}!`, 'success');
                }

            } else {
                btn.innerHTML = '✅ XP Already Correct';
                btn.style.backgroundColor = '#3b82f6';
                btn.style.borderColor = '#3b82f6';
                btn.style.color = 'white';

                this.showToast({
                    type: 'info',
                    title: 'XP Already Up to Date',
                    message: `Your ${currentSeasonXp} XP is already correct for ${breakdown.sessions} sessions, ${breakdown.routines} routines, ${breakdown.games} games, ${breakdown.achievements} achievements`,
                    duration: 5000
                });
            }

            console.log('✅ Season XP recalculation complete!');

            setTimeout(() => {
                btn.disabled = false;
                btn.innerHTML = '⭐ Recalculate Season XP';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
            }, 3000);

        } catch (error) {
            console.error('❌ Error recalculating Season XP:', error);
            btn.disabled = false;
            btn.innerHTML = '❌ Error - Try Again';
            btn.style.backgroundColor = '#ef4444';
            btn.style.borderColor = '#ef4444';
            btn.style.color = 'white';

            this.showCustomAlert('Error recalculating Season XP: ' + error.message, 'error');

            setTimeout(() => {
                btn.innerHTML = '⭐ Recalculate Season XP';
                btn.style.backgroundColor = '';
                btn.style.borderColor = '';
                btn.style.color = '';
            }, 3000);
        }
    }

    /**
     * Handle friend search
     */
    async handleFriendSearch() {
        const searchInput = document.getElementById('friendSearchInput');
        const searchTerm = searchInput?.value?.trim().toLowerCase();


        if (!searchTerm) {
            this.showCustomAlert('Please enter a name or email to search', 'warning');
            return;
        }

        const currentUser = userManager.getCurrentUser();

        // Search in leaderboard by name OR email
        const results = this.state.leaderboard.filter(player => {
            const nameMatch = player.displayName?.toLowerCase().includes(searchTerm);
            const emailMatch = player.email?.toLowerCase().includes(searchTerm);
            const notSelf = player.id !== currentUser?.id;
            const notFriend = !this.state.friends.some(f => f.id === player.id);


            return (nameMatch || emailMatch) && notSelf && notFriend;
        });


        // Display results
        const resultsDiv = document.getElementById('friendSearchResults');
        if (!resultsDiv) {
            console.error('❌ Results div not found!');
            return;
        }

        if (results.length === 0) {
            resultsDiv.innerHTML = '<div class="no-results">No players found</div>';
            return;
        }

        resultsDiv.innerHTML = results.map(player => {
            const isPending = (this.state.sentFriendRequests || []).some(r => r.toUserId === player.id);
            const addBtn = isPending
                ? `<button type="button" class="btn btn-secondary btn-small" disabled>⏳ Pending</button>`
                : `<button type="button" class="btn btn-primary btn-small add-friend-btn" data-friend-id="${player.id}">+ Add Friend</button>`;
            return `
            <div class="friend-search-result" data-player-id="${player.id}">
                <div class="friend-avatar">
                    ${player.photoURL
                        ? `<img src="${player.photoURL}" alt="${player.displayName}">`
                        : `<div class="avatar-placeholder">${(player.displayName || 'U')[0].toUpperCase()}</div>`
                    }
                </div>
                <div class="friend-info">
                    <div class="friend-name">${player.displayName}</div>
                    <div class="friend-stats">${player.totalPoints || 0} points</div>
                </div>
                ${addBtn}
            </div>`;
        }).join('');

        // Attach add friend listeners
        const addBtns = resultsDiv.querySelectorAll('.add-friend-btn');
        addBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const friendId = e.target.dataset.friendId;
                this.handleAddFriend(friendId);
            });
        });
    }

    /**
     * Handle add friend — sends a friend REQUEST (approval required)
     */
    async handleAddFriend(friendId) {
        try {
            const currentUser = userManager.getCurrentUser();
            await storageManager.sendFriendRequest(currentUser.id, friendId);

            // Track outgoing request in state so UI shows "Pending"
            if (!this.state.sentFriendRequests.find(r => r.toUserId === friendId)) {
                this.state.sentFriendRequests.push({ toUserId: friendId, status: 'pending' });
            }

            // Update button in search results UI
            const resultsDiv = document.getElementById('friendSearchResults');
            if (resultsDiv) {
                const btn = resultsDiv.querySelector(`[data-friend-id="${friendId}"]`);
                if (btn) {
                    btn.textContent = '⏳ Pending';
                    btn.disabled = true;
                    btn.classList.remove('btn-primary');
                    btn.classList.add('btn-secondary');
                }
            }

            this.showCustomAlert('Friend request sent! They will need to accept before you are friends.', 'success');

        } catch (error) {
            console.error('Error sending friend request:', error);
            this.showCustomAlert('Failed to send friend request. Please try again.', 'error');
        }
    }

    /**
     * Handle remove friend
     */
    async handleRemoveFriend(friendId) {
        // One implementation for every Remove button (friends panel and profile modal)
        return this.removeFriend(friendId);
    }
}


// Methods split out into js/views/*.js - mixed into the prototype before the instance is created
Object.assign(App.prototype, bulkWizardMethods, liveTournamentMethods, profileModalMethods, h2hChallengeMethods, teamMethods);

// Create and export app instance
// Version badge (bottom-right, created in index.html) opens the What's New viewer.
window.showWhatsNew = (version) => showWhatsNew(version || window.APP_VERSION);
window.__piUpdateBadgeDot = () => updateBadgeDot(window.APP_VERSION);
window.__piUpdateBadgeDot();

export const app = new App();

// Make app globally accessible for onclick handlers
window.app = app;

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
} else {
    app.init();
}
