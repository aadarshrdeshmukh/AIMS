// AcademicGuard Firestore Query Optimization and Dashboard Data Retrieval
// Efficient queries with proper indexing strategies

class AcademicGuardQueries {
    constructor() {
        this.db = null;
        this.cache = new Map(); // Simple in-memory cache
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        this.init();
    }

    init() {
        if (typeof firebase === 'undefined' || !window.db) {
            setTimeout(() => this.init(), 100);
            return;
        }
        this.db = window.db;
        console.log('AcademicGuard Queries initialized');
    }

    // ==================== CACHING UTILITIES ====================

    getCacheKey(collection, params) {
        return `${collection}_${JSON.stringify(params)}`;
    }

    setCache(key, data) {
        this.cache.set(key, {
            data,
            timestamp: Date.now()
        });
    }

    getCache(key) {
        const cached = this.cache.get(key);
        if (cached && (Date.now() - cached.timestamp) < this.cacheTimeout) {
            return cached.data;
        }
        this.cache.delete(key);
        return null;
    }

    clearCache(pattern = null) {
        if (pattern) {
            for (const key of this.cache.keys()) {
                if (key.includes(pattern)) {
                    this.cache.delete(key);
                }
            }
        } else {
            this.cache.clear();
        }
    }

    // ==================== DASHBOARD QUERIES ====================

    // Admin Dashboard Data
    async getAdminDashboardData() {
        try {
            const cacheKey = 'admin_dashboard';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            const [
                totalUsers,
                totalCourses,
                pendingFlags,
                recentSubmissions,
                systemStats
            ] = await Promise.all([
                this.getTotalUsersByRole(),
                this.getTotalActiveCourses(),
                this.getPendingFlagsCount(),
                this.getRecentSubmissions(10),
                this.getSystemStatistics()
            ]);

            const dashboardData = {
                totalUsers,
                totalCourses,
                pendingFlags,
                recentSubmissions,
                systemStats,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, dashboardData);
            return dashboardData;
        } catch (error) {
            console.error('Error getting admin dashboard data:', error);
            throw error;
        }
    }

    // Faculty Dashboard Data
    async getFacultyDashboardData(facultyId) {
        try {
            const cacheKey = `faculty_dashboard_${facultyId}`;
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            const [
                courses,
                pendingFlags,
                recentSubmissions,
                pendingAppeals
            ] = await Promise.all([
                this.getCoursesForInstructor(facultyId),
                this.getPendingFlagsForInstructor(facultyId),
                this.getRecentSubmissionsForInstructor(facultyId, 10),
                this.getPendingAppealsForInstructor(facultyId)
            ]);

            const dashboardData = {
                courses,
                pendingFlags,
                recentSubmissions,
                pendingAppeals,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, dashboardData);
            return dashboardData;
        } catch (error) {
            console.error('Error getting faculty dashboard data:', error);
            throw error;
        }
    }

    // Student Dashboard Data
    async getStudentDashboardData(studentId) {
        try {
            const cacheKey = `student_dashboard_${studentId}`;
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            const [
                courses,
                submissions,
                flags,
                appeals,
                notifications
            ] = await Promise.all([
                this.getCoursesForStudent(studentId),
                this.getRecentSubmissionsForStudent(studentId, 10),
                this.getFlagsForStudent(studentId),
                this.getAppealsForStudent(studentId),
                this.getUnreadNotifications(studentId, 5)
            ]);

            const dashboardData = {
                courses,
                submissions,
                flags,
                appeals,
                notifications,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, dashboardData);
            return dashboardData;
        } catch (error) {
            console.error('Error getting student dashboard data:', error);
            throw error;
        }
    }

    // ==================== OPTIMIZED QUERIES ====================

    // Get total users by role (with aggregation)
    async getTotalUsersByRole() {
        try {
            const snapshot = await this.db.collection('users')
                .where('isActive', '==', true)
                .get();

            const counts = { admin: 0, faculty: 0, student: 0, total: 0 };
            snapshot.docs.forEach(doc => {
                const role = doc.data().role;
                if (counts.hasOwnProperty(role)) {
                    counts[role]++;
                }
                counts.total++;
            });

            return counts;
        } catch (error) {
            console.error('Error getting user counts:', error);
            throw error;
        }
    }

