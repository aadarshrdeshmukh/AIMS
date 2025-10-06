// Authentication Utilities
// Common functions and helpers for the AcademicGuard authentication system

class AuthUtils {
    // Email validation
    static isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    // Password strength validation
    static validatePassword(password) {
        const minLength = 6;
        const hasUpperCase = /[A-Z]/.test(password);
        const hasLowerCase = /[a-z]/.test(password);
        const hasNumbers = /\d/.test(password);
        const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

        const errors = [];
        
        if (password.length < minLength) {
            errors.push(`Password must be at least ${minLength} characters long`);
        }
        
        if (!hasUpperCase) {
            errors.push('Password must contain at least one uppercase letter');
        }
        
        if (!hasLowerCase) {
            errors.push('Password must contain at least one lowercase letter');
        }
        
        if (!hasNumbers) {
            errors.push('Password must contain at least one number');
        }

        return {
            isValid: errors.length === 0,
            errors: errors,
            strength: this.calculatePasswordStrength(password)
        };
    }

    static calculatePasswordStrength(password) {
        let score = 0;
        
        // Length bonus
        if (password.length >= 8) score += 1;
        if (password.length >= 12) score += 1;
        
        // Character variety bonus
        if (/[a-z]/.test(password)) score += 1;
        if (/[A-Z]/.test(password)) score += 1;
        if (/[0-9]/.test(password)) score += 1;
        if (/[^A-Za-z0-9]/.test(password)) score += 1;
        
        // Return strength level
        if (score < 3) return 'weak';
        if (score < 5) return 'medium';
        return 'strong';
    }

    // Role validation
    static isValidRole(role) {
        const validRoles = ['admin', 'faculty', 'student'];
        return validRoles.includes(role);
    }

    // Session management
    static setSessionData(key, value) {
        try {
            sessionStorage.setItem(`academicguard_${key}`, JSON.stringify(value));
        } catch (error) {
            console.error('Error setting session data:', error);
        }
    }

    static getSessionData(key) {
        try {
            const data = sessionStorage.getItem(`academicguard_${key}`);
            return data ? JSON.parse(data) : null;
        } catch (error) {
            console.error('Error getting session data:', error);
            return null;
        }
    }

    static clearSessionData(key) {
        try {
            sessionStorage.removeItem(`academicguard_${key}`);
        } catch (error) {
            console.error('Error clearing session data:', error);
        }
    }

    static clearAllSessionData() {
        try {
            const keys = Object.keys(sessionStorage);
            keys.forEach(key => {
                if (key.startsWith('academicguard_')) {
                    sessionStorage.removeItem(key);
                }
            });
        } catch (error) {
            console.error('Error clearing all session data:', error);
        }
    }

    // Local storage management (for persistent data)
    static setLocalData(key, value) {
        try {
            localStorage.setItem(`academicguard_${key}`, JSON.stringify(value));
        } catch (error) {
            console.error('Error setting local data:', error);
        }
    }

    static getLocalData(key) {
        try {
            const data = localStorage.getItem(`academicguard_${key}`);
            return data ? JSON.parse(data) : null;
        } catch (error) {
            console.error('Error getting local data:', error);
            return null;
        }
    }

    static clearLocalData(key) {
        try {
            localStorage.removeItem(`academicguard_${key}`);
        } catch (error) {
            console.error('Error clearing local data:', error);
        }
    }

    // URL and navigation utilities
    static getReturnUrl() {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get('returnUrl') || this.getDefaultDashboardUrl();
    }

    static setReturnUrl(url) {
        const currentUrl = new URL(window.location);
        currentUrl.searchParams.set('returnUrl', url);
        window.history.replaceState({}, '', currentUrl);
    }

    static getDefaultDashboardUrl(role = null) {
        if (!role) {
            // Try to get role from session or local storage
            role = this.getSessionData('userRole') || this.getLocalData('userRole');
        }

        const dashboardUrls = {
            admin: '/pages/admin/dashboard.html',
            faculty: '/pages/faculty/dashboard.html',
            student: '/pages/student/dashboard.html'
        };

        return dashboardUrls[role] || '/pages/index.html';
    }

