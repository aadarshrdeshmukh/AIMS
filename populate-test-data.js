// Test Data Population Script for AcademicGuard
// Creates sample data for testing dashboard functionality

class TestDataPopulator {
    constructor() {
        this.db = null;
        this.init();
    }

    async init() {
        // Wait for Firebase to be ready
        await this.waitForFirebase();
        this.db = window.db;
        console.log('🔧 Test Data Populator initialized');
    }

    async waitForFirebase() {
        return new Promise((resolve) => {
            const checkFirebase = () => {
                if (typeof firebase !== 'undefined' && window.db) {
                    resolve();
                } else {
                    setTimeout(checkFirebase, 100);
                }
            };
            checkFirebase();
        });
    }

    async populateAllTestData() {
        console.log('🚀 Starting test data population...');
        
        try {
            // Create test data in order
            const users = await this.createTestUsers();
            const courses = await this.createTestCourses(users);
            const assignments = await this.createTestAssignments(courses);
            const submissions = await this.createTestSubmissions(users, assignments);
            const flags = await this.createTestFlags(submissions);
            const appeals = await this.createTestAppeals(users, flags);
            const notifications = await this.createTestNotifications(users);
            
            console.log('✅ Test data population completed successfully!');
            
            return {
                users: users.length,
                courses: courses.length,
                assignments: assignments.length,
                submissions: submissions.length,
                flags: flags.length,
                appeals: appeals.length,
                notifications: notifications.length
            };
        } catch (error) {
            console.error('❌ Error populating test data:', error);
            throw error;
        }
    }

    async createTestUsers() {
        console.log('👥 Creating test users...');
        
        const testUsers = [
            // Admins
            {
                uid: 'admin_001',
                email: 'admin@academicguard.edu',
                displayName: 'Dr. Sarah Johnson',
                role: 'admin',
                department: 'Administration',
                isActive: true,
                permissions: {
                    canManageUsers: true,
                    canManageCourses: true,
                    canViewAllReports: true,
                    canManageSystem: true,
                    canReviewAppeals: true
                }
            },
            // Faculty
            {
                uid: 'faculty_001',
                email: 'prof.smith@academicguard.edu',
                displayName: 'Prof. Michael Smith',
                role: 'faculty',
                department: 'Computer Science',
                employeeId: 'EMP001',
                isActive: true,
                permissions: {
                    canManageOwnCourses: true,
                    canViewOwnReports: true,
                    canReviewFlags: true,
                    canManageAssignments: true,
                    canCommunicateWithStudents: true
                }
            },
            {
                uid: 'faculty_002',
                email: 'dr.wilson@academicguard.edu',
                displayName: 'Dr. Emily Wilson',
                role: 'faculty',
                department: 'Psychology',
                employeeId: 'EMP002',
                isActive: true,
                permissions: {
                    canManageOwnCourses: true,
                    canViewOwnReports: true,
                    canReviewFlags: true,
                    canManageAssignments: true,
                    canCommunicateWithStudents: true
                }
            },
            // Students
            {
                uid: 'student_001',
                email: 'alex.thompson@student.edu',
                displayName: 'Alex Thompson',
                role: 'student',
                department: 'Computer Science',
                studentId: 'STU001',
                isActive: true,
                permissions: {
                    canSubmitAssignments: true,
                    canViewOwnSubmissions: true,
                    canCreateAppeals: true,
                    canViewOwnReports: true
                }
            },
            {
                uid: 'student_002',
                email: 'sarah.davis@student.edu',
                displayName: 'Sarah Davis',
                role: 'student',
                department: 'Psychology',
                studentId: 'STU002',
                isActive: true,
                permissions: {
                    canSubmitAssignments: true,
                    canViewOwnSubmissions: true,
                    canCreateAppeals: true,
                    canViewOwnReports: true
                }
            },
            {
                uid: 'student_003',
                email: 'james.brown@student.edu',
                displayName: 'James Brown',
                role: 'student',
                department: 'Computer Science',
                studentId: 'STU003',
                isActive: true,
                permissions: {
                    canSubmitAssignments: true,
                    canViewOwnSubmissions: true,
                    canCreateAppeals: true,
                    canViewOwnReports: true
                }
            }
        ];

        const createdUsers = [];
        for (const userData of testUsers) {
            try {
                await this.db.collection('users').doc(userData.uid).set({
                    ...userData,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                    lastLoginAt: firebase.firestore.FieldValue.serverTimestamp(),
                    metadata: {
                        loginCount: Math.floor(Math.random() * 50) + 1,
                        lastActivityAt: firebase.firestore.FieldValue.serverTimestamp(),
                        preferences: {
                            notifications: true,
                            emailAlerts: true,
                            theme: 'light'
                        }
                    }
                });
                createdUsers.push(userData);
                console.log(`✅ Created user: ${userData.displayName} (${userData.role})`);
            } catch (error) {
                console.error(`❌ Error creating user ${userData.displayName}:`, error);
            }
        }

        return createdUsers;
    }