    // Get active courses count
    async getTotalActiveCourses() {
        try {
            const snapshot = await this.db.collection('courses')
                .where('isActive', '==', true)
                .get();
            
            return snapshot.size;
        } catch (error) {
            console.error('Error getting course count:', error);
            throw error;
        }
    }

    // Get pending flags count
    async getPendingFlagsCount() {
        try {
            const snapshot = await this.db.collection('flags')
                .where('status', '==', 'pending')
                .get();
            
            return snapshot.size;
        } catch (error) {
            console.error('Error getting pending flags count:', error);
            throw error;
        }
    }

    // Get recent submissions with pagination
    async getRecentSubmissions(limit = 20, startAfter = null) {
        try {
            let query = this.db.collection('submissions')
                .orderBy('submittedAt', 'desc')
                .limit(limit);

            if (startAfter) {
                query = query.startAfter(startAfter);
            }

            const snapshot = await query.get();
            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                _doc: doc // For pagination
            }));
        } catch (error) {
            console.error('Error getting recent submissions:', error);
            throw error;
        }
    }

    // Get courses for instructor with enrollment counts
    async getCoursesForInstructor(instructorId) {
        try {
            const snapshot = await this.db.collection('courses')
                .where('instructorId', '==', instructorId)
                .where('isActive', '==', true)
                .orderBy('createdAt', 'desc')
                .get();

            const courses = await Promise.all(
                snapshot.docs.map(async (doc) => {
                    const courseData = { id: doc.id, ...doc.data() };
                    
                    // Get assignment count for this course
                    const assignmentsSnapshot = await this.db.collection('assignments')
                        .where('courseId', '==', doc.id)
                        .where('isActive', '==', true)
                        .get();
                    
                    courseData.assignmentCount = assignmentsSnapshot.size;
                    courseData.enrollmentCount = courseData.enrolledStudents?.length || 0;
                    
                    return courseData;
                })
            );

            return courses;
        } catch (error) {
            console.error('Error getting courses for instructor:', error);
            throw error;
        }
    }

    // Get pending flags for instructor
    async getPendingFlagsForInstructor(instructorId) {
        try {
            // First get instructor's courses
            const coursesSnapshot = await this.db.collection('courses')
                .where('instructorId', '==', instructorId)
                .get();

            const courseIds = coursesSnapshot.docs.map(doc => doc.id);
            
            if (courseIds.length === 0) return [];

            // Get flags for these courses (Firestore 'in' query limited to 10 items)
            const flagPromises = courseIds.map(courseId =>
                this.db.collection('flags')
                    .where('courseId', '==', courseId)
                    .where('status', '==', 'pending')
                    .orderBy('createdAt', 'desc')
                    .get()
            );

            const flagSnapshots = await Promise.all(flagPromises);
            const flags = [];
            
            flagSnapshots.forEach(snapshot => {
                snapshot.docs.forEach(doc => {
                    flags.push({ id: doc.id, ...doc.data() });
                });
            });

            // Sort by creation date
            return flags.sort((a, b) => b.createdAt?.toDate() - a.createdAt?.toDate());
        } catch (error) {
            console.error('Error getting pending flags for instructor:', error);
            throw error;
        }
    }

    // Get recent submissions for instructor
    async getRecentSubmissionsForInstructor(instructorId, limit = 10) {
        try {
            const coursesSnapshot = await this.db.collection('courses')
                .where('instructorId', '==', instructorId)
                .get();

            const courseIds = coursesSnapshot.docs.map(doc => doc.id);
            
            if (courseIds.length === 0) return [];

            const submissionPromises = courseIds.map(courseId =>
                this.db.collection('submissions')
                    .where('courseId', '==', courseId)
                    .orderBy('submittedAt', 'desc')
                    .limit(Math.ceil(limit / courseIds.length))
                    .get()
            );

            const submissionSnapshots = await Promise.all(submissionPromises);
            const submissions = [];
            
            submissionSnapshots.forEach(snapshot => {
                snapshot.docs.forEach(doc => {
                    submissions.push({ id: doc.id, ...doc.data() });
                });
            });

            return submissions
                .sort((a, b) => b.submittedAt?.toDate() - a.submittedAt?.toDate())
                .slice(0, limit);
        } catch (error) {
            console.error('Error getting recent submissions for instructor:', error);
            throw error;
        }
    }

    // Get courses for student
    async getCoursesForStudent(studentId) {
        try {
            const snapshot = await this.db.collection('courses')
                .where('enrolledStudents', 'array-contains', studentId)
                .where('isActive', '==', true)
                .orderBy('createdAt', 'desc')
                .get();

            const courses = await Promise.all(
                snapshot.docs.map(async (doc) => {
                    const courseData = { id: doc.id, ...doc.data() };
                    
                    // Get upcoming assignments
                    const now = new Date();
                    const assignmentsSnapshot = await this.db.collection('assignments')
                        .where('courseId', '==', doc.id)
                        .where('isActive', '==', true)
                        .where('dueDate', '>', now)
                        .orderBy('dueDate', 'asc')
                        .limit(3)
                        .get();
                    
                    courseData.upcomingAssignments = assignmentsSnapshot.docs.map(assignDoc => ({
                        id: assignDoc.id,
                        ...assignDoc.data()
                    }));
                    
                    return courseData;
                })
            );

            return courses;
        } catch (error) {
            console.error('Error getting courses for student:', error);
            throw error;
        }
    }

    // Get recent submissions for student
    async getRecentSubmissionsForStudent(studentId, limit = 10) {
        try {
            const snapshot = await this.db.collection('submissions')
                .where('studentId', '==', studentId)
                .orderBy('submittedAt', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error('Error getting recent submissions for student:', error);
            throw error;
        }
    }

    // Get flags for student
    async getFlagsForStudent(studentId) {
        try {
            const snapshot = await this.db.collection('flags')
                .where('studentId', '==', studentId)
                .orderBy('createdAt', 'desc')
                .get();

            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error('Error getting flags for student:', error);
            throw error;
        }
    }

    // Get appeals for student
    async getAppealsForStudent(studentId) {
        try {
            const snapshot = await this.db.collection('appeals')
                .where('studentId', '==', studentId)
                .orderBy('createdAt', 'desc')
                .get();

            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error('Error getting appeals for student:', error);
            throw error;
        }
    }

    // Get unread notifications
    async getUnreadNotifications(userId, limit = 10) {
        try {
            const snapshot = await this.db.collection('notifications')
                .where('recipientId', '==', userId)
                .where('isRead', '==', false)
                .orderBy('createdAt', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error('Error getting unread notifications:', error);
            throw error;
        }
    }

    // Get pending appeals for instructor
    async getPendingAppealsForInstructor(instructorId) {
        try {
            // This would require a more complex query or denormalization
            // For now, get all pending appeals and filter client-side
            const snapshot = await this.db.collection('appeals')
                .where('status', '==', 'submitted')
                .orderBy('createdAt', 'desc')
                .get();

            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error('Error getting pending appeals for instructor:', error);
            throw error;
        }
    }

    // Get system statistics
    async getSystemStatistics() {
        try {
            const [
                totalSubmissions,
                totalFlags,
                totalAppeals,
                flagsByType
            ] = await Promise.all([
                this.getTotalSubmissions(),
                this.getTotalFlags(),
                this.getTotalAppeals(),
                this.getFlagsByType()
            ]);

            return {
                totalSubmissions,
                totalFlags,
                totalAppeals,
                flagsByType,
                flagRate: totalSubmissions > 0 ? (totalFlags / totalSubmissions * 100).toFixed(2) : 0
            };
        } catch (error) {
            console.error('Error getting system statistics:', error);
            throw error;
        }
    }

    async getTotalSubmissions() {
        const snapshot = await this.db.collection('submissions').get();
        return snapshot.size;
    }

    async getTotalFlags() {
        const snapshot = await this.db.collection('flags').get();
        return snapshot.size;
    }

    async getTotalAppeals() {
        const snapshot = await this.db.collection('appeals').get();
        return snapshot.size;
    }

    async getFlagsByType() {
        const snapshot = await this.db.collection('flags').get();
        const counts = {};
        
        snapshot.docs.forEach(doc => {
            const type = doc.data().flagType;
            counts[type] = (counts[type] || 0) + 1;
        });
        
        return counts;
    }

    // ==================== SEARCH QUERIES ====================

    // Search users
    async searchUsers(searchTerm, role = null, limit = 20) {
        try {
            // For demo purposes, get current user's profile first to check permissions
            const currentUser = firebase.auth().currentUser;
            if (!currentUser) {
                throw new Error('User not authenticated');
            }

            // Get current user's profile to check role
            const userProfile = await this.db.collection('users').doc(currentUser.uid).get();
            if (!userProfile.exists) {
                throw new Error('User profile not found');
            }

            const currentUserRole = userProfile.data().role;

            // Only admins and faculty can search other users
            if (currentUserRole !== 'admin' && currentUserRole !== 'faculty') {
                throw new Error('Insufficient permissions to search users');
            }

            let query = this.db.collection('users');

            // Admins can see all users, faculty can see students
            if (currentUserRole === 'faculty') {
                query = query.where('role', '==', 'student');
            }

            if (role && currentUserRole === 'admin') {
                query = query.where('role', '==', role);
            }

            const snapshot = await query.limit(limit * 2).get(); // Get more for client-side filtering
            
            const users = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(user => 
                    user.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    user.email?.toLowerCase().includes(searchTerm.toLowerCase())
                )
                .slice(0, limit);

            return users;
        } catch (error) {
            console.error('Error searching users:', error);
            throw error;
        }
    }

    // Search courses
    async searchCourses(searchTerm, limit = 20) {
        try {
            const currentUser = firebase.auth().currentUser;
            if (!currentUser) {
                throw new Error('User not authenticated');
            }

            // Get current user's profile to check role
            const userProfile = await this.db.collection('users').doc(currentUser.uid).get();
            if (!userProfile.exists) {
                throw new Error('User profile not found');
            }

            const currentUserRole = userProfile.data().role;
            let query = this.db.collection('courses');

            // Role-based course access
            if (currentUserRole === 'admin') {
                // Admins can see all courses
                query = query.where('isActive', '==', true);
            } else if (currentUserRole === 'faculty') {
                // Faculty can see their own courses
                query = query.where('instructorId', '==', currentUser.uid);
            } else if (currentUserRole === 'student') {
                // Students can see courses they're enrolled in
                query = query.where('enrolledStudents', 'array-contains', currentUser.uid);
            }

            const snapshot = await query.limit(limit * 2).get();
            
            const courses = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(course => 
                    course.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    course.code?.toLowerCase().includes(searchTerm.toLowerCase())
                )
                .slice(0, limit);

            return courses;
        } catch (error) {
            console.error('Error searching courses:', error);
            throw error;
        }
    }

    // ==================== ANALYTICS QUERIES ====================

    // Get submission trends
    async getSubmissionTrends(days = 30) {
        try {
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - days);

            const snapshot = await this.db.collection('submissions')
                .where('submittedAt', '>', startDate)
                .orderBy('submittedAt', 'asc')
                .get();

            const trends = {};
            snapshot.docs.forEach(doc => {
                const date = doc.data().submittedAt.toDate().toDateString();
                trends[date] = (trends[date] || 0) + 1;
            });

            return trends;
        } catch (error) {
            console.error('Error getting submission trends:', error);
            throw error;
        }
    }

    // Get flag resolution rates
    async getFlagResolutionRates() {
        try {
            const snapshot = await this.db.collection('flags').get();
            const stats = {
                total: 0,
                pending: 0,
                resolved: 0,
                dismissed: 0
            };

            snapshot.docs.forEach(doc => {
                const status = doc.data().status;
                stats.total++;
                stats[status] = (stats[status] || 0) + 1;
            });

            return {
                ...stats,
                resolutionRate: stats.total > 0 ? ((stats.resolved + stats.dismissed) / stats.total * 100).toFixed(2) : 0
            };
        } catch (error) {
            console.error('Error getting flag resolution rates:', error);
            throw error;
        }
    }
}

// Initialize the query system
const academicGuardQueries = new AcademicGuardQueries();

// Export for global access
window.academicGuardQueries = academicGuardQueries;
window.getAdminDashboardData = () => academicGuardQueries.getAdminDashboardData();
window.getFacultyDashboardData = (facultyId) => academicGuardQueries.getFacultyDashboardData(facultyId);
window.getStudentDashboardData = (studentId) => academicGuardQueries.getStudentDashboardData(studentId);
window.searchUsers = (term, role, limit) => academicGuardQueries.searchUsers(term, role, limit);
window.searchCourses = (term, limit) => academicGuardQueries.searchCourses(term, limit);

console.log('AcademicGuard Queries loaded');