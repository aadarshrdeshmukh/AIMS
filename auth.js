// AcademicGuard Authentication System
// Comprehensive Firebase authentication with role management

class AcademicGuardAuth {
    constructor() {
        this.currentUser = null;
        this.currentRole = 'admin'; // Default role selection
        this.authStateListeners = [];
        this.init();
    }

    init() {
        // Wait for Firebase to be ready
        if (typeof firebase === 'undefined') {
            setTimeout(() => this.init(), 100);
            return;
        }

        // Set up authentication state listener
        firebase.auth().onAuthStateChanged((user) => {
            this.currentUser = user;
            this.notifyAuthStateListeners(user);
            
            if (user) {
                console.log('User signed in:', user.email);
                this.loadUserProfile(user.uid);
            } else {
                console.log('User signed out');
            }
        });

        // Set up UI event listeners
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.bindEvents());
        } else {
            this.bindEvents();
        }
    }

    bindEvents() {
        // Login form submission
        const loginForm = document.querySelector('.login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }

        // Google Sign-In button
        const googleBtn = document.getElementById('googleSignInBtn');
        if (googleBtn) {
            googleBtn.addEventListener('click', () => this.signInWithGoogle());
        }

        // Password reset link
        const resetLink = document.getElementById('resetPasswordLink');
        if (resetLink) {
            resetLink.addEventListener('click', (e) => this.handlePasswordReset(e));
        }

        // Sign up link
        const signUpLink = document.getElementById('signUpLink');
        if (signUpLink) {
            signUpLink.addEventListener('click', (e) => this.handleSignUpRedirect(e));
        }
    }

    // Authentication Methods
    async signInWithEmail(email, password, role) {
        try {
            this.showLoading(true);
            const userCredential = await firebase.auth().signInWithEmailAndPassword(email, password);
            const user = userCredential.user;

            // Verify user role
            const userProfile = await this.getUserProfile(user.uid);
            if (userProfile && userProfile.role !== role) {
                throw new Error(`Access denied. This account is registered as ${userProfile.role}, not ${role}.`);
            }

            this.showSuccess('Sign in successful! Redirecting...');
            setTimeout(() => this.redirectToDashboard(role), 1500);
            
            return userCredential;
        } catch (error) {
            this.handleAuthError(error);
            throw error;
        } finally {
            this.showLoading(false);
        }
    }

    async signInWithGoogle() {
        try {
            this.showLoading(true);
            const result = await firebase.auth().signInWithPopup(window.googleProvider);
            const user = result.user;
            
            // Check if user exists in Firestore
            let userProfile = await this.getUserProfile(user.uid);
            
            if (!userProfile) {
                // New user - show role selection modal
                const role = await this.showRoleSelectionModal();
                await this.createUserProfile(user, role);
                userProfile = { role };
            }

            this.showSuccess('Google sign in successful! Redirecting...');
            setTimeout(() => this.redirectToDashboard(userProfile.role), 1500);
            
            return result;
        } catch (error) {
            if (error.code !== 'auth/popup-closed-by-user') {
                this.handleAuthError(error);
            }
            throw error;
        } finally {
            this.showLoading(false);
        }
    }

    async signUpWithEmail(email, password, role, additionalData = {}) {
        try {
            this.showLoading(true);
            const userCredential = await firebase.auth().createUserWithEmailAndPassword(email, password);
            const user = userCredential.user;

            // Create user profile in Firestore
            await this.createUserProfile(user, role, additionalData);

            this.showSuccess('Account created successfully! Redirecting...');
            setTimeout(() => this.redirectToDashboard(role), 1500);
            
            return userCredential;
        } catch (error) {
            this.handleAuthError(error);
            throw error;
        } finally {
            this.showLoading(false);
        }
    }

    async signOut() {
        try {
            await firebase.auth().signOut();
            this.showSuccess('Signed out successfully');
            window.location.href = '/pages/login.html';
        } catch (error) {
            this.handleAuthError(error);
        }
    }

    async resetPassword(email) {
        try {
            await firebase.auth().sendPasswordResetEmail(email);
            this.showSuccess('Password reset email sent! Check your inbox.');
        } catch (error) {
            this.handleAuthError(error);
            throw error;
        }
    }

    // User Profile Management
    async createUserProfile(user, role, additionalData = {}) {
        const userProfile = {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName || '',
            photoURL: user.photoURL || '',
            role: role,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            lastLoginAt: firebase.firestore.FieldValue.serverTimestamp(),
            isActive: true,
            ...additionalData
        };

        await window.db.collection('users').doc(user.uid).set(userProfile);
        return userProfile;
    }

    async getUserProfile(uid) {
        try {
            const doc = await window.db.collection('users').doc(uid).get();
            return doc.exists ? doc.data() : null;
        } catch (error) {
            console.error('Error fetching user profile:', error);
            return null;
        }
    }

    async updateUserProfile(uid, updates) {
        try {
            await window.db.collection('users').doc(uid).update({
                ...updates,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch (error) {
            console.error('Error updating user profile:', error);
            throw error;
        }
    }

    async loadUserProfile(uid) {
        const profile = await this.getUserProfile(uid);
        if (profile) {
            // Update last login time
            await this.updateUserProfile(uid, {
                lastLoginAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        }
        return profile;
    }

    // Authentication State Management
    onAuthStateChanged(callback) {
        this.authStateListeners.push(callback);
        // Call immediately with current state
        callback(this.currentUser);
    }

    notifyAuthStateListeners(user) {
        this.authStateListeners.forEach(callback => callback(user));
    }

    // UI Helper Methods
    handleLogin(event) {
        event.preventDefault();
        
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        const role = this.currentRole;

        if (!email || !password) {
            this.showError('Please fill in all fields');
            return;
        }

        this.signInWithEmail(email, password, role);
    }

    handlePasswordReset(event) {
        event.preventDefault();
        
        const email = prompt('Enter your email address for password reset:');
        if (email) {
            this.resetPassword(email);
        }
    }

    handleSignUpRedirect(event) {
        event.preventDefault();
        // For now, show a modal or redirect to a sign-up page
        this.showSignUpModal();
    }

    showRoleSelectionModal() {
        return new Promise((resolve) => {
            const modal = this.createModal('Select Your Role', `
                <div style="text-align: center; padding: 20px;">
                    <p style="margin-bottom: 20px; color: #666;">Please select your role to complete registration:</p>
                    <div style="display: flex; gap: 15px; justify-content: center;">
                        <button class="role-select-btn" data-role="admin" style="padding: 15px 20px; border: 2px solid #4a90e2; background: white; border-radius: 8px; cursor: pointer;">
                            <div style="font-size: 1.5rem;">👑</div>
                            <div>Admin</div>
                        </button>
                        <button class="role-select-btn" data-role="faculty" style="padding: 15px 20px; border: 2px solid #4a90e2; background: white; border-radius: 8px; cursor: pointer;">
                            <div style="font-size: 1.5rem;">👨‍🏫</div>
                            <div>Faculty</div>
                        </button>
                        <button class="role-select-btn" data-role="student" style="padding: 15px 20px; border: 2px solid #4a90e2; background: white; border-radius: 8px; cursor: pointer;">
                            <div style="font-size: 1.5rem;">🎓</div>
                            <div>Student</div>
                        </button>
                    </div>
                </div>
            `);

            modal.querySelectorAll('.role-select-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const role = btn.dataset.role;
                    document.body.removeChild(modal);
                    resolve(role);
                });
            });
        });
    }

    showSignUpModal() {
        const modal = this.createModal('Create Account', `
            <form id="signUpForm" style="padding: 20px;">
                <div style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Email:</label>
                    <input type="email" id="signUpEmail" required style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px;">
                </div>
                <div style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Password:</label>
                    <input type="password" id="signUpPassword" required style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px;">
                </div>
                <div style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Confirm Password:</label>
                    <input type="password" id="signUpPasswordConfirm" required style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px;">
                </div>
                <div style="margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Role:</label>
                    <select id="signUpRole" required style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px;">
                        <option value="">Select Role</option>
                        <option value="admin">Administrator</option>
                        <option value="faculty">Faculty Member</option>
                        <option value="student">Student</option>
                    </select>
                </div>
                <div style="display: flex; gap: 10px;">
                    <button type="submit" style="flex: 1; padding: 12px; background: #4a90e2; color: white; border: none; border-radius: 5px; cursor: pointer;">Create Account</button>
                    <button type="button" id="cancelSignUp" style="flex: 1; padding: 12px; background: #6c757d; color: white; border: none; border-radius: 5px; cursor: pointer;">Cancel</button>
                </div>
            </form>
        `);

        const form = modal.querySelector('#signUpForm');
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = document.getElementById('signUpEmail').value;
            const password = document.getElementById('signUpPassword').value;
            const passwordConfirm = document.getElementById('signUpPasswordConfirm').value;
            const role = document.getElementById('signUpRole').value;

            if (password !== passwordConfirm) {
                this.showError('Passwords do not match');
                return;
            }

            try {
                await this.signUpWithEmail(email, password, role);
                document.body.removeChild(modal);
            } catch (error) {
                // Error already handled in signUpWithEmail
            }
        });

        modal.querySelector('#cancelSignUp').addEventListener('click', () => {
            document.body.removeChild(modal);
        });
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

    redirectToDashboard(role) {
        const dashboardUrls = {
            admin: '/pages/admin/dashboard.html',
            faculty: '/pages/faculty/dashboard.html',
            student: '/pages/student/dashboard.html'
        };
        
        window.location.href = dashboardUrls[role] || '/pages/index.html';
    }

    // UI Feedback Methods
    showError(message) {
        const errorDiv = document.getElementById('errorMessage');
        const successDiv = document.getElementById('successMessage');
        
        if (successDiv) successDiv.style.display = 'none';
        
        if (errorDiv) {
            errorDiv.textContent = message;
            errorDiv.style.display = 'block';
            setTimeout(() => errorDiv.style.display = 'none', 5000);
        } else {
            alert('Error: ' + message);
        }
    }

    showSuccess(message) {
        const errorDiv = document.getElementById('errorMessage');
        const successDiv = document.getElementById('successMessage');
        
        if (errorDiv) errorDiv.style.display = 'none';
        
        if (successDiv) {
            successDiv.textContent = message;
            successDiv.style.display = 'block';
            setTimeout(() => successDiv.style.display = 'none', 5000);
        } else {
            alert('Success: ' + message);
        }
    }

    showLoading(show) {
        const loginBtn = document.getElementById('loginBtn');
        const googleBtn = document.getElementById('googleSignInBtn');
        
        if (loginBtn) {
            loginBtn.disabled = show;
            loginBtn.textContent = show ? 'Signing in...' : 'Sign In';
        }
        
        if (googleBtn) {
            googleBtn.disabled = show;
        }
    }

    handleAuthError(error) {
        console.error('Authentication error:', error);
        console.error('Error code:', error.code);
        console.error('Error message:', error.message);
        
        const errorMessages = {
            'auth/user-not-found': 'No account found with this email address.',
            'auth/wrong-password': 'Incorrect password. Please try again.',
            'auth/email-already-in-use': 'An account with this email already exists.',
            'auth/weak-password': 'Password should be at least 6 characters long.',
            'auth/invalid-email': 'Please enter a valid email address.',
            'auth/user-disabled': 'This account has been disabled.',
            'auth/too-many-requests': 'Too many failed attempts. Please try again later.',
            'auth/network-request-failed': 'Network error. Please check your connection.',
            'auth/popup-blocked': 'Popup was blocked. Please allow popups and try again.',
            'auth/popup-closed-by-user': 'Sign-in was cancelled.',
            'auth/api-key-not-valid': 'Firebase API key is invalid. Please check your Firebase configuration.',
            'auth/invalid-api-key': 'Firebase API key is invalid. Please check your Firebase configuration.',
            'auth/project-not-found': 'Firebase project not found. Please check your project ID.',
            'auth/app-not-authorized': 'This app is not authorized to use Firebase Authentication.',
            'auth/invalid-user-token': 'User token is invalid. Please sign in again.',
            'auth/user-token-expired': 'User token has expired. Please sign in again.'
        };
        
        const message = errorMessages[error.code] || error.message || 'An unexpected error occurred.';
        
        // Show additional debug info for configuration errors
        if (error.code && error.code.includes('api-key') || error.code.includes('project')) {
            console.error('Firebase Configuration Issue Detected!');
            console.error('Please check:');
            console.error('1. Firebase project exists and is active');
            console.error('2. API key is correct and not restricted');
            console.error('3. Authentication is enabled in Firebase Console');
            console.error('4. Domain is authorized in Firebase Console');
        }
        
        this.showError(message);
    }

    // Demo login functionality
    demoLogin() {
        const role = this.currentRole;
        this.showSuccess('Demo login successful! Redirecting...');
        setTimeout(() => this.redirectToDashboard(role), 1000);
    }

    // Role selection handler
    selectRole(role) {
        this.currentRole = role;
        console.log('Selected role:', role);
    }
}

// Initialize the authentication system
const academicGuardAuth = new AcademicGuardAuth();

// Expose functions globally for HTML onclick handlers
window.selectRole = function(element, role) {
    // Remove active class from all options
    document.querySelectorAll('.role-btn').forEach(option => {
        option.classList.remove('active');
    });
    
    // Add active class to clicked option
    element.classList.add('active');
    
    // Update auth system
    academicGuardAuth.selectRole(role);
    
    // Hide default features
    const defaultFeatures = document.getElementById('default-features');
    if (defaultFeatures) defaultFeatures.style.display = 'none';
    
    // Hide all role details
    document.querySelectorAll('.role-details').forEach(detail => {
        detail.style.display = 'none';
    });
    
    // Show the selected role details
    const roleDetails = document.getElementById(`${role}-role-details`);
    if (roleDetails) roleDetails.style.display = 'block';
};

window.demoLogin = function() {
    academicGuardAuth.demoLogin();
};

// Export for use in other files
window.academicGuardAuth = academicGuardAuth;