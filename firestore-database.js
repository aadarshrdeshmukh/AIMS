// AcademicGuard Firestore Database Management System
// Comprehensive database operations with real-time listeners and security

class AcademicGuardDatabase {
    constructor() {
        this.db = null;
        this.listeners = new Map(); // Store active listeners for cleanup
        this.init();
    }

    init() {
        // Wait for Firebase to be ready
        if (typeof firebase === 'undefined' || !window.db) {
            setTimeout(() => this.init(), 100);
            return;
        }

        this.db = window.db;
        console.log('AcademicGuard Database initialized');
    }

    // ==================== UTILITY METHODS ====================

    generateId() {
        return this.db.collection('temp').doc().id;
    }

    getTimestamp() {
        return firebase.firestore.FieldValue.serverTimestamp();
    }

    async getCurrentUser() {
        const user = firebase.auth().currentUser;
        if (!user) throw new Error('User not authenticated');
        return user;
    }

    async getCurrentUserProfile() {
        const user = await this.getCurrentUser();
        let profile = await this.getUser(user.uid);

        // If profile doesn't exist, create it automatically
        if (!profile) {
            console.log('User profile not found, creating default profile...');
            profile = await this.createUser({
                displayName: user.displayName || user.email.split('@')[0],
                role: 'faculty', // Default role for demo
                department: 'Computer Science'
            });
        }

        // Ensure permissions object exists
        if (!profile.permissions) {
            profile.permissions = this.getDefaultPermissions(profile.role || 'student');
            await this.updateUser(user.uid, { permissions: profile.permissions });
        }

        return profile;
    }

    // ==================== USERS COLLECTION ====================

    // Create user profile
    async createUser(userData) {
        try {
            const user = await this.getCurrentUser();
            const userProfile = {
                uid: user.uid,
                email: user.email,
                displayName: userData.displayName || user.displayName || '',
                photoURL: userData.photoURL || user.photoURL || '',
                role: userData.role, // 'admin', 'faculty', 'student'
                department: userData.department || '',
                studentId: userData.studentId || null,
                employeeId: userData.employeeId || null,
                permissions: this.getDefaultPermissions(userData.role),
                isActive: true,
                lastLoginAt: this.getTimestamp(),
                createdAt: this.getTimestamp(),
                updatedAt: this.getTimestamp(),
                metadata: {
                    loginCount: 1,
                    lastActivityAt: this.getTimestamp(),
                    preferences: {
                        notifications: true,
                        emailAlerts: true,
                        theme: 'light'
                    }
                }
            };

            await this.db.collection('users').doc(user.uid).set(userProfile);
            return userProfile;
        } catch (error) {
            console.error('Error creating user:', error);
            throw error;
        }
    }

    // Get user by ID
    async getUser(userId) {
        try {
            const doc = await this.db.collection('users').doc(userId).get();
            return doc.exists ? { id: doc.id, ...doc.data() } : null;
        } catch (error) {
            console.error('Error getting user:', error);
            throw error;
        }
    }

