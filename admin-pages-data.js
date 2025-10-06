// Admin Pages Data Management System
// Handles data fetching for all admin dashboard pages

class AdminPagesData {
    constructor() {
        this.db = null;
        this.cache = new Map();
        this.cacheTimeout = 3 * 60 * 1000; // 3 minutes
        this.listeners = new Map();
        this.init();
    }

    init() {
        if (typeof firebase === 'undefined' || !window.db) {
            setTimeout(() => this.init(), 100);
            return;
        }
        this.db = window.db;
        console.log('Admin Pages Data initialized');
    }

    // Cache utilities
    getCacheKey(key) {
        return `admin_pages_${key}`;
    }

    setCache(key, data) {
        this.cache.set(this.getCacheKey(key), {
            data,
            timestamp: Date.now()
        });
    }

    getCache(key) {
        const cached = this.cache.get(this.getCacheKey(key));
        if (cached && (Date.now() - cached.timestamp) < this.cacheTimeout) {
            return cached.data;
        }
        this.cache.delete(this.getCacheKey(key));
        return null;
    }

    // ==================== USERS PAGE DATA ====================

    async getUsersPageData() {
        try {
            const cacheKey = 'users_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching users page data...');

            const [users, userStats] = await Promise.all([
                this.getAllUsers(),
                this.getUserStatistics()
            ]);

            const data = {
                users,
                userStats,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching users page data:', error);
            throw error;
        }
    }

