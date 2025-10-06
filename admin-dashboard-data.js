// Admin Dashboard Dynamic Data Fetcher
// Fetches real-time data from Firestore for the admin dashboard

class AdminDashboardData {
    constructor() {
        this.db = null;
        this.cache = new Map();
        this.cacheTimeout = 2 * 60 * 1000; // 2 minutes
        this.listeners = new Map();
        this.init();
    }

    init() {
        if (typeof firebase === 'undefined' || !window.db) {
            setTimeout(() => this.init(), 100);
            return;
        }
        this.db = window.db;
        console.log('Admin Dashboard Data initialized');
    }

    // Cache utilities
    getCacheKey(key) {
        return `admin_dashboard_${key}`;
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

    // Get dashboard statistics
    async getDashboardStats() {
        try {
            const cacheKey = 'stats';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching dashboard statistics...');

            const [
                usersSnapshot,
                coursesSnapshot,
                submissionsSnapshot,
                flagsSnapshot,
                appealsSnapshot
            ] = await Promise.all([
                this.db.collection('users').get(),
                this.db.collection('courses').where('isActive', '==', true).get(),
                this.db.collection('submissions').get(),
                this.db.collection('flags').get(),
                this.db.collection('appeals').get()
            ]);

            // Count users by role
            const userCounts = { admin: 0, faculty: 0, student: 0, total: 0 };
            usersSnapshot.docs.forEach(doc => {
                const role = doc.data().role;
                if (userCounts.hasOwnProperty(role)) {
                    userCounts[role]++;
                }
                userCounts.total++;
            });

            // Count flags by status
            const flagCounts = { pending: 0, resolved: 0, total: 0 };
            flagsSnapshot.docs.forEach(doc => {
                const status = doc.data().status;
                if (status === 'pending') flagCounts.pending++;
                if (status === 'resolved') flagCounts.resolved++;
                flagCounts.total++;
            });

            // Count appeals by status
            const appealCounts = { submitted: 0, under_review: 0, total: 0 };
            appealsSnapshot.docs.forEach(doc => {
                const status = doc.data().status;
                if (status === 'submitted') appealCounts.submitted++;
                if (status === 'under_review') appealCounts.under_review++;
                appealCounts.total++;
            });

            const stats = {
                totalSubmissions: submissionsSnapshot.size,
                totalCourses: coursesSnapshot.size,
                totalUsers: userCounts.total,
                usersByRole: userCounts,
                flaggedSubmissions: flagCounts.total,
                pendingFlags: flagCounts.pending,
                resolvedFlags: flagCounts.resolved,
                activeAppeals: appealCounts.submitted + appealCounts.under_review,
                totalAppeals: appealCounts.total,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, stats);
            return stats;
        } catch (error) {
            console.error('Error fetching dashboard stats:', error);
            throw error;
        }
    }

    // Get recent flags for the table
    async getRecentFlags(limit = 10) {
        try {
            const cacheKey = 'recent_flags';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching recent flags...');

            const snapshot = await this.db.collection('flags')
                .orderBy('createdAt', 'desc')
                .limit(limit)
                .get();

            const flags = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                createdAt: doc.data().createdAt?.toDate?.() || new Date()
            }));