    // Update user profile
    async updateUser(userId, updates) {
        try {
            const updateData = {
                ...updates,
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('users').doc(userId).update(updateData);
            return await this.getUser(userId);
        } catch (error) {
            console.error('Error updating user:', error);
            throw error;
        }
    }

    // Get users by role
    async getUsersByRole(role, limit = 50) {
        try {
            const snapshot = await this.db.collection('users')
                .where('role', '==', role)
                .where('isActive', '==', true)
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting users by role:', error);
            throw error;
        }
    }

    getDefaultPermissions(role) {
        const permissions = {
            admin: {
                canManageUsers: true,
                canManageCourses: true,
                canViewAllReports: true,
                canManageSystem: true,
                canReviewAppeals: true
            },
            faculty: {
                canManageOwnCourses: true,
                canViewOwnReports: true,
                canReviewFlags: true,
                canManageAssignments: true,
                canCommunicateWithStudents: true
            },
            student: {
                canSubmitAssignments: true,
                canViewOwnSubmissions: true,
                canCreateAppeals: true,
                canViewOwnReports: true
            }
        };
        return permissions[role] || {};
    }

    // ==================== COURSES COLLECTION ====================

    // Create course
    async createCourse(courseData) {
        try {
            const userProfile = await this.getCurrentUserProfile();

            // Check permissions with fallback
            const permissions = userProfile.permissions || this.getDefaultPermissions(userProfile.role || 'student');

            if (!permissions.canManageCourses && !permissions.canManageOwnCourses) {
                throw new Error('Insufficient permissions to create course');
            }

            const course = {
                id: this.generateId(),
                name: courseData.name,
                code: courseData.code,
                description: courseData.description || '',
                department: courseData.department,
                semester: courseData.semester,
                year: courseData.year,
                instructorId: userProfile.uid,
                instructorName: userProfile.displayName,
                enrolledStudents: [],
                maxStudents: courseData.maxStudents || 100,
                isActive: true,
                settings: {
                    allowLateSubmissions: courseData.allowLateSubmissions || false,
                    plagiarismThreshold: courseData.plagiarismThreshold || 0.3,
                    autoFlag: courseData.autoFlag || true
                },
                createdAt: this.getTimestamp(),
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('courses').doc(course.id).set(course);
            return course;
        } catch (error) {
            console.error('Error creating course:', error);
            throw error;
        }
    }

    // Get course by ID
    async getCourse(courseId) {
        try {
            const doc = await this.db.collection('courses').doc(courseId).get();
            return doc.exists ? { id: doc.id, ...doc.data() } : null;
        } catch (error) {
            console.error('Error getting course:', error);
            throw error;
        }
    }

    // Get courses for user
    async getCoursesForUser(userId, role) {
        try {
            let query;

            if (role === 'admin') {
                query = this.db.collection('courses').where('isActive', '==', true);
            } else if (role === 'faculty') {
                query = this.db.collection('courses').where('instructorId', '==', userId);
            } else if (role === 'student') {
                query = this.db.collection('courses').where('enrolledStudents', 'array-contains', userId);
            }

            const snapshot = await query.get();
            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting courses for user:', error);
            throw error;
        }
    }

    // Enroll student in course
    async enrollStudent(courseId, studentId) {
        try {
            const course = await this.getCourse(courseId);
            if (!course) throw new Error('Course not found');

            if (course.enrolledStudents.includes(studentId)) {
                throw new Error('Student already enrolled');
            }

            if (course.enrolledStudents.length >= course.maxStudents) {
                throw new Error('Course is full');
            }

            await this.db.collection('courses').doc(courseId).update({
                enrolledStudents: firebase.firestore.FieldValue.arrayUnion(studentId),
                updatedAt: this.getTimestamp()
            });

            return await this.getCourse(courseId);
        } catch (error) {
            console.error('Error enrolling student:', error);
            throw error;
        }
    }

    // ==================== ASSIGNMENTS COLLECTION ====================

    // Create assignment
    async createAssignment(assignmentData) {
        try {
            const userProfile = await this.getCurrentUserProfile();

            // Check permissions with fallback
            const permissions = userProfile.permissions || this.getDefaultPermissions(userProfile.role || 'student');

            if (!permissions.canManageAssignments) {
                throw new Error('Insufficient permissions to create assignment');
            }

            const assignment = {
                id: this.generateId(),
                title: assignmentData.title,
                description: assignmentData.description,
                courseId: assignmentData.courseId,
                courseName: assignmentData.courseName,
                instructorId: userProfile.uid,
                dueDate: assignmentData.dueDate,
                maxPoints: assignmentData.maxPoints || 100,
                submissionType: assignmentData.submissionType || 'file', // 'file', 'text', 'both'
                allowedFileTypes: assignmentData.allowedFileTypes || ['.pdf', '.doc', '.docx', '.txt'],
                maxFileSize: assignmentData.maxFileSize || 10485760, // 10MB
                isActive: true,
                settings: {
                    plagiarismCheck: assignmentData.plagiarismCheck !== false,
                    similarityThreshold: assignmentData.similarityThreshold || 0.3,
                    allowLateSubmissions: assignmentData.allowLateSubmissions || false,
                    latePenalty: assignmentData.latePenalty || 0.1
                },
                createdAt: this.getTimestamp(),
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('assignments').doc(assignment.id).set(assignment);
            return assignment;
        } catch (error) {
            console.error('Error creating assignment:', error);
            throw error;
        }
    }

    // Get assignments for course
    async getAssignmentsForCourse(courseId) {
        try {
            // Simplified query to avoid index requirements
            const snapshot = await this.db.collection('assignments')
                .where('courseId', '==', courseId)
                .get();

            // Filter and sort on client side to avoid index requirements
            const assignments = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(assignment => assignment.isActive !== false) // Include undefined as active
                .sort((a, b) => {
                    // Sort by due date if available
                    if (a.dueDate && b.dueDate) {
                        return a.dueDate.toDate() - b.dueDate.toDate();
                    }
                    return 0;
                });

            return assignments;
        } catch (error) {
            console.error('Error getting assignments for course:', error);
            throw error;
        }
    }

    // ==================== SUBMISSIONS COLLECTION ====================

    // Create submission
    async createSubmission(submissionData) {
        try {
            const userProfile = await this.getCurrentUserProfile();

            if (userProfile.role !== 'student') {
                throw new Error('Only students can create submissions');
            }

            const submission = {
                id: this.generateId(),
                assignmentId: submissionData.assignmentId,
                courseId: submissionData.courseId,
                studentId: userProfile.uid,
                studentName: userProfile.displayName,
                studentEmail: userProfile.email,
                content: submissionData.content || '',
                fileUrl: submissionData.fileUrl || '',
                fileName: submissionData.fileName || '',
                fileSize: submissionData.fileSize || 0,
                submissionType: submissionData.submissionType,
                status: 'submitted', // 'draft', 'submitted', 'graded', 'flagged'
                isLate: submissionData.isLate || false,
                similarityScore: null,
                grade: null,
                feedback: '',
                submittedAt: this.getTimestamp(),
                createdAt: this.getTimestamp(),
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('submissions').doc(submission.id).set(submission);

            // Trigger plagiarism check (would be implemented separately)
            this.triggerPlagiarismCheck(submission.id);

            return submission;
        } catch (error) {
            console.error('Error creating submission:', error);
            throw error;
        }
    }

    // Get submissions for assignment
    async getSubmissionsForAssignment(assignmentId) {
        try {
            const snapshot = await this.db.collection('submissions')
                .where('assignmentId', '==', assignmentId)
                .orderBy('submittedAt', 'desc')
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting submissions for assignment:', error);
            throw error;
        }
    }

    // Get submissions for student
    async getSubmissionsForStudent(studentId) {
        try {
            const snapshot = await this.db.collection('submissions')
                .where('studentId', '==', studentId)
                .orderBy('submittedAt', 'desc')
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting submissions for student:', error);
            throw error;
        }
    }

    // ==================== FLAGS COLLECTION ====================

    // Create flag
    async createFlag(flagData) {
        try {
            const flag = {
                id: this.generateId(),
                submissionId: flagData.submissionId,
                assignmentId: flagData.assignmentId,
                courseId: flagData.courseId,
                studentId: flagData.studentId,
                studentName: flagData.studentName,
                flagType: flagData.flagType, // 'plagiarism', 'contract_cheating', 'suspicious_behavior'
                similarityScore: flagData.similarityScore,
                matchedSources: flagData.matchedSources || [],
                confidence: flagData.confidence || 0.5,
                status: 'pending', // 'pending', 'under_review', 'resolved', 'dismissed'
                priority: flagData.priority || 'medium', // 'low', 'medium', 'high', 'critical'
                reviewerId: null,
                reviewerName: null,
                reviewNotes: '',
                resolution: null,
                evidence: flagData.evidence || [],
                autoGenerated: flagData.autoGenerated || true,
                createdAt: this.getTimestamp(),
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('flags').doc(flag.id).set(flag);

            // Create notification for relevant users
            await this.createNotification({
                type: 'flag_created',
                title: 'New Academic Integrity Flag',
                message: `A ${flag.flagType} flag has been created for ${flag.studentName}`,
                recipients: await this.getFlagReviewers(flag.courseId),
                data: { flagId: flag.id, submissionId: flag.submissionId }
            });

            return flag;
        } catch (error) {
            console.error('Error creating flag:', error);
            throw error;
        }
    }

    // Get flags for review
    async getFlagsForReview(reviewerId, status = 'pending') {
        try {
            const snapshot = await this.db.collection('flags')
                .where('status', '==', status)
                .orderBy('priority', 'desc')
                .orderBy('createdAt', 'desc')
                .limit(50)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting flags for review:', error);
            throw error;
        }
    }

    // Update flag status
    async updateFlag(flagId, updates) {
        try {
            const updateData = {
                ...updates,
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('flags').doc(flagId).update(updateData);
            return await this.getFlag(flagId);
        } catch (error) {
            console.error('Error updating flag:', error);
            throw error;
        }
    }

    async getFlag(flagId) {
        try {
            const doc = await this.db.collection('flags').doc(flagId).get();
            return doc.exists ? { id: doc.id, ...doc.data() } : null;
        } catch (error) {
            console.error('Error getting flag:', error);
            throw error;
        }
    }

    // ==================== APPEALS COLLECTION ====================

    // Create appeal
    async createAppeal(appealData) {
        try {
            const userProfile = await this.getCurrentUserProfile();

            if (userProfile.role !== 'student') {
                throw new Error('Only students can create appeals');
            }

            const appeal = {
                id: this.generateId(),
                flagId: appealData.flagId,
                submissionId: appealData.submissionId,
                studentId: userProfile.uid,
                studentName: userProfile.displayName,
                studentEmail: userProfile.email,
                reason: appealData.reason,
                description: appealData.description,
                evidence: appealData.evidence || [],
                status: 'submitted', // 'submitted', 'under_review', 'approved', 'denied'
                reviewerId: null,
                reviewerName: null,
                reviewNotes: '',
                resolution: null,
                communicationHistory: [{
                    type: 'appeal_created',
                    message: appealData.description,
                    author: userProfile.displayName,
                    authorId: userProfile.uid,
                    timestamp: this.getTimestamp()
                }],
                createdAt: this.getTimestamp(),
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('appeals').doc(appeal.id).set(appeal);

            // Create notification for reviewers
            await this.createNotification({
                type: 'appeal_created',
                title: 'New Appeal Submitted',
                message: `${userProfile.displayName} has submitted an appeal`,
                recipients: await this.getAppealReviewers(),
                data: { appealId: appeal.id, flagId: appeal.flagId }
            });

            return appeal;
        } catch (error) {
            console.error('Error creating appeal:', error);
            throw error;
        }
    }

    // Add communication to appeal
    async addAppealCommunication(appealId, message) {
        try {
            const userProfile = await this.getCurrentUserProfile();

            const communication = {
                type: 'message',
                message: message,
                author: userProfile.displayName,
                authorId: userProfile.uid,
                timestamp: this.getTimestamp()
            };

            await this.db.collection('appeals').doc(appealId).update({
                communicationHistory: firebase.firestore.FieldValue.arrayUnion(communication),
                updatedAt: this.getTimestamp()
            });

            return communication;
        } catch (error) {
            console.error('Error adding appeal communication:', error);
            throw error;
        }
    }

    // ==================== NOTIFICATIONS COLLECTION ====================

    // Create notification
    async createNotification(notificationData) {
        try {
            const notifications = [];

            for (const recipientId of notificationData.recipients) {
                const notification = {
                    id: this.generateId(),
                    type: notificationData.type,
                    title: notificationData.title,
                    message: notificationData.message,
                    recipientId: recipientId,
                    senderId: notificationData.senderId || 'system',
                    data: notificationData.data || {},
                    isRead: false,
                    priority: notificationData.priority || 'normal',
                    createdAt: this.getTimestamp()
                };

                notifications.push(notification);
            }

            // Batch write for efficiency
            const batch = this.db.batch();
            notifications.forEach(notification => {
                const ref = this.db.collection('notifications').doc(notification.id);
                batch.set(ref, notification);
            });

            await batch.commit();
            return notifications;
        } catch (error) {
            console.error('Error creating notifications:', error);
            throw error;
        }
    }

    // Get notifications for user
    async getNotificationsForUser(userId, limit = 20) {
        try {
            const snapshot = await this.db.collection('notifications')
                .where('recipientId', '==', userId)
                .orderBy('createdAt', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting notifications:', error);
            throw error;
        }
    }

    // Mark notification as read
    async markNotificationAsRead(notificationId) {
        try {
            await this.db.collection('notifications').doc(notificationId).update({
                isRead: true,
                readAt: this.getTimestamp()
            });
        } catch (error) {
            console.error('Error marking notification as read:', error);
            throw error;
        }
    }

    // ==================== REPORTS COLLECTION ====================

    // Generate report
    async generateReport(reportData) {
        try {
            const userProfile = await this.getCurrentUserProfile();

            const report = {
                id: this.generateId(),
                type: reportData.type, // 'course_summary', 'integrity_overview', 'student_progress'
                title: reportData.title,
                description: reportData.description,
                generatedBy: userProfile.uid,
                generatedByName: userProfile.displayName,
                parameters: reportData.parameters || {},
                data: reportData.data || {},
                format: reportData.format || 'json',
                status: 'generating', // 'generating', 'completed', 'failed'
                downloadUrl: null,
                expiresAt: reportData.expiresAt || null,
                createdAt: this.getTimestamp(),
                updatedAt: this.getTimestamp()
            };

            await this.db.collection('reports').doc(report.id).set(report);

            // Trigger report generation (would be implemented separately)
            this.processReport(report.id);

            return report;
        } catch (error) {
            console.error('Error generating report:', error);
            throw error;
        }
    }

    // ==================== REAL-TIME LISTENERS ====================

    // Listen to notifications
    listenToNotifications(userId, callback) {
        const listenerId = `notifications_${userId}`;

        // Clean up existing listener
        if (this.listeners.has(listenerId)) {
            this.listeners.get(listenerId)();
        }

        const unsubscribe = this.db.collection('notifications')
            .where('recipientId', '==', userId)
            .where('isRead', '==', false)
            .orderBy('createdAt', 'desc')
            .onSnapshot(
                (snapshot) => {
                    const notifications = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    }));
                    callback(notifications);
                },
                (error) => {
                    console.error('Notifications listener error:', error);
                }
            );

        this.listeners.set(listenerId, unsubscribe);
        return unsubscribe;
    }

    // Listen to flags for review
    listenToFlags(callback, status = 'pending') {
        const listenerId = `flags_${status}`;

        if (this.listeners.has(listenerId)) {
            this.listeners.get(listenerId)();
        }

        const unsubscribe = this.db.collection('flags')
            .where('status', '==', status)
            .orderBy('createdAt', 'desc')
            .onSnapshot(
                (snapshot) => {
                    const flags = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    }));
                    callback(flags);
                },
                (error) => {
                    console.error('Flags listener error:', error);
                }
            );

        this.listeners.set(listenerId, unsubscribe);
        return unsubscribe;
    }

    // Listen to course submissions
    listenToCourseSubmissions(courseId, callback) {
        const listenerId = `submissions_${courseId}`;

        if (this.listeners.has(listenerId)) {
            this.listeners.get(listenerId)();
        }

        const unsubscribe = this.db.collection('submissions')
            .where('courseId', '==', courseId)
            .orderBy('submittedAt', 'desc')
            .onSnapshot(
                (snapshot) => {
                    const submissions = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    }));
                    callback(submissions);
                },
                (error) => {
                    console.error('Submissions listener error:', error);
                }
            );