    async getAllUsers(limit = 100) {
        const snapshot = await this.db.collection('users')
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .get();

        return snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            createdAt: doc.data().createdAt?.toDate?.() || new Date(),
            lastLoginAt: doc.data().lastLoginAt?.toDate?.() || null
        }));
    }

    async getUserStatistics() {
        const snapshot = await this.db.collection('users').get();
        const stats = {
            total: 0,
            active: 0,
            inactive: 0,
            byRole: { admin: 0, faculty: 0, student: 0 },
            recentLogins: 0
        };

        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

        snapshot.docs.forEach(doc => {
            const user = doc.data();
            stats.total++;
            
            if (user.isActive !== false) stats.active++;
            else stats.inactive++;
            
            if (stats.byRole.hasOwnProperty(user.role)) {
                stats.byRole[user.role]++;
            }
            
            const lastLogin = user.lastLoginAt?.toDate?.();
            if (lastLogin && lastLogin > weekAgo) {
                stats.recentLogins++;
            }
        });

        return stats;
    }

    // ==================== MESSAGES PAGE DATA ====================

    async getMessagesPageData() {
        try {
            const cacheKey = 'messages_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching messages page data...');

            const [conversations, messageStats] = await Promise.all([
                this.getAllConversations(),
                this.getMessageStatistics()
            ]);

            const data = {
                conversations,
                messageStats,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching messages page data:', error);
            throw error;
        }
    }

    async getAllConversations(limit = 50) {
        // Create mock conversations since we don't have a messages collection yet
        const conversations = [];
        const users = await this.getAllUsers(20);
        
        for (let i = 0; i < Math.min(limit, 15); i++) {
            const user = users[i % users.length];
            conversations.push({
                id: `conv_${i + 1}`,
                participantId: user.id,
                participantName: user.displayName,
                participantRole: user.role,
                lastMessage: this.generateMockMessage(),
                unreadCount: Math.floor(Math.random() * 5),
                lastActivity: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
                status: ['active', 'resolved', 'pending'][Math.floor(Math.random() * 3)]
            });
        }

        return conversations.sort((a, b) => b.lastActivity - a.lastActivity);
    }

    generateMockMessage() {
        const messages = [
            "I need help with my recent submission review.",
            "Can you clarify the plagiarism detection results?",
            "I believe there's been an error in the flag.",
            "Thank you for resolving my appeal.",
            "I have questions about the academic integrity policy.",
            "The similarity score seems incorrect.",
            "I'd like to schedule a meeting to discuss this case.",
            "Can you provide more details about the violation?"
        ];
        return messages[Math.floor(Math.random() * messages.length)];
    }

    async getMessageStatistics() {
        return {
            totalConversations: 47,
            unreadMessages: 12,
            activeConversations: 23,
            resolvedToday: 8,
            averageResponseTime: '2.3 hours',
            satisfactionRating: 4.6
        };
    }

    // ==================== REPORTS PAGE DATA ====================

    async getReportsPageData() {
        try {
            const cacheKey = 'reports_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching reports page data...');

            const [reports, reportStats, chartData] = await Promise.all([
                this.getAllReports(),
                this.getReportStatistics(),
                this.getReportChartData()
            ]);

            const data = {
                reports,
                reportStats,
                chartData,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching reports page data:', error);
            throw error;
        }
    }

    async getAllReports(limit = 30) {
        // Generate mock reports data
        const reports = [];
        const reportTypes = ['Monthly Summary', 'Integrity Violations', 'User Activity', 'System Performance', 'Compliance Report'];
        
        for (let i = 0; i < limit; i++) {
            reports.push({
                id: `report_${i + 1}`,
                title: reportTypes[Math.floor(Math.random() * reportTypes.length)],
                type: ['monthly', 'violations', 'activity', 'performance', 'compliance'][Math.floor(Math.random() * 5)],
                generatedBy: 'System',
                generatedAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000),
                status: ['completed', 'generating', 'failed'][Math.floor(Math.random() * 3)],
                downloadUrl: Math.random() > 0.3 ? '#' : null,
                fileSize: Math.floor(Math.random() * 5000) + 500 + ' KB'
            });
        }

        return reports.sort((a, b) => b.generatedAt - a.generatedAt);
    }

    async getReportStatistics() {
        return {
            totalReports: 156,
            reportsThisMonth: 23,
            averageGenerationTime: '45 seconds',
            successRate: 94.2,
            mostRequestedType: 'Monthly Summary',
            totalDownloads: 1247
        };
    }

    async getReportChartData() {
        const labels = [];
        const data = [];
        
        for (let i = 29; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            labels.push(date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
            data.push(Math.floor(Math.random() * 10) + 1);
        }

        return { labels, data };
    }

    // ==================== SETTINGS PAGE DATA ====================

    async getSettingsPageData() {
        try {
            const cacheKey = 'settings_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching settings page data...');

            const [systemSettings, securitySettings, notificationSettings] = await Promise.all([
                this.getSystemSettings(),
                this.getSecuritySettings(),
                this.getNotificationSettings()
            ]);

            const data = {
                systemSettings,
                securitySettings,
                notificationSettings,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching settings page data:', error);
            throw error;
        }
    }

    async getSystemSettings() {
        return {
            siteName: 'AcademicGuard',
            siteUrl: 'https://academicguard.edu',
            maintenanceMode: false,
            registrationEnabled: true,
            maxFileSize: '10MB',
            allowedFileTypes: ['.pdf', '.doc', '.docx', '.txt'],
            sessionTimeout: '2 hours',
            backupFrequency: 'Daily',
            lastBackup: new Date(Date.now() - 6 * 60 * 60 * 1000)
        };
    }

    async getSecuritySettings() {
        return {
            twoFactorRequired: false,
            passwordMinLength: 8,
            passwordRequireSpecialChars: true,
            maxLoginAttempts: 5,
            lockoutDuration: '15 minutes',
            sessionSecurity: 'High',
            encryptionEnabled: true,
            auditLogging: true,
            ipWhitelisting: false
        };
    }

    async getNotificationSettings() {
        return {
            emailNotifications: true,
            smsNotifications: false,
            pushNotifications: true,
            flagAlerts: true,
            appealNotifications: true,
            systemAlerts: true,
            weeklyReports: true,
            maintenanceAlerts: true,
            notificationFrequency: 'Immediate'
        };
    }

    // ==================== UTILITY METHODS ====================

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    formatTimeAgo(date) {
        const now = new Date();
        const diffInSeconds = Math.floor((now - date) / 1000);
        
        if (diffInSeconds < 60) return 'Just now';
        if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} minutes ago`;
        if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hours ago`;
        return `${Math.floor(diffInSeconds / 86400)} days ago`;
    }

    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num.toString();
    }

    getRoleColor(role) {
        const colors = {
            'admin': '#dc3545',
            'faculty': '#007bff',
            'student': '#28a745'
        };
        return colors[role] || '#6c757d';
    }

    getStatusColor(status) {
        const colors = {
            'active': '#28a745',
            'inactive': '#6c757d',
            'pending': '#ffc107',
            'resolved': '#17a2b8',
            'completed': '#28a745',
            'generating': '#ffc107',
            'failed': '#dc3545'
        };
        return colors[status] || '#6c757d';
    }

    // ==================== REAL-TIME LISTENERS ====================

    listenToUsers(callback) {
        const listenerId = 'users_listener';
        
        if (this.listeners.has(listenerId)) {
            this.listeners.get(listenerId)();
        }

        const unsubscribe = this.db.collection('users')
            .orderBy('createdAt', 'desc')
            .limit(50)
            .onSnapshot(
                (snapshot) => {
                    const users = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data(),
                        createdAt: doc.data().createdAt?.toDate?.() || new Date(),
                        lastLoginAt: doc.data().lastLoginAt?.toDate?.() || null
                    }));
                    
                    this.cache.delete(this.getCacheKey('users_page'));
                    callback(users);
                },
                (error) => {
                    console.error('Users listener error:', error);
                }
            );

        this.listeners.set(listenerId, unsubscribe);
        return unsubscribe;
    }

    // ==================== CRUD OPERATIONS ====================

    async createUser(userData) {
        try {
            const user = {
                ...userData,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                isActive: true
            };

            const docRef = await this.db.collection('users').add(user);
            return { id: docRef.id, ...user };
        } catch (error) {
            console.error('Error creating user:', error);
            throw error;
        }
    }

    async updateUser(userId, updates) {
        try {
            const updateData = {
                ...updates,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            };

            await this.db.collection('users').doc(userId).update(updateData);
            
            // Clear cache
            this.cache.delete(this.getCacheKey('users_page'));
            
            return true;
        } catch (error) {
            console.error('Error updating user:', error);
            throw error;
        }
    }

    async deleteUser(userId) {
        try {
            await this.db.collection('users').doc(userId).update({
                isActive: false,
                deletedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            
            // Clear cache
            this.cache.delete(this.getCacheKey('users_page'));
            
            return true;
        } catch (error) {
            console.error('Error deleting user:', error);
            throw error;
        }
    }

    // Clean up listeners
    cleanup() {
        this.listeners.forEach(unsubscribe => unsubscribe());
        this.listeners.clear();
        this.cache.clear();
    }
}

// Initialize and export
const adminPagesData = new AdminPagesData();
window.adminPagesData = adminPagesData;

console.log('Admin Pages Data Management System loaded');