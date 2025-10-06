// Dashboard Authentication Guard
// Protects dashboard pages and manages user sessions

class DashboardAuth {
    constructor() {
        this.currentUser = null;
        this.userProfile = null;
        this.requiredRole = null;
        this.init();
    }

    init() {
        // Wait for Firebase to be ready
        if (typeof firebase === 'undefined') {
            setTimeout(() => this.init(), 100);
            return;
        }

        // Determine required role from current page
        this.requiredRole = this.determineRequiredRole();
        
        // Set up authentication state listener
        firebase.auth().onAuthStateChanged(async (user) => {
            if (user) {
                await this.handleAuthenticatedUser(user);
            } else {
                this.redirectToLogin();
            }
        });

        // Set up logout functionality
        this.setupLogoutHandlers();
    }

    determineRequiredRole() {
        const path = window.location.pathname;
        
        if (path.includes('/admin/')) return 'admin';
        if (path.includes('/faculty/')) return 'faculty';
        if (path.includes('/student/')) return 'student';
        
        return null; // Public page
    }

    async handleAuthenticatedUser(user) {
        this.currentUser = user;
        
        try {
            // Load user profile from Firestore
            const userDoc = await window.db.collection('users').doc(user.uid).get();
            
            if (!userDoc.exists) {
                console.error('User profile not found');
                this.redirectToLogin();
                return;
            }

            this.userProfile = userDoc.data();
            
            // Check role authorization
            if (this.requiredRole && this.userProfile.role !== this.requiredRole) {
                this.showUnauthorizedError();
                return;
            }

            // Update UI with user info
            this.updateUserInterface();
            
            // Update last activity
            this.updateLastActivity();
            
        } catch (error) {
            console.error('Error loading user profile:', error);
            this.redirectToLogin();
        }
    }

    updateUserInterface() {
        // Update user display elements
        const userNameElements = document.querySelectorAll('[data-user-name]');
        userNameElements.forEach(el => {
            el.textContent = this.userProfile.displayName || this.currentUser.email;
        });

        const userEmailElements = document.querySelectorAll('[data-user-email]');
        userEmailElements.forEach(el => {
            el.textContent = this.currentUser.email;
        });

        const userRoleElements = document.querySelectorAll('[data-user-role]');
        userRoleElements.forEach(el => {
            el.textContent = this.capitalizeRole(this.userProfile.role);
        });

        const userAvatarElements = document.querySelectorAll('[data-user-avatar]');
        userAvatarElements.forEach(el => {
            if (this.userProfile.photoURL) {
                el.src = this.userProfile.photoURL;
            } else {
                el.src = this.getDefaultAvatar(this.userProfile.role);
            }
        });

        // Show role-specific content
        this.showRoleSpecificContent();
    }

    showRoleSpecificContent() {
        // Hide all role-specific elements first
        document.querySelectorAll('[data-role]').forEach(el => {
            el.style.display = 'none';
        });

        // Show elements for current user's role
        document.querySelectorAll(`[data-role="${this.userProfile.role}"]`).forEach(el => {
            el.style.display = '';
        });

        // Show elements for multiple roles
        document.querySelectorAll('[data-roles]').forEach(el => {
            const allowedRoles = el.dataset.roles.split(',').map(r => r.trim());
            if (allowedRoles.includes(this.userProfile.role)) {
                el.style.display = '';
            }
        });
    }

    setupLogoutHandlers() {
        // Set up logout buttons
        document.addEventListener('click', (e) => {
            if (e.target.matches('[data-logout]') || e.target.closest('[data-logout]')) {
                e.preventDefault();
                this.logout();
            }
        });

        // Set up profile update handlers
        document.addEventListener('click', (e) => {
            if (e.target.matches('[data-profile-update]') || e.target.closest('[data-profile-update]')) {
                e.preventDefault();
                this.showProfileUpdateModal();
            }
        });
    }

    async logout() {
        try {
            await firebase.auth().signOut();
            this.redirectToLogin();
        } catch (error) {
            console.error('Logout error:', error);
            alert('Error signing out. Please try again.');
        }
    }

    redirectToLogin() {
        window.location.href = '/pages/login.html';
    }

    showUnauthorizedError() {
        const correctDashboard = this.getDashboardUrl(this.userProfile.role);
        
        if (confirm(`You don't have access to this page. Would you like to go to your ${this.userProfile.role} dashboard?`)) {
            window.location.href = correctDashboard;
        } else {
            this.redirectToLogin();
        }
    }

    getDashboardUrl(role) {
        const dashboardUrls = {
            admin: '/pages/admin/dashboard.html',
            faculty: '/pages/faculty/dashboard.html',
            student: '/pages/student/dashboard.html'
        };
        
        return dashboardUrls[role] || '/pages/index.html';
    }

