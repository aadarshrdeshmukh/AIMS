// Faculty Pages Data Management System
// Handles data fetching for all faculty dashboard pages
class FacultyPagesData {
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
        console.log('Faculty Pages Data initialized');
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
        return `faculty_pages_${key}`;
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

            console.log('Fetching faculty dashboard data...');
            const [courses, assignments, flags, stats] = await Promise.all([
                this.getFacultyCourses(),
                this.getFacultyAssignments(),
                this.getFacultyFlags(),
                this.getFacultyStats()
            ]);

            const data = {
                courses,
                assignments,
                flags,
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

    async getFacultyStats() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return {};

            // Get courses taught by this faculty
            const coursesSnapshot = await this.db.collection('courses')
                .where('instructorId', '==', userId)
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

            // Get flags for these courses
            const flagsPromises = courseIds.map(courseId =>
                this.db.collection('flags')
                    .where('courseId', '==', courseId)
                    .get()
            );
            const flagsSnapshots = await Promise.all(flagsPromises);
            const totalFlags = flagsSnapshots.reduce((sum, snapshot) => sum + snapshot.size, 0);
            const pendingFlags = flagsSnapshots.reduce((sum, snapshot) => {
                return sum + snapshot.docs.filter(doc => doc.data().status === 'pending').length;
            }, 0);

            // Get total students across all courses
            const totalStudents = coursesSnapshot.docs.reduce((sum, doc) => {
                return sum + (doc.data().enrolledStudents?.length || 0);
            }, 0);

            return {
                totalCourses: coursesSnapshot.size,
                totalAssignments,
                totalStudents,
                totalFlags,
                pendingFlags,
                resolvedFlags: totalFlags - pendingFlags
            };
        } catch (error) {
            console.error('Error fetching faculty stats:', error);
            return {};
        }
    }

    // ==================== COURSES PAGE DATA ====================
    async getCoursesPageData() {
        try {
            const cacheKey = 'courses_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching courses page data...');
            const [courses, courseStats] = await Promise.all([
                this.getFacultyCourses(),
                this.getCourseStatistics()
            ]);

            const data = {
                courses,
                courseStats,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching courses page data:', error);
            throw error;
        }
    }

    async getFacultyCourses() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return [];

            const snapshot = await this.db.collection('courses')
                .where('instructorId', '==', userId)
                .where('isActive', '==', true)
                .orderBy('createdAt', 'desc')
                .get();

            const courses = [];
            for (const doc of snapshot.docs) {
                const courseData = { id: doc.id, ...doc.data() };
                
                // Get assignments for this course
                const assignmentsSnapshot = await this.db.collection('assignments')
                    .where('courseId', '==', doc.id)
                    .orderBy('createdAt', 'desc')
                    .limit(3)
                    .get();
                
                // Get flags count for this course
                const flagsSnapshot = await this.db.collection('flags')
                    .where('courseId', '==', doc.id)
                    .get();
                
                // Calculate enrolled students count from enrolledStudents array
                const totalStudents = courseData.enrolledStudents?.length || 0;
                courseData.assignmentsCount = assignmentsSnapshot.size;
                courseData.flagsCount = flagsSnapshot.size;
                courseData.studentsCount = totalStudents;
                
                // Add recent assignments with submission counts
                courseData.recentAssignments = assignmentsSnapshot.docs.map(assignDoc => {
                    const assignData = assignDoc.data();
                    return {
                        id: assignDoc.id,
                        title: assignData.title,
                        dueDate: assignData.dueDate?.toDate?.() || assignData.dueDate,
                        submittedCount: assignData.submissions?.length || 0,
                        totalStudents: totalStudents
                    };
                });
                
                // Add instructor name from instructorName field
                courseData.instructorDisplayName = courseData.instructorName || 'Unknown Instructor';
                
                // Format semester display
                courseData.semesterDisplay = courseData.semester || 'Unknown Semester';
                
                courses.push(courseData);
            }
            return courses;
        } catch (error) {
            console.error('Error fetching faculty courses:', error);
            return [];
        }
    }

    async getCourseStatistics() {
        const courses = await this.getFacultyCourses();
        return {
            totalCourses: courses.length,
            totalStudents: courses.reduce((sum, course) => sum + course.studentsCount, 0),
            totalAssignments: courses.reduce((sum, course) => sum + course.assignmentsCount, 0),
            totalFlags: courses.reduce((sum, course) => sum + course.flagsCount, 0)
        };
    }

    // ==================== ASSIGNMENTS PAGE DATA ====================
    async getAssignmentsPageData() {
        try {
            const cacheKey = 'assignments_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching assignments page data...');
            const [assignments, assignmentStats] = await Promise.all([
                this.getFacultyAssignments(),
                this.getAssignmentStatistics()
            ]);

            const data = {
                assignments,
                assignmentStats,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching assignments page data:', error);
            throw error;
        }
    }

    async getFacultyAssignments() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return [];

            // First get faculty courses
            const coursesSnapshot = await this.db.collection('courses')
                .where('instructorId', '==', userId)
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
                    .orderBy('createdAt', 'desc')
                    .get();

                for (const doc of assignmentsSnapshot.docs) {
                    const assignmentData = { id: doc.id, ...doc.data() };
                    const courseData = coursesMap.get(courseId);
                    
                    // Add course information
                    assignmentData.courseName = courseData?.name || 'Unknown Course';
                    assignmentData.courseCode = courseData?.code || 'Unknown';
                    
                    // Get submissions count
                    const submissionsSnapshot = await this.db.collection('submissions')
                        .where('assignmentId', '==', doc.id)
                        .get();
                    
                    assignmentData.submissionsCount = submissionsSnapshot.size;
                    assignmentData.totalStudents = courseData?.enrolledStudents?.length || 0;
                    assignmentData.submissionProgress = assignmentData.totalStudents > 0 
                        ? Math.round((assignmentData.submissionsCount / assignmentData.totalStudents) * 100)
                        : 0;
                    
                    assignments.push(assignmentData);
                }
            }

            return assignments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        } catch (error) {
            console.error('Error fetching faculty assignments:', error);
            return [];
        }
    }

    async getAssignmentStatistics() {
        const assignments = await this.getFacultyAssignments();
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

        return {
            totalAssignments: assignments.length,
            activeAssignments: assignments.filter(a => new Date(a.dueDate) > now).length,
            recentAssignments: assignments.filter(a => new Date(a.createdAt) > weekAgo).length,
            totalSubmissions: assignments.reduce((sum, a) => sum + a.submissionsCount, 0)
        };
    }

    // ==================== FLAGS PAGE DATA ====================
    async getFlagsPageData() {
        try {
            const cacheKey = 'flags_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching flags page data...');
            const [flags, flagStats] = await Promise.all([
                this.getFacultyFlags(),
                this.getFlagStatistics()
            ]);

            const data = {
                flags,
                flagStats,
                lastUpdated: new Date().toISOString()
            };

            this.setCache(cacheKey, data);
            return data;
        } catch (error) {
            console.error('Error fetching flags page data:', error);
            throw error;
        }
    }

    async getFacultyFlags() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return [];

            // Get faculty courses
            const coursesSnapshot = await this.db.collection('courses')
                .where('instructorId', '==', userId)
                .where('isActive', '==', true)
                .get();

            const courseIds = coursesSnapshot.docs.map(doc => doc.id);
            const coursesMap = new Map();
            coursesSnapshot.docs.forEach(doc => {
                coursesMap.set(doc.id, doc.data());
            });

            if (courseIds.length === 0) return [];

            // Get flags for these courses
            const flags = [];
            for (const courseId of courseIds) {
                const flagsSnapshot = await this.db.collection('flags')
                    .where('courseId', '==', courseId)
                    .orderBy('createdAt', 'desc')
                    .get();

                flagsSnapshot.docs.forEach(doc => {
                    const flagData = { id: doc.id, ...doc.data() };
                    const courseData = coursesMap.get(courseId);
                    flagData.courseName = courseData?.name || 'Unknown Course';
                    flagData.courseCode = courseData?.code || 'Unknown';
                    flagData.createdAt = flagData.createdAt?.toDate?.() || new Date();
                    flags.push(flagData);
                });
            }

            return flags.sort((a, b) => b.createdAt - a.createdAt);
        } catch (error) {
            console.error('Error fetching faculty flags:', error);
            return [];
        }
    }

    async getFlagStatistics() {
        const flags = await this.getFacultyFlags();
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

        return {
            totalFlags: flags.length,
            pendingFlags: flags.filter(f => f.status === 'pending').length,
            resolvedFlags: flags.filter(f => f.status === 'resolved').length,
            recentFlags: flags.filter(f => f.createdAt > weekAgo).length,
            highSeverityFlags: flags.filter(f => f.similarityScore > 0.8).length
        };
    }

    // ==================== MESSAGES PAGE DATA ====================
    async getMessagesPageData() {
        try {
            const cacheKey = 'messages_page';
            const cached = this.getCache(cacheKey);
            if (cached) return cached;

            console.log('Fetching messages page data...');
            const [conversations, messageStats] = await Promise.all([
                this.getFacultyConversations(),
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

    async getFacultyConversations() {
        try {
            const userId = this.currentUser?.id;
            if (!userId) return [];

            // Get students from faculty courses
            const coursesSnapshot = await this.db.collection('courses')
                .where('instructorId', '==', userId)
                .where('isActive', '==', true)
                .get();

            const allStudentIds = new Set();
            coursesSnapshot.docs.forEach(doc => {
                const course = doc.data();
                if (course.enrolledStudents) {
                    course.enrolledStudents.forEach(studentId => allStudentIds.add(studentId));
                }
            });

            // Generate mock conversations with students
            const conversations = [];
            const studentIds = Array.from(allStudentIds).slice(0, 10); // Limit to 10 conversations

            for (const studentId of studentIds) {
                try {
                    const studentDoc = await this.db.collection('users').doc(studentId).get();
                    if (studentDoc.exists) {
                        const studentData = studentDoc.data();
                        conversations.push({
                            id: `conv_${studentId}`,
                            participantId: studentId,
                            participantName: studentData.displayName || 'Unknown Student',
                            participantRole: 'Student',
                            lastMessage: this.generateMockMessage(),
                            unreadCount: Math.floor(Math.random() * 3),
                            lastActivity: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
                            status: ['active', 'resolved'][Math.floor(Math.random() * 2)]
                        });
                    }
                } catch (error) {
                    console.error(`Error fetching student ${studentId}:`, error);
                }
            }

            return conversations.sort((a, b) => b.lastActivity - a.lastActivity);
        } catch (error) {
            console.error('Error fetching faculty conversations:', error);
            return [];
        }
    }

    generateMockMessage() {
        const messages = [
            "I have a question about my recent assignment submission.",
            "Could you please clarify the feedback on my paper?",
            "I would like to discuss the plagiarism flag on my work.",
            "Thank you for the detailed review of my project.",
            "I need help understanding the assignment requirements.",
            "Can we schedule a meeting to discuss my progress?",
            "I believe there may be an error in the similarity detection.",
            "I appreciate your guidance on improving my work."
        ];
        return messages[Math.floor(Math.random() * messages.length)];
    }

    async getMessageStatistics() {
        const conversations = await this.getFacultyConversations();
        return {
            totalConversations: conversations.length,
            unreadMessages: conversations.reduce((sum, conv) => sum + conv.unreadCount, 0),
            activeConversations: conversations.filter(conv => conv.status === 'active').length,
            resolvedConversations: conversations.filter(conv => conv.status === 'resolved').length
        };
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
            'active': '#28a745',
            'pending': '#ffc107',
            'resolved': '#17a2b8',
            'flagged': '#dc3545',
            'submitted': '#28a745',
            'draft': '#6c757d'
        };
        return colors[status] || '#6c757d';
    }

    getSeverityLevel(similarityScore) {
        if (similarityScore >= 0.8) return 'high';
        if (similarityScore >= 0.5) return 'medium';
        return 'low';
    }

    // Clean up listeners
    cleanup() {
        this.listeners.forEach(unsubscribe => unsubscribe());
        this.listeners.clear();
        this.cache.clear();
    }
}

// Initialize and export
const facultyPagesData = new FacultyPagesData();

// Expose to global scope
window.FacultyPagesData = FacultyPagesData;
window.facultyPagesData = facultyPagesData;

// Individual functions for easy access
window.getFacultyDashboardData = () => facultyPagesData.getDashboardData();
window.getFacultyCoursesData = () => facultyPagesData.getCoursesPageData();
window.getFacultyAssignmentsData = () => facultyPagesData.getAssignmentsPageData();
window.getFacultyFlagsData = () => facultyPagesData.getFlagsPageData();
window.getFacultyMessagesData = () => facultyPagesData.getMessagesPageData();

console.log('Faculty Pages Data Management System loaded successfully');

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = FacultyPagesData;
}