    // Error handling utilities
    static getFirebaseErrorMessage(errorCode) {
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
            'auth/invalid-credential': 'Invalid credentials. Please check your email and password.',
            'auth/user-token-expired': 'Your session has expired. Please sign in again.',
            'auth/requires-recent-login': 'This operation requires recent authentication. Please sign in again.',
            'auth/email-change-needs-verification': 'Email change requires verification. Check your inbox.',
            'auth/invalid-action-code': 'The action code is invalid or has expired.',
            'auth/expired-action-code': 'The action code has expired.',
            'auth/missing-android-pkg-name': 'An Android package name must be provided.',
            'auth/missing-continue-uri': 'A continue URL must be provided.',
            'auth/missing-ios-bundle-id': 'An iOS bundle ID must be provided.',
            'auth/invalid-continue-uri': 'The continue URL provided is invalid.',
            'auth/unauthorized-continue-uri': 'The domain of the continue URL is not whitelisted.'
        };

        return errorMessages[errorCode] || 'An unexpected error occurred. Please try again.';
    }

    // Form validation utilities
    static validateForm(formData, rules) {
        const errors = {};

        Object.keys(rules).forEach(field => {
            const value = formData[field];
            const rule = rules[field];

            if (rule.required && (!value || value.trim() === '')) {
                errors[field] = `${rule.label || field} is required`;
                return;
            }

            if (value && rule.type === 'email' && !this.isValidEmail(value)) {
                errors[field] = `${rule.label || field} must be a valid email address`;
                return;
            }

            if (value && rule.type === 'password') {
                const validation = this.validatePassword(value);
                if (!validation.isValid) {
                    errors[field] = validation.errors[0];
                    return;
                }
            }

            if (value && rule.minLength && value.length < rule.minLength) {
                errors[field] = `${rule.label || field} must be at least ${rule.minLength} characters long`;
                return;
            }

            if (value && rule.maxLength && value.length > rule.maxLength) {
                errors[field] = `${rule.label || field} must be no more than ${rule.maxLength} characters long`;
                return;
            }

            if (value && rule.pattern && !rule.pattern.test(value)) {
                errors[field] = rule.patternMessage || `${rule.label || field} format is invalid`;
                return;
            }
        });

        return {
            isValid: Object.keys(errors).length === 0,
            errors
        };
    }

    // UI utilities
    static showPasswordStrength(password, containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        const strength = this.calculatePasswordStrength(password);
        const colors = {
            weak: '#dc3545',
            medium: '#ffc107',
            strong: '#28a745'
        };

        container.innerHTML = `
            <div style="margin-top: 5px;">
                <div style="display: flex; gap: 2px; margin-bottom: 5px;">
                    <div style="flex: 1; height: 4px; background: ${strength === 'weak' ? colors.weak : '#e9ecef'}; border-radius: 2px;"></div>
                    <div style="flex: 1; height: 4px; background: ${strength === 'medium' || strength === 'strong' ? colors[strength] : '#e9ecef'}; border-radius: 2px;"></div>
                    <div style="flex: 1; height: 4px; background: ${strength === 'strong' ? colors.strong : '#e9ecef'}; border-radius: 2px;"></div>
                </div>
                <div style="font-size: 0.8rem; color: ${colors[strength]}; text-transform: capitalize;">
                    Password strength: ${strength}
                </div>
            </div>
        `;
    }

    // Debounce utility for search/input
    static debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    // Date formatting utilities
    static formatDate(date, options = {}) {
        const defaultOptions = {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        };

        return new Intl.DateTimeFormat('en-US', { ...defaultOptions, ...options }).format(date);
    }

    static timeAgo(date) {
        const now = new Date();
        const diffInSeconds = Math.floor((now - date) / 1000);

        const intervals = [
            { label: 'year', seconds: 31536000 },
            { label: 'month', seconds: 2592000 },
            { label: 'week', seconds: 604800 },
            { label: 'day', seconds: 86400 },
            { label: 'hour', seconds: 3600 },
            { label: 'minute', seconds: 60 }
        ];

        for (const interval of intervals) {
            const count = Math.floor(diffInSeconds / interval.seconds);
            if (count >= 1) {
                return `${count} ${interval.label}${count > 1 ? 's' : ''} ago`;
            }
        }

        return 'Just now';
    }

    // Device detection
    static isMobile() {
        return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    }

    static isTablet() {
        return /iPad|Android(?!.*Mobile)/i.test(navigator.userAgent);
    }

    // Network status
    static isOnline() {
        return navigator.onLine;
    }

    // Copy to clipboard
    static async copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (error) {
            console.error('Failed to copy to clipboard:', error);
            return false;
        }
    }
}

// Export for global access
window.AuthUtils = AuthUtils;