    async createTestCourses(users) {
        console.log('📚 Creating test courses...');
        
        const faculty = users.filter(u => u.role === 'faculty');
        const students = users.filter(u => u.role === 'student');
        
        const testCourses = [
            {
                id: 'course_001',
                name: 'Introduction to Programming',
                code: 'CS 101',
                description: 'Basic programming concepts and problem-solving techniques',
                department: 'Computer Science',
                semester: 'Fall 2024',
                year: 2024,
                instructorId: faculty[0].uid,
                instructorName: faculty[0].displayName,
                enrolledStudents: [students[0].uid, students[2].uid],
                maxStudents: 30,
                isActive: true,
                settings: {
                    allowLateSubmissions: false,
                    plagiarismThreshold: 0.3,
                    autoFlag: true
                }
            },
            {
                id: 'course_002',
                name: 'Introduction to Psychology',
                code: 'PSY 101',
                description: 'Fundamental concepts in psychology and human behavior',
                department: 'Psychology',
                semester: 'Fall 2024',
                year: 2024,
                instructorId: faculty[1].uid,
                instructorName: faculty[1].displayName,
                enrolledStudents: [students[0].uid, students[1].uid],
                maxStudents: 25,
                isActive: true,
                settings: {
                    allowLateSubmissions: true,
                    plagiarismThreshold: 0.25,
                    autoFlag: true
                }
            },
            {
                id: 'course_003',
                name: 'Data Structures',
                code: 'CS 202',
                description: 'Advanced data structures and algorithms',
                department: 'Computer Science',
                semester: 'Fall 2024',
                year: 2024,
                instructorId: faculty[0].uid,
                instructorName: faculty[0].displayName,
                enrolledStudents: [students[2].uid],
                maxStudents: 20,
                isActive: true,
                settings: {
                    allowLateSubmissions: false,
                    plagiarismThreshold: 0.2,
                    autoFlag: true
                }
            }
        ];

        const createdCourses = [];
        for (const courseData of testCourses) {
            try {
                await this.db.collection('courses').doc(courseData.id).set({
                    ...courseData,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                createdCourses.push(courseData);
                console.log(`✅ Created course: ${courseData.name} (${courseData.code})`);
            } catch (error) {
                console.error(`❌ Error creating course ${courseData.name}:`, error);
            }
        }

        return createdCourses;
    }

    async createTestAssignments(courses) {
        console.log('📝 Creating test assignments...');
        
        const testAssignments = [
            // CS 101 Assignments
            {
                id: 'assignment_001',
                title: 'Hello World Program',
                description: 'Create your first program that prints "Hello, World!"',
                courseId: 'course_001',
                courseName: 'Introduction to Programming',
                instructorId: 'faculty_001',
                dueDate: new Date('2024-10-15'),
                maxPoints: 100,
                submissionType: 'file',
                allowedFileTypes: ['.py', '.java', '.cpp'],
                isActive: true,
                settings: {
                    plagiarismCheck: true,
                    similarityThreshold: 0.3,
                    allowLateSubmissions: false
                }
            },
            {
                id: 'assignment_002',
                title: 'Control Structures',
                description: 'Implement loops and conditional statements',
                courseId: 'course_001',
                courseName: 'Introduction to Programming',
                instructorId: 'faculty_001',
                dueDate: new Date('2024-10-22'),
                maxPoints: 150,
                submissionType: 'file',
                allowedFileTypes: ['.py', '.java', '.cpp'],
                isActive: true,
                settings: {
                    plagiarismCheck: true,
                    similarityThreshold: 0.3,
                    allowLateSubmissions: false
                }
            },
            // PSY 101 Assignments
            {
                id: 'assignment_003',
                title: 'Research Paper',
                description: 'Write a 5-page research paper on cognitive psychology',
                courseId: 'course_002',
                courseName: 'Introduction to Psychology',
                instructorId: 'faculty_002',
                dueDate: new Date('2024-10-20'),
                maxPoints: 200,
                submissionType: 'file',
                allowedFileTypes: ['.pdf', '.doc', '.docx'],
                isActive: true,
                settings: {
                    plagiarismCheck: true,
                    similarityThreshold: 0.25,
                    allowLateSubmissions: true
                }
            },
            // CS 202 Assignments
            {
                id: 'assignment_004',
                title: 'Binary Search Tree Implementation',
                description: 'Implement a binary search tree with insert, delete, and search operations',
                courseId: 'course_003',
                courseName: 'Data Structures',
                instructorId: 'faculty_001',
                dueDate: new Date('2024-10-25'),
                maxPoints: 250,
                submissionType: 'file',
                allowedFileTypes: ['.py', '.java', '.cpp'],
                isActive: true,
                settings: {
                    plagiarismCheck: true,
                    similarityThreshold: 0.2,
                    allowLateSubmissions: false
                }
            }
        ];

        const createdAssignments = [];
        for (const assignmentData of testAssignments) {
            try {
                await this.db.collection('assignments').doc(assignmentData.id).set({
                    ...assignmentData,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                createdAssignments.push(assignmentData);
                console.log(`✅ Created assignment: ${assignmentData.title}`);
            } catch (error) {
                console.error(`❌ Error creating assignment ${assignmentData.title}:`, error);
            }
        }

        return createdAssignments;
    }

    async createTestSubmissions(users, assignments) {
        console.log('📤 Creating test submissions...');
        
        const students = users.filter(u => u.role === 'student');
        
        const testSubmissions = [
            {
                id: 'submission_001',
                assignmentId: 'assignment_001',
                courseId: 'course_001',
                studentId: 'student_001',
                studentName: 'Alex Thompson',
                studentEmail: 'alex.thompson@student.edu',
                content: 'print("Hello, World!")',
                submissionType: 'text',
                status: 'submitted',
                isLate: false,
                similarityScore: 0.15,
                grade: 95,
                feedback: 'Excellent work! Clean and correct implementation.'
            },
            {
                id: 'submission_002',
                assignmentId: 'assignment_001',
                courseId: 'course_001',
                studentId: 'student_003',
                studentName: 'James Brown',
                studentEmail: 'james.brown@student.edu',
                content: 'print("Hello, World!")',
                submissionType: 'text',
                status: 'flagged',
                isLate: false,
                similarityScore: 0.85,
                grade: null,
                feedback: ''
            },
            {
                id: 'submission_003',
                assignmentId: 'assignment_003',
                courseId: 'course_002',
                studentId: 'student_001',
                studentName: 'Alex Thompson',
                studentEmail: 'alex.thompson@student.edu',
                content: 'Research paper content about cognitive psychology...',
                submissionType: 'text',
                status: 'flagged',
                isLate: false,
                similarityScore: 0.45,
                grade: null,
                feedback: ''
            },
            {
                id: 'submission_004',
                assignmentId: 'assignment_003',
                courseId: 'course_002',
                studentId: 'student_002',
                studentName: 'Sarah Davis',
                studentEmail: 'sarah.davis@student.edu',
                content: 'Original research paper on cognitive psychology...',
                submissionType: 'text',
                status: 'submitted',
                isLate: false,
                similarityScore: 0.12,
                grade: 88,
                feedback: 'Good analysis, but could use more recent sources.'
            }
        ];

        const createdSubmissions = [];
        for (const submissionData of testSubmissions) {
            try {
                await this.db.collection('submissions').doc(submissionData.id).set({
                    ...submissionData,
                    submittedAt: firebase.firestore.FieldValue.serverTimestamp(),
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                createdSubmissions.push(submissionData);
                console.log(`✅ Created submission: ${submissionData.id} by ${submissionData.studentName}`);
            } catch (error) {
                console.error(`❌ Error creating submission ${submissionData.id}:`, error);
            }
        }

        return createdSubmissions;
    }

    async createTestFlags(submissions) {
        console.log('🚩 Creating test flags...');
        
        const flaggedSubmissions = submissions.filter(s => s.status === 'flagged');
        
        const testFlags = flaggedSubmissions.map((submission, index) => ({
            id: `flag_${String(index + 1).padStart(3, '0')}`,
            submissionId: submission.id,
            assignmentId: submission.assignmentId,
            courseId: submission.courseId,
            studentId: submission.studentId,
            studentName: submission.studentName,
            flagType: submission.similarityScore > 0.7 ? 'plagiarism' : 'suspicious_similarity',
            similarityScore: submission.similarityScore,
            matchedSources: [
                'Online Tutorial Website',
                'Previous Student Submission',
                'Academic Paper Database'
            ],
            confidence: submission.similarityScore,
            status: 'pending',
            priority: submission.similarityScore > 0.7 ? 'high' : 'medium',
            reviewerId: null,
            reviewerName: null,
            reviewNotes: '',
            resolution: null,
            evidence: [
                {
                    type: 'text_match',
                    source: 'Online Tutorial',
                    similarity: submission.similarityScore,
                    matchedText: 'Sample matched text...'
                }
            ],
            autoGenerated: true
        }));

        const createdFlags = [];
        for (const flagData of testFlags) {
            try {
                await this.db.collection('flags').doc(flagData.id).set({
                    ...flagData,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                createdFlags.push(flagData);
                console.log(`✅ Created flag: ${flagData.id} for ${flagData.studentName}`);
            } catch (error) {
                console.error(`❌ Error creating flag ${flagData.id}:`, error);
            }
        }

        return createdFlags;
    }

    async createTestAppeals(users, flags) {
        console.log('⚖️ Creating test appeals...');
        
        const testAppeals = [
            {
                id: 'appeal_001',
                flagId: flags[0]?.id || 'flag_001',
                submissionId: 'submission_003',
                studentId: 'student_001',
                studentName: 'Alex Thompson',
                studentEmail: 'alex.thompson@student.edu',
                reason: 'false_positive',
                description: 'I believe this is a false positive. The similarity is due to common academic terminology and proper citations.',
                evidence: [],
                status: 'submitted',
                reviewerId: null,
                reviewerName: null,
                reviewNotes: '',
                resolution: null,
                communicationHistory: [
                    {
                        type: 'appeal_created',
                        message: 'I believe this is a false positive. The similarity is due to common academic terminology and proper citations.',
                        author: 'Alex Thompson',
                        authorId: 'student_001',
                        timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    }
                ]
            }
        ];

        const createdAppeals = [];
        for (const appealData of testAppeals) {
            try {
                await this.db.collection('appeals').doc(appealData.id).set({
                    ...appealData,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                createdAppeals.push(appealData);
                console.log(`✅ Created appeal: ${appealData.id} by ${appealData.studentName}`);
            } catch (error) {
                console.error(`❌ Error creating appeal ${appealData.id}:`, error);
            }
        }

        return createdAppeals;
    }

    async createTestNotifications(users) {
        console.log('🔔 Creating test notifications...');
        
        const testNotifications = [
            {
                id: 'notification_001',
                type: 'flag_created',
                title: 'New Academic Integrity Flag',
                message: 'A plagiarism flag has been created for Alex Thompson',
                recipientId: 'faculty_002',
                senderId: 'system',
                data: { flagId: 'flag_001', submissionId: 'submission_003' },
                isRead: false,
                priority: 'normal'
            },
            {
                id: 'notification_002',
                type: 'appeal_created',
                title: 'New Appeal Submitted',
                message: 'Alex Thompson has submitted an appeal',
                recipientId: 'admin_001',
                senderId: 'student_001',
                data: { appealId: 'appeal_001', flagId: 'flag_001' },
                isRead: false,
                priority: 'normal'
            },
            {
                id: 'notification_003',
                type: 'assignment_graded',
                title: 'Assignment Graded',
                message: 'Your Hello World Program has been graded',
                recipientId: 'student_001',
                senderId: 'faculty_001',
                data: { assignmentId: 'assignment_001', grade: 95 },
                isRead: false,
                priority: 'normal'
            }
        ];

        const createdNotifications = [];
        for (const notificationData of testNotifications) {
            try {
                await this.db.collection('notifications').doc(notificationData.id).set({
                    ...notificationData,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                createdNotifications.push(notificationData);
                console.log(`✅ Created notification: ${notificationData.title}`);
            } catch (error) {
                console.error(`❌ Error creating notification ${notificationData.id}:`, error);
            }
        }

        return createdNotifications;
    }

    async clearAllTestData() {
        console.log('🧹 Clearing all test data...');
        
        const collections = ['users', 'courses', 'assignments', 'submissions', 'flags', 'appeals', 'notifications'];
        
        for (const collection of collections) {
            try {
                const snapshot = await this.db.collection(collection).get();
                const batch = this.db.batch();
                
                snapshot.docs.forEach(doc => {
                    batch.delete(doc.ref);
                });
                
                await batch.commit();
                console.log(`✅ Cleared ${collection} collection (${snapshot.size} documents)`);
            } catch (error) {
                console.error(`❌ Error clearing ${collection}:`, error);
            }
        }
        
        console.log('✅ All test data cleared');
    }
}

// Initialize and export
const testDataPopulator = new TestDataPopulator();

// Export for global access
window.testDataPopulator = testDataPopulator;
window.populateTestData = () => testDataPopulator.populateAllTestData();
window.clearTestData = () => testDataPopulator.clearAllTestData();

console.log('🔧 Test Data Populator loaded');