        this.listeners.set(listenerId, unsubscribe);
        return unsubscribe;
    }

    // ==================== HELPER METHODS ====================

    async getFlagReviewers(courseId) {
        // Get course instructor and admins
        const course = await this.getCourse(courseId);
        const admins = await this.getUsersByRole('admin');

        const reviewers = [course.instructorId, ...admins.map(admin => admin.id)];
        return [...new Set(reviewers)]; // Remove duplicates
    }

    async getAppealReviewers() {
        const admins = await this.getUsersByRole('admin');
        return admins.map(admin => admin.id);
    }

    triggerPlagiarismCheck(submissionId) {
        // This would trigger the plagiarism detection algorithm
        console.log(`Triggering plagiarism check for submission: ${submissionId}`);
        // Implementation would depend on your plagiarism detection service
    }

    processReport(reportId) {
        // This would trigger report generation
        console.log(`Processing report: ${reportId}`);
        // Implementation would depend on your reporting service
    }

    // Clean up all listeners
    cleanup() {
        this.listeners.forEach(unsubscribe => unsubscribe());
        this.listeners.clear();
    }

    // ==================== BATCH OPERATIONS ====================

    // Batch create multiple entities
    async batchCreate(collection, entities) {
        try {
            const batch = this.db.batch();
            const results = [];

            entities.forEach(entity => {
                const id = entity.id || this.generateId();
                const ref = this.db.collection(collection).doc(id);
                const data = {
                    ...entity,
                    id,
                    createdAt: this.getTimestamp(),
                    updatedAt: this.getTimestamp()
                };
                batch.set(ref, data);
                results.push(data);
            });

            await batch.commit();
            return results;
        } catch (error) {
            console.error('Error in batch create:', error);
            throw error;
        }
    }

    // Batch update multiple entities
    async batchUpdate(collection, updates) {
        try {
            const batch = this.db.batch();

            updates.forEach(({ id, data }) => {
                const ref = this.db.collection(collection).doc(id);
                batch.update(ref, {
                    ...data,
                    updatedAt: this.getTimestamp()
                });
            });

            await batch.commit();
        } catch (error) {
            console.error('Error in batch update:', error);
            throw error;
        }
    }
}

// Initialize the database system
const academicGuardDB = new AcademicGuardDatabase();

// Export for global access following the project standard
window.academicGuardDB = academicGuardDB;
window.createUser = (userData) => academicGuardDB.createUser(userData);
window.getUser = (userId) => academicGuardDB.getUser(userId);
window.updateUser = (userId, updates) => academicGuardDB.updateUser(userId, updates);
window.createCourse = (courseData) => academicGuardDB.createCourse(courseData);
window.getCourse = (courseId) => academicGuardDB.getCourse(courseId);
window.createAssignment = (assignmentData) => academicGuardDB.createAssignment(assignmentData);
window.createSubmission = (submissionData) => academicGuardDB.createSubmission(submissionData);
window.createFlag = (flagData) => academicGuardDB.createFlag(flagData);
window.createAppeal = (appealData) => academicGuardDB.createAppeal(appealData);
window.createNotification = (notificationData) => academicGuardDB.createNotification(notificationData);

console.log('AcademicGuard Database System loaded');