            this.setCache(cacheKey, flags);
            return flags;
        } catch (error) {
            console.error('Error fetching recent flags:', error);
            throw error;
        }
    }

    // Get recent activity
    async getRecentActivity(limit = 10) {
        try {
            const cacheKey = 'recent_activity';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching recent activity...');

            const snapshot = await this.db.collection('activity_log')
                .orderBy('createdAt', 'desc')
                .limit(limit)
                .get();

            const activities = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                createdAt: doc.data().createdAt?.toDate?.() || new Date()
            }));

            this.setCache(cacheKey, activities);
            return activities;
        } catch (error) {
            console.error('Error fetching recent activity:', error);
            throw error;
        }
    }

    // Get submission trends for chart
    async getSubmissionTrends(days = 30) {
        try {
            const cacheKey = `submission_trends_${days}`;
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching submission trends...');

            const startDate = new Date();
            startDate.setDate(startDate.getDate() - days);

            const snapshot = await this.db.collection('submissions')
                .where('submittedAt', '>', firebase.firestore.Timestamp.fromDate(startDate))
                .orderBy('submittedAt', 'asc')
                .get();

            const trends = {};
            const labels = [];
            const data = [];

            // Initialize all days with 0
            for (let i = days - 1; i >= 0; i--) {
                const date = new Date();
                date.setDate(date.getDate() - i);
                const dateStr = date.toISOString().split('T')[0];
                trends[dateStr] = 0;
                labels.push(date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
            }

            // Count submissions by date
            snapshot.docs.forEach(doc => {
                const submissionDate = doc.data().submittedAt?.toDate?.() || new Date();
                const dateStr = submissionDate.toISOString().split('T')[0];
                if (trends.hasOwnProperty(dateStr)) {
                    trends[dateStr]++;
                }
            });

            // Convert to array for chart
            Object.keys(trends).forEach(date => {
                data.push(trends[date]);
            });

            const chartData = { labels, data, trends };
            this.setCache(cacheKey, chartData);
            return chartData;
        } catch (error) {
            console.error('Error fetching submission trends:', error);
            throw error;
        }
    }

    // Get all dashboard data at once
    async getAllDashboardData() {
        try {
            console.log('Fetching all dashboard data...');

            const [stats, flags, activity, trends] = await Promise.all([
                this.getDashboardStats(),
                this.getRecentFlags(),
                this.getRecentActivity(),
                this.getSubmissionTrends()
            ]);

            return {
                stats,
                flags,
                activity,
                trends,
                lastUpdated: new Date().toISOString()
            };
        } catch (error) {
            console.error('Error fetching all dashboard data:', error);
            throw error;
        }
    }

    // Real-time listeners
    listenToFlags(callback) {
        const listenerId = 'flags_listener';
        
        if (this.listeners.has(listenerId)) {
            this.listeners.get(listenerId)();
        }

        const unsubscribe = this.db.collection('flags')
            .orderBy('createdAt', 'desc')
            .limit(10)
            .onSnapshot(
                (snapshot) => {
                    const flags = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data(),
                        createdAt: doc.data().createdAt?.toDate?.() || new Date()
                    }));
                    
                    // Update cache
                    this.setCache('recent_flags', flags);
                    callback(flags);
                },
                (error) => {
                    console.error('Flags listener error:', error);
                }
            );

        this.listeners.set(listenerId, unsubscribe);
        return unsubscribe;
    }

    listenToActivity(callback) {
        const listenerId = 'activity_listener';
        
        if (this.listeners.has(listenerId)) {
            this.listeners.get(listenerId)();
        }

        const unsubscribe = this.db.collection('activity_log')
            .orderBy('createdAt', 'desc')
            .limit(10)
            .onSnapshot(
                (snapshot) => {
                    const activities = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data(),
                        createdAt: doc.data().createdAt?.toDate?.() || new Date()
                    }));
                    
                    // Update cache
                    this.setCache('recent_activity', activities);
                    callback(activities);
                },
                (error) => {
                    console.error('Activity listener error:', error);
                }
            );

        this.listeners.set(listenerId, unsubscribe);
        return unsubscribe;
    }

    // Utility functions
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

    getStatusBadgeClass(status) {
        const statusClasses = {
            'pending': 'status-pending',
            'flagged': 'status-flagged',
            'resolved': 'status-resolved',
            'dismissed': 'status-resolved',
            'submitted': 'status-pending',
            'under_review': 'status-pending'
        };
        return statusClasses[status] || 'status-pending';
    }

    getActivityIcon(type) {
        const icons = {
            'flag_created': '📄',
            'case_resolved': '✅',
            'appeal_created': '📝',
            'report_generated': '📊',
            'user_created': '👤',
            'course_created': '📚'
        };
        return icons[type] || '📄';
    }

    getActivityIconColor(type) {
        const colors = {
            'flag_created': 'rgba(74, 144, 226, 0.15); color: #4a90e2',
            'case_resolved': 'rgba(40, 167, 69, 0.15); color: #28a745',
            'appeal_created': 'rgba(255, 193, 7, 0.15); color: #ffc107',
            'report_generated': 'rgba(220, 53, 69, 0.15); color: #dc3545',
            'user_created': 'rgba(111, 66, 193, 0.15); color: #6f42c1',
            'course_created': 'rgba(0, 198, 255, 0.15); color: #00c6ff'
        };
        return colors[type] || 'rgba(74, 144, 226, 0.15); color: #4a90e2';
    }

    // Clean up listeners
    cleanup() {
        this.listeners.forEach(unsubscribe => unsubscribe());
        this.listeners.clear();
        this.cache.clear();
    }
}

// Initialize and export
const adminDashboardData = new AdminDashboardData();
window.adminDashboardData = adminDashboardData;

console.log('Admin Dashboard Data script loaded');