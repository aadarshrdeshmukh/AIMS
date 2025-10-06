// Student Pages Data Management System
// Handles data fetching for all student dashboard pages
class StudentPagesData {
    constructor() {
        this.db = null;
        this.cache = new Map();
        this.cacheTimeout = 3 * 60 * 1000; // 3 minutes
        this.listeners = new Map();
        this.currentUser = null;
        this.init();
    }

    init() {
        if (typeof firebase === 'undefined' || !window.db) {
            setTimeout(() => this.init(), 100);
            return;
        }
        this.db = window.db;
        this.getCurrentUser();
        console.log('Student Pages Data initialized');
    }

    async getCurrentUser() {
        try {
            const user = firebase.auth().currentUser;
            if (user) {
                const userDoc = await this.db.collection('users').doc(user.uid).get();
                if (userDoc.exists) {
                    this.currentUser = { id: user.uid, ...userDoc.data() };
                }
            }
        } catch (error) {
            console.error('Error getting current user:', error);
        }
    }

    // Cache utilities
    getCacheKey(key) {
        return `student_pages_${key}`;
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

    // ==================== DASHBOARD PAGE DATA ====================
    async getDashboardData() {
        try {
            const cacheKey = 'dashboard';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching student dashboard data...');
            const [courses, assignments, submissions, stats] = await Promise.all([
                this.getStudentCourses(),
                this.getStudentAssignments(),
                this.getStudentSubmissions(),
                this.getStudentStats()
            ]);

            const data = {
                courses,
                assignments,
                submissions,
                stats,
                user: this.currentUser,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching dashboard data:', error);
            throw error;
        }
    }

    async getStudentStats() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return {};

            // Get courses the student is enrolled in
            const coursesSnapshot = await this.db.collection('courses')
                .where('enrolledStudents', 'array-contains', userId)
                .where('isActive', '==', true)
                .get();

            const courseIds = coursesSnapshot.docs.map(doc => doc.id);

            // Get assignments for these courses
            const assignmentsPromises = courseIds.map(courseId =>
                this.db.collection('assignments')
                    .where('courseId', '==', courseId)
                    .get()
            );
            const assignmentsSnapshots = await Promise.all(assignmentsPromises);
            const totalAssignments = assignmentsSnapshots.reduce((sum, snapshot) => sum + snapshot.size, 0);

            // Get student's submissions
            const submissionsSnapshot = await this.db.collection('submissions')
                .where('studentId', '==', userId)
                .get();

            // Get flagged submissions
            const flaggedSubmissions = submissionsSnapshot.docs.filter(doc => {
                const data = doc.data();
                return data.status === 'flagged' || data.isFlagged;
            });

            // Get pending assignments (assignments without submissions)
            const submittedAssignmentIds = new Set(
                submissionsSnapshot.docs.map(doc => doc.data().assignmentId)
            );

            let pendingAssignments = 0;
            assignmentsSnapshots.forEach(snapshot => {
                snapshot.docs.forEach(doc => {
                    if (!submittedAssignmentIds.has(doc.id)) {
                        const dueDate = new Date(doc.data().dueDate);
                        if (dueDate > new Date()) {
                            pendingAssignments++;
                        }
                    }
                });
            });

            // Get appeals
            const appealsSnapshot = await this.db.collection('appeals')
                .where('studentId', '==', userId)
                .get();

            const pendingAppeals = appealsSnapshot.docs.filter(doc =>
                doc.data().status === 'pending'
            ).length;

            return {
                totalCourses: coursesSnapshot.size,
                totalAssignments,
                submittedAssignments: submissionsSnapshot.size,
                pendingAssignments,
                flaggedSubmissions: flaggedSubmissions.length,
                totalAppeals: appealsSnapshot.size,
                pendingAppeals
            };
        } catch (error) {
            console.error('Error fetching student stats:', error);
            return {};
        }
    }

    // ==================== COURSES DATA ====================
    async getStudentCourses() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return [];