    getDefaultAvatar(role) {
        const avatars = {
            admin: '/assets/profile1.png',
            faculty: '/assets/profile2.png',
            student: '/assets/profile1.png'
        };
        
        return avatars[role] || '/assets/profile1.png';
    }

    capitalizeRole(role) {
        const roleNames = {
            admin: 'Administrator',
            faculty: 'Faculty Member',
            student: 'Student'
        };
        
        return roleNames[role] || role;
    }

    async updateLastActivity() {
        if (this.currentUser) {
            try {
                await window.db.collection('users').doc(this.currentUser.uid).update({
                    lastActivityAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            } catch (error) {
                console.error('Error updating last activity:', error);
            }
        }
    }

    showProfileUpdateModal() {
        const modal = this.createModal('Update Profile', `
            <form id="profileUpdateForm" style="padding: 20px;">
                <div style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Display Name:</label>
                    <input type="text" id="updateDisplayName" value="${this.userProfile.displayName || ''}" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px;">
                </div>
                <div style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Email:</label>
                    <input type="email" id="updateEmail" value="${this.currentUser.email}" disabled style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; background: #f5f5f5;">
                </div>
                <div style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Role:</label>
                    <input type="text" value="${this.capitalizeRole(this.userProfile.role)}" disabled style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; background: #f5f5f5;">
                </div>
                <div style="margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">New Password (leave blank to keep current):</label>
                    <input type="password" id="updatePassword" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px;">
                </div>
                <div style="display: flex; gap: 10px;">
                    <button type="submit" style="flex: 1; padding: 12px; background: #4a90e2; color: white; border: none; border-radius: 5px; cursor: pointer;">Update Profile</button>
                    <button type="button" id="cancelProfileUpdate" style="flex: 1; padding: 12px; background: #6c757d; color: white; border: none; border-radius: 5px; cursor: pointer;">Cancel</button>
                </div>
            </form>
        `);

        const form = modal.querySelector('#profileUpdateForm');
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.handleProfileUpdate(modal);
        });

        modal.querySelector('#cancelProfileUpdate').addEventListener('click', () => {
            document.body.removeChild(modal);
        });
    }

    async handleProfileUpdate(modal) {
        const displayName = document.getElementById('updateDisplayName').value.trim();
        const newPassword = document.getElementById('updatePassword').value;

        try {
            const updates = {};
            
            // Update display name if changed
            if (displayName !== this.userProfile.displayName) {
                await this.currentUser.updateProfile({ displayName });
                updates.displayName = displayName;
            }

            // Update password if provided
            if (newPassword) {
                await this.currentUser.updatePassword(newPassword);
            }

            // Update Firestore profile
            if (Object.keys(updates).length > 0) {
                await window.db.collection('users').doc(this.currentUser.uid).update({
                    ...updates,
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            }

            alert('Profile updated successfully!');
            document.body.removeChild(modal);
            
            // Refresh user interface
            this.userProfile = { ...this.userProfile, ...updates };
            this.updateUserInterface();
            
        } catch (error) {
            console.error('Profile update error:', error);
            alert('Error updating profile: ' + error.message);
        }
    }

    createModal(title, content) {
        const modal = document.createElement('div');
        modal.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
            background: rgba(0,0,0,0.5); display: flex; align-items: center; 
            justify-content: center; z-index: 10000;
        `;
        
        modal.innerHTML = `
            <div style="background: white; border-radius: 10px; max-width: 500px; width: 90%; max-height: 90%; overflow-y: auto;">
                <div style="padding: 20px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; color: #333;">${title}</h3>
                    <button onclick="this.closest('[style*=fixed]').remove()" style="background: none; border: none; font-size: 1.5rem; cursor: pointer;">&times;</button>
                </div>
                ${content}
            </div>
        `;
        
        document.body.appendChild(modal);
        return modal;
    }

    // Public methods for external use
    getCurrentUser() {
        return this.currentUser;
    }

    getUserProfile() {
        return this.userProfile;
    }

    hasRole(role) {
        return this.userProfile && this.userProfile.role === role;
    }

    hasAnyRole(roles) {
        return this.userProfile && roles.includes(this.userProfile.role);
    }
}

// Initialize dashboard authentication
const dashboardAuth = new DashboardAuth();

// Export for global access
window.dashboardAuth = dashboardAuth;

// Utility functions for templates
window.getCurrentUser = () => dashboardAuth.getCurrentUser();
window.getUserProfile = () => dashboardAuth.getUserProfile();
window.hasRole = (role) => dashboardAuth.hasRole(role);
window.hasAnyRole = (roles) => dashboardAuth.hasAnyRole(roles);
window.logout = () => dashboardAuth.logout();