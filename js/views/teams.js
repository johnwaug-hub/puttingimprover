/**
 * (c) 2024-2027 Lock Jaw Disc Golf / John Waugaman. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL - Unauthorized copying, modification,
 * distribution, or use is strictly prohibited. Protected under DMCA.
 */
/**
 * Teams: modals, create/join/leave/invite, team leaderboard.
 *
 * These are App methods, split out of app.js unchanged and mixed into App.prototype
 * (see the Object.assign call after the class in app.js), so `this` is the App instance.
 */
import { TEAM_CONFIG, teamsLeaguesManager } from '../modules/teamsLeagues.js';
import { userManager } from '../modules/user.js';

export const teamMethods = {

    /**
     * Render Team Info Modal
     */
    renderTeamModal() {
        const team = this.state.userTeam;
        const currentUser = userManager.getCurrentUser();
        const teamActivity = this.state.teamActivity || [];

        if (!team) {
            // Show pending invites if user has any
            const invites = this.state.teamInvites || [];
            return `
                <div class="modal-overlay" id="teamModalOverlay">
                    <div class="modal team-modal">
                        <div class="modal-header">
                            <h3>🏟️ My Team</h3>
                            <button class="modal-close" id="closeTeamModal">✕</button>
                        </div>
                        <div class="modal-body">
                            ${invites.length > 0 ? `
                                <div class="team-invites-section">
                                    <h4>📬 Pending Invites</h4>
                                    <div class="team-invites-list">
                                        ${invites.map(invite => `
                                            <div class="team-invite-item">
                                                <span class="invite-icon" style="color: ${invite.teamColor}">${invite.teamIcon}</span>
                                                <div class="invite-info">
                                                    <span class="invite-team-name">${invite.teamName}</span>
                                                    <span class="invite-from">from ${invite.fromDisplayName}</span>
                                                </div>
                                                <div class="invite-actions">
                                                    <button class="btn-accept-invite" data-invite-id="${invite.id}">✓ Accept</button>
                                                    <button class="btn-decline-invite" data-invite-id="${invite.id}">✕</button>
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                            ` : ''}
                            <div class="no-team-message">
                                <p>You're not part of a team yet.</p>
                                <button class="btn-primary" id="createTeamFromModal">🏆 Create a Team</button>
                                <button class="btn-secondary" id="browseTeamsFromModal">👀 Browse Teams</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        const isCaptain = team.captainId === currentUser?.id;

        return `
            <div class="modal-overlay" id="teamModalOverlay">
                <div class="modal team-modal team-modal-large">
                    <div class="modal-header team-header" style="background: ${team.color}20;">
                        <div class="team-header-info">
                            <span class="team-modal-icon" style="color: ${team.color}">${team.icon}</span>
                            <div>
                                <h3>${team.name}</h3>
                                <span class="team-modal-tag">[${team.tag}]</span>
                            </div>
                        </div>
                        <button class="modal-close" id="closeTeamModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <!-- Team Stats -->
                        <div class="team-stats-row">
                            <div class="team-stat">
                                <span class="stat-value">${team.totalPoints || 0}</span>
                                <span class="stat-label">Total Points</span>
                            </div>
                            <div class="team-stat">
                                <span class="stat-value">${team.members?.length || 1}</span>
                                <span class="stat-label">Members</span>
                            </div>
                            <div class="team-stat">
                                <span class="stat-value">${TEAM_CONFIG.maxMembers - (team.members?.length || 1)}</span>
                                <span class="stat-label">Spots Open</span>
                            </div>
                        </div>

                        <!-- Team Members -->
                        <div class="team-members-section">
                            <div class="section-header-row">
                                <h4>👥 Team Members</h4>
                                ${isCaptain && team.members?.length < TEAM_CONFIG.maxMembers ? `
                                    <button class="btn-small btn-invite" id="inviteMemberBtn">+ Invite</button>
                                ` : ''}
                            </div>
                            <div class="team-members-list">
                                ${(team.memberDetails || []).map(member => `
                                    <div class="team-member-item ${member.id === team.captainId ? 'captain' : ''}">
                                        <div class="member-avatar">
                                            ${member.profilePictureURL
                                                ? `<img src="${member.profilePictureURL}" alt="${member.displayName}">`
                                                : `<div class="avatar-placeholder">${(member.displayName || 'U')[0]}</div>`
                                            }
                                        </div>
                                        <div class="member-info">
                                            <span class="member-name">${member.displayName || 'Unknown'}</span>
                                            ${member.id === team.captainId ? '<span class="captain-badge">👑 Captain</span>' : ''}
                                        </div>
                                        <div class="member-points">${member.totalPoints || 0} pts</div>
                                        ${isCaptain && member.id !== currentUser?.id ? `
                                            <button class="btn-transfer-captain" data-member-id="${member.id}" data-member-name="${member.displayName}" title="Make Captain">👑</button>
                                        ` : ''}
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- Team Activity Feed -->
                        <div class="team-activity-section">
                            <h4>📰 Team Activity</h4>
                            <div class="team-activity-list">
                                ${teamActivity.length === 0 ? `
                                    <p class="empty-activity">No team activity yet. Start practicing!</p>
                                ` : teamActivity.slice(0, 10).map(activity => `
                                    <div class="team-activity-item">
                                        <div class="activity-avatar">
                                            ${activity.profilePictureURL
                                                ? `<img src="${activity.profilePictureURL}" alt="${activity.displayName}">`
                                                : `<div class="avatar-placeholder-sm">${(activity.displayName || 'U')[0]}</div>`
                                            }
                                        </div>
                                        <div class="activity-content">
                                            <strong>${activity.displayName}</strong> ${activity.message}
                                            <span class="activity-time">${this.getTimeAgo(activity.createdAt)}</span>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- Team Actions -->
                        <div class="team-actions">
                            ${isCaptain ? `
                                <button class="btn-danger" id="deleteTeamBtn">🗑️ Delete Team</button>
                            ` : `
                                <button class="btn-danger" id="leaveTeamBtn">Leave Team</button>
                            `}
                        </div>
                    </div>
                </div>
            </div>
        `;
    },


    /**
     * Render Browse Teams Modal
     */
    renderBrowseTeamsModal() {
        const publicTeams = this.state.publicTeams || [];

        return `
            <div class="modal-overlay" id="browseTeamsModalOverlay">
                <div class="modal browse-teams-modal">
                    <div class="modal-header">
                        <h3>👀 Browse Teams</h3>
                        <button class="modal-close" id="closeBrowseTeamsModal">✕</button>
                    </div>
                    <div class="modal-body">
                        ${publicTeams.length === 0 ? `
                            <div class="empty-state">
                                <p>No public teams available.</p>
                                <button class="btn-primary" id="createTeamFromBrowse">🏆 Create Your Own Team</button>
                            </div>
                        ` : `
                            <div class="public-teams-list">
                                ${publicTeams.map(team => `
                                    <div class="public-team-item">
                                        <div class="team-icon-container" style="background: ${team.color}20;">
                                            <span class="team-icon" style="color: ${team.color}">${team.icon}</span>
                                        </div>
                                        <div class="team-info">
                                            <span class="team-name">${team.name}</span>
                                            <span class="team-tag">[${team.tag}]</span>
                                            <span class="team-meta">${team.memberCount}/${TEAM_CONFIG.maxMembers} members • ${team.totalPoints || 0} pts</span>
                                        </div>
                                        ${team.memberCount < TEAM_CONFIG.maxMembers ? `
                                            <button class="btn-join-team" data-team-id="${team.id}">Join</button>
                                        ` : `
                                            <span class="team-full-badge">Full</span>
                                        `}
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>
            </div>
        `;
    },


    /**
     * Render Team Invite Modal (for captain to invite friends)
     */
    renderTeamInviteModal() {
        const friends = this.state.friends || [];
        const team = this.state.userTeam;
        
        // Filter out friends who are already on a team
        const invitableFriends = friends.filter(f => !f.teamId);

        return `
            <div class="modal-overlay" id="teamInviteModalOverlay">
                <div class="modal team-invite-modal">
                    <div class="modal-header">
                        <h3>📬 Invite to ${team?.name || 'Team'}</h3>
                        <button class="modal-close" id="closeTeamInviteModal">✕</button>
                    </div>
                    <div class="modal-body">
                        ${invitableFriends.length === 0 ? `
                            <div class="empty-state">
                                <p>No friends available to invite.</p>
                                <p class="hint">Friends who are already on a team cannot be invited.</p>
                            </div>
                        ` : `
                            <p class="invite-hint">Select friends to invite to your team:</p>
                            <div class="invitable-friends-list">
                                ${invitableFriends.map(friend => `
                                    <div class="invitable-friend-item">
                                        <div class="friend-avatar">
                                            ${friend.profilePictureURL
                                                ? `<img src="${friend.profilePictureURL}" alt="${friend.displayName}">`
                                                : `<div class="avatar-placeholder">${(friend.displayName || 'U')[0]}</div>`
                                            }
                                        </div>
                                        <div class="friend-info">
                                            <span class="friend-name">${friend.displayName}</span>
                                            <span class="friend-points">${friend.totalPoints || 0} pts</span>
                                        </div>
                                        <button class="btn-send-invite" data-friend-id="${friend.id}" data-friend-name="${friend.displayName}">
                                            Send Invite
                                        </button>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>
            </div>
        `;
    },


    /**
     * Render Create Team Modal
     */
    renderCreateTeamModal() {
        return `
            <div class="modal-overlay" id="createTeamModalOverlay">
                <div class="modal create-team-modal">
                    <div class="modal-header">
                        <h3>🏆 Create a Team</h3>
                        <button class="modal-close" id="closeCreateTeamModal">✕</button>
                    </div>
                    <div class="modal-body">
                        <div class="form-group">
                            <label for="teamName">Team Name</label>
                            <input type="text" id="teamName" class="form-input" placeholder="Enter team name" maxlength="30">
                        </div>

                        <div class="form-group">
                            <label for="teamTag">Team Tag (4 letters max)</label>
                            <input type="text" id="teamTag" class="form-input" placeholder="e.g. DISC" maxlength="4" style="text-transform: uppercase;">
                        </div>

                        <div class="form-group">
                            <label>Team Icon</label>
                            <div class="icon-picker">
                                ${TEAM_CONFIG.icons.map((icon, i) => `
                                    <button class="icon-option ${i === 0 ? 'selected' : ''}" data-icon="${icon}">${icon}</button>
                                `).join('')}
                            </div>
                        </div>

                        <div class="form-group">
                            <label>Team Color</label>
                            <div class="color-picker">
                                ${TEAM_CONFIG.colors.map((color, i) => `
                                    <button class="color-option ${i === 0 ? 'selected' : ''}" data-color="${color}" style="background: ${color}"></button>
                                `).join('')}
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="checkbox-label">
                                <input type="checkbox" id="teamPublic" checked>
                                <span>Public team (anyone can join)</span>
                            </label>
                        </div>

                        <div class="form-actions">
                            <button class="btn-secondary" id="cancelCreateTeam">Cancel</button>
                            <button class="btn-primary" id="confirmCreateTeam">Create Team</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },


    // ==================== PHASE 5: TEAMS & SEASON METHODS ====================

    async handleCreateTeam() {
        try {
            const name = document.getElementById('teamName')?.value?.trim();
            const tag = document.getElementById('teamTag')?.value?.trim();
            const selectedIcon = document.querySelector('.icon-option.selected')?.dataset?.icon || '🏆';
            const selectedColor = document.querySelector('.color-option.selected')?.dataset?.color || '#3b82f6';
            const isPublic = document.getElementById('teamPublic')?.checked !== false;

            if (!name || name.length < 3) {
                this.showCustomAlert('Team name must be at least 3 characters', 'error');
                return;
            }
            if (!tag || tag.length < 2 || tag.length > 4) {
                this.showCustomAlert('Team tag must be 2-4 characters', 'error');
                return;
            }

            const user = userManager.getCurrentUser();
            if (!user) return;

            const result = await teamsLeaguesManager.createTeam(user.id, { name, tag, icon: selectedIcon, color: selectedColor, isPublic });

            if (result?.error) { this.showCustomAlert(result.error, 'error'); return; }
            if (result?.success) {
                this.state.userTeam = await teamsLeaguesManager.getUserTeam(user.id);
                this.state.showCreateTeamModal = false;
                this.showCustomAlert(`Team "${name}" created! 🎉`, 'success');
                this.state.teamLeaderboard = await teamsLeaguesManager.getTeamLeaderboard(50);
                this.render();
            }
        } catch (error) {
            console.error('Create team error:', error);
            this.showCustomAlert('Failed to create team: ' + error.message, 'error');
        }
    },


    async leaveTeam() {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.leaveTeam(user.id);
            if (result?.error) { this.showCustomAlert(result.error, 'error'); return; }
            if (result?.success) {
                this.state.userTeam = null;
                this.state.showTeamModal = false;
                this.showCustomAlert('You have left the team', 'info');
                this.state.publicTeams = await teamsLeaguesManager.getPublicTeams(20);
                this.state.teamLeaderboard = await teamsLeaguesManager.getTeamLeaderboard(50);
                this.render();
            }
        } catch (error) {
            console.error('Leave team error:', error);
            this.showCustomAlert('Failed to leave team: ' + error.message, 'error');
        }
    },


    async deleteTeam() {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.deleteTeam(user.id);
            console.log('🗑️ deleteTeam result:', result);
            if (result?.error) { 
                this.showCustomAlert(result.error, 'error'); 
                return; 
            }
            if (result?.success) {
                this.state.userTeam = null;
                this.state.teamActivity = [];
                this.state.showTeamModal = false;
                this.showCustomAlert('Team deleted successfully', 'success');
                
                // Refresh all team-related data
                this.state.publicTeams = await teamsLeaguesManager.getPublicTeams(20);
                this.state.teamLeaderboard = await teamsLeaguesManager.getTeamLeaderboard(50);
                this.state.teamInvites = await teamsLeaguesManager.getTeamInvites(user.id);
                
                console.log('🗑️ Refreshed data - teamLeaderboard:', this.state.teamLeaderboard.length, 'publicTeams:', this.state.publicTeams.length);
                this.render();
            } else if (!result) {
                this.showCustomAlert('Failed to delete team - unknown error', 'error');
            }
        } catch (error) {
            console.error('Delete team error:', error);
            this.showCustomAlert('Failed to delete team: ' + error.message, 'error');
        }
    },


    async joinTeam(teamId) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.joinTeam(user.id, teamId);
            if (result?.error) { this.showCustomAlert(result.error, 'error'); return; }
            if (result?.success) {
                this.state.userTeam = await teamsLeaguesManager.getUserTeam(user.id);
                this.state.showBrowseTeamsModal = false;
                this.state.showTeamModal = true;
                this.showCustomAlert('You joined the team! 🎉', 'success');
                this.state.teamLeaderboard = await teamsLeaguesManager.getTeamLeaderboard(50);
                this.render();
            }
        } catch (error) {
            console.error('Join team error:', error);
            this.showCustomAlert('Failed to join team: ' + error.message, 'error');
        }
    },


    async sendTeamInvite(friendId, friendName) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.sendTeamInvite(user.id, friendId);
            if (result?.error) { this.showCustomAlert(result.error, 'error'); return; }
            if (result?.success) {
                this.showCustomAlert(`Invite sent to ${friendName}! 📬`, 'success');
                this.state.showTeamInviteModal = false;
                this.render();
            }
        } catch (error) {
            console.error('Send invite error:', error);
            this.showCustomAlert('Failed to send invite: ' + error.message, 'error');
        }
    },


    async acceptTeamInvite(inviteId) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.acceptTeamInvite(user.id, inviteId);
            if (result?.error) { this.showCustomAlert(result.error, 'error'); return; }
            if (result?.success) {
                this.state.userTeam = await teamsLeaguesManager.getUserTeam(user.id);
                this.state.teamInvites = await teamsLeaguesManager.getTeamInvites(user.id);
                this.showCustomAlert('You joined the team! 🎉', 'success');
                this.state.teamLeaderboard = await teamsLeaguesManager.getTeamLeaderboard(50);
                this.render();
            }
        } catch (error) {
            console.error('Accept invite error:', error);
            this.showCustomAlert('Failed to accept invite: ' + error.message, 'error');
        }
    },


    async declineTeamInvite(inviteId) {
        try {
            const user = userManager.getCurrentUser();
            if (!user) return;
            const result = await teamsLeaguesManager.declineTeamInvite(user.id, inviteId);
            if (result?.error) { this.showCustomAlert(result.error, 'error'); return; }
            if (result?.success) {
                this.state.teamInvites = await teamsLeaguesManager.getTeamInvites(user.id);
                this.showCustomAlert('Invite declined', 'info');
                this.render();
            }
        } catch (error) {
            console.error('Decline invite error:', error);
            this.showCustomAlert('Failed to decline invite: ' + error.message, 'error');
        }
    },


    /**
     * Render Team Leaderboard
     */
    renderTeamLeaderboard() {
        const currentUser = userManager.getCurrentUser();
        const teamData = this.state.teamLeaderboard || [];
        const userTeam = this.state.userTeam;

        return `
            <div class="team-info-banner">
                <strong>🏟️ Team Rankings</strong>
                <p>Join or create a team to compete together!</p>
            </div>
            
            ${userTeam ? `
                <div class="my-team-card">
                    <div class="my-team-header">
                        <span class="team-icon" style="color: ${userTeam.color}">${userTeam.icon}</span>
                        <div class="my-team-info">
                            <span class="my-team-name">${userTeam.name}</span>
                            <span class="my-team-tag">[${userTeam.tag}]</span>
                        </div>
                        <div class="my-team-stats">
                            <span class="team-points">${userTeam.totalPoints || 0} pts</span>
                            <span class="team-members">${userTeam.members?.length || 1}/${TEAM_CONFIG.maxMembers} members</span>
                        </div>
                        <button class="view-team-btn" id="viewMyTeamBtn">View Team</button>
                    </div>
                </div>
            ` : `
                <div class="no-team-cta">
                    <p>You're not on a team yet!</p>
                    <div class="team-action-btns">
                        <button class="btn-primary" id="createTeamBtn">🏆 Create Team</button>
                        <button class="btn-secondary" id="browseTeamsBtn">👀 Browse Teams</button>
                    </div>
                </div>
            `}

            ${teamData.length === 0 ? `
                <div class="empty-state">
                    <div class="empty-icon">🏟️</div>
                    <h3>No Teams Yet</h3>
                    <p>Be the first to create a team!</p>
                </div>
            ` : `
                <div class="team-leaderboard-list">
                    ${teamData.map((team, index) => {
                        const isUserTeam = userTeam && team.id === userTeam.id;
                        const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : '';

                        return `
                            <div class="team-leaderboard-item ${isUserTeam ? 'my-team' : ''}">
                                <div class="rank ${rankClass}">#${index + 1}</div>
                                <div class="team-icon-container" style="background: ${team.color}20;">
                                    <span class="team-icon" style="color: ${team.color}">${team.icon}</span>
                                </div>
                                <div class="team-leaderboard-info">
                                    <span class="team-name">${team.name}</span>
                                    <span class="team-tag">[${team.tag}]</span>
                                    <span class="team-members">${team.memberCount || team.members?.length || 0} members</span>
                                </div>
                                <div class="team-points">
                                    <span class="points-value">${team.totalPoints || 0}</span>
                                    <span class="points-label">points</span>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `}
        `;
    },
};