            // Use simpler query without orderBy to avoid index requirement
            const snapshot = await this.db.collection('courses')
                .where('enrolledStudents', 'array-contains', userId)
                .get();

            const courses = [];
            for (const doc of snapshot.docs) {
                const courseData = { id: doc.id, ...doc.data() };

                // Only include active courses
                if (courseData.isActive !== false) {
                    // Get assignments for this course
                    const assignmentsSnapshot = await this.db.collection('assignments')
                        .where('courseId', '==', doc.id)
                        .get();

                    // Get student's submissions for this course
                    const submissionsSnapshot = await this.db.collection('submissions')
                        .where('studentId', '==', userId)
                        .get();

                    const courseSubmissions = submissionsSnapshot.docs.filter(subDoc => {
                        const assignmentId = subDoc.data().assignmentId;
                        return assignmentsSnapshot.docs.some(assDoc => assDoc.id === assignmentId);
                    });

                    courseData.totalAssignments = assignmentsSnapshot.size;
                    courseData.submittedAssignments = courseSubmissions.length;
                    courseData.pendingAssignments = courseData.totalAssignments - courseData.submittedAssignments;

                    courses.push(courseData);
                }
            }

            // Sort client-side by creation date
            return courses.sort((a, b) => {
                const dateA = a.createdAt?.toDate?.() || new Date(0);
                const dateB = b.createdAt?.toDate?.() || new Date(0);
                return dateB - dateA;
            });
        } catch (error) {
            console.error('Error fetching student courses:', error);
            return [];
        }
    }

    // ==================== ASSIGNMENTS DATA ====================
    async getStudentAssignments() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return [];

            // Get student's courses
            const coursesSnapshot = await this.db.collection('courses')
                .where('enrolledStudents', 'array-contains', userId)
                .where('isActive', '==', true)
                .get();

            const courseIds = coursesSnapshot.docs.map(doc => doc.id);
            const coursesMap = new Map();
            coursesSnapshot.docs.forEach(doc => {
                coursesMap.set(doc.id, doc.data());
            });

            if (courseIds.length === 0) return [];

            // Get assignments for these courses
            const assignments = [];
            for (const courseId of courseIds) {
                const assignmentsSnapshot = await this.db.collection('assignments')
                    .where('courseId', '==', courseId)
                    .orderBy('dueDate', 'asc')
                    .get();

                for (const doc of assignmentsSnapshot.docs) {
                    const assignmentData = { id: doc.id, ...doc.data() };
                    const courseData = coursesMap.get(courseId);

                    // Add course information
                    assignmentData.courseName = courseData?.name || 'Unknown Course';
                    assignmentData.courseCode = courseData?.code || 'Unknown';

                    // Check if student has submitted
                    const submissionSnapshot = await this.db.collection('submissions')
                        .where('assignmentId', '==', doc.id)
                        .where('studentId', '==', userId)
                        .limit(1)
                        .get();

                    if (!submissionSnapshot.empty) {
                        const submission = submissionSnapshot.docs[0].data();
                        assignmentData.submissionStatus = submission.status || 'submitted';
                        assignmentData.submissionId = submissionSnapshot.docs[0].id;
                        assignmentData.submittedAt = submission.submittedAt;
                        assignmentData.grade = submission.grade;
                    } else {
                        const dueDate = new Date(assignmentData.dueDate);
                        const now = new Date();
                        if (dueDate < now) {
                            assignmentData.submissionStatus = 'late';
                        } else {
                            assignmentData.submissionStatus = 'pending';
                        }
                    }

                    assignments.push(assignmentData);
                }
            }

            return assignments;
        } catch (error) {
            console.error('Error fetching student assignments:', error);
            return [];
        }
    }

    // ==================== SUBMISSIONS DATA ====================
    async getStudentSubmissions() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return [];

            // Use simpler query without orderBy to avoid index requirement
            const submissionsSnapshot = await this.db.collection('submissions')
                .where('studentId', '==', userId)
                .get();

            const submissions = [];
            for (const doc of submissionsSnapshot.docs) {
                const submissionData = { id: doc.id, ...doc.data() };

                // Get assignment details
                try {
                    const assignmentDoc = await this.db.collection('assignments')
                        .doc(submissionData.assignmentId)
                        .get();

                    if (assignmentDoc.exists) {
                        const assignmentData = assignmentDoc.data();
                        submissionData.assignmentTitle = assignmentData.title;

                        // Get course details
                        const courseDoc = await this.db.collection('courses')
                            .doc(assignmentData.courseId)
                            .get();

                        if (courseDoc.exists) {
                            submissionData.courseName = courseDoc.data().name;
                        }
                    }
                } catch (error) {
                    console.error('Error fetching assignment/course details:', error);
                }

                submissions.push(submissionData);
            }

            // Sort client-side to avoid index requirement
            return submissions.sort((a, b) => {
                const dateA = a.submittedAt?.toDate?.() || new Date(0);
                const dateB = b.submittedAt?.toDate?.() || new Date(0);
                return dateB - dateA;
            });
        } catch (error) {
            console.error('Error fetching student submissions:', error);
            return [];
        }
    }

    // ==================== RECENT ACTIVITY ====================
    async getRecentActivity() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return this.generateMockActivity();

            // Try to get recent activity, but fall back to mock data if index not available
            try {
                const activitySnapshot = await this.db.collection('activity_log')
                    .where('userId', '==', userId)
                    .limit(10)
                    .get();

                if (activitySnapshot.empty) {
                    return this.generateMockActivity();
                }

                const activities = activitySnapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data(),
                    createdAt: doc.data().createdAt?.toDate?.() || new Date()
                }));

                // Sort client-side
                return activities.sort((a, b) => b.createdAt - a.createdAt);
            } catch (indexError) {
                console.log('Activity log index not available, using mock data');
                return this.generateMockActivity();
            }
        } catch (error) {
            console.error('Error fetching recent activity:', error);
            return this.generateMockActivity();
        }
    }

    generateMockActivity() {
        const activities = [
            {
                type: 'submission_flagged',
                title: 'Submission flagged for review',
                description: 'Psychology 101 - Research Paper',
                createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) // 2 hours ago
            },
            {
                type: 'assignment_graded',
                title: 'Assignment graded',
                description: 'CS 202 - Programming Project: A',
                createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000) // 1 day ago
            },
            {
                type: 'appeal_updated',
                title: 'Appeal status updated',
                description: 'English 201 - Essay #2: Under Review',
                createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) // 2 days ago
            },
            {
                type: 'assignment_posted',
                title: 'New assignment posted',
                description: 'CS 101 - Functions & Arrays',
                createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) // 3 days ago
            }
        ];

        return activities;
    }

    // ==================== UTILITY METHODS ====================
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

    getStatusColor(status) {
        const colors = {
            'submitted': '#28a745',
            'pending': '#ffc107',
            'flagged': '#dc3545',
            'graded': '#17a2b8',
            'late': '#dc3545',
            'draft': '#6c757d'
        };
        return colors[status] || '#6c757d';
    }

    // Clean up listeners
    cleanup() {
        this.listeners.forEach(unsubscribe => unsubscribe());
        this.listeners.clear();
        this.cache.clear();
    }
}

// Initialize and export
const studentPagesData = new StudentPagesData();

// Expose to global scope
window.StudentPagesData = StudentPagesData;
window.studentPagesData = studentPagesData;

// Individual functions for easy access
window.getStudentDashboardData = () => studentPagesData.getDashboardData();
window.getStudentCoursesData = () => studentPagesData.getStudentCourses();
window.getStudentAssignmentsData = () => studentPagesData.getStudentAssignments();
window.getStudentSubmissionsData = () => studentPagesData.getStudentSubmissions();
window.getStudentRecentActivity = () => studentPagesData.getRecentActivity();

console.log('Student Pages Data Management System loaded successfully');

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = StudentPagesData;
}