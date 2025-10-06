// Quick Fix for Dashboard Functionality Without Firestore Indexes
// This script modifies queries to work without composite indexes

console.log('🔧 Loading Quick Fix for Firestore Index Requirements...');

// Override the problematic query functions to use simpler queries
function applyQuickFixes() {
    console.log('🛠️ Applying quick fixes for index requirements...');
    
    // Fix Student Pages Data queries
    if (window.studentPagesData) {
        // Override getStudentCourses to avoid index requirement
        window.studentPagesData.getStudentCourses = async function() {
            try {
                const userId = this.currentUser?.id;
                if (!userId) return [];

                console.log('📚 Fetching student courses (no-index version)...');
                
                // Get all courses first, then filter client-side
                const snapshot = await this.db.collection('courses').get();
                
                const courses = [];
                for (const doc of snapshot.docs) {
                    const courseData = { id: doc.id, ...doc.data() };
                    
                    // Check if student is enrolled and course is active
                    if (courseData.enrolledStudents?.includes(userId) && courseData.isActive !== false) {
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
                console.error('Error fetching student courses (no-index):', error);
                return [];
            }
        };

        // Override getStudentSubmissions to avoid index requirement
        window.studentPagesData.getStudentSubmissions = async function() {
            try {
                const userId = this.currentUser?.id;
                if (!userId) return [];

                console.log('📤 Fetching student submissions (no-index version)...');
                
                // Get all submissions for this student (simple query)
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

                // Sort client-side by submission date
                return submissions.sort((a, b) => {
                    const dateA = a.submittedAt?.toDate?.() || new Date(0);
                    const dateB = b.submittedAt?.toDate?.() || new Date(0);
                    return dateB - dateA;
                });
            } catch (error) {
                console.error('Error fetching student submissions (no-index):', error);
                return [];
            }
        };

        // Override getRecentActivity to use mock data
        window.studentPagesData.getRecentActivity = function() {
            console.log('📋 Using mock activity data (no-index version)...');
            return Promise.resolve(this.generateMockActivity());
        };

        console.log('✅ Student dashboard queries fixed');
    }

    // Fix Faculty Pages Data queries
    if (window.facultyPagesData) {
        // Override getFacultyFlags to avoid complex queries
        window.facultyPagesData.getFacultyFlags = async function() {
            try {
                const userId = this.currentUser?.id;
                if (!userId) return [];

                console.log('🚩 Fetching faculty flags (no-index version)...');

                // Get faculty courses first
                const coursesSnapshot = await this.db.collection('courses')
                    .where('instructorId', '==', userId)
                    .get();

                const courseIds = coursesSnapshot.docs.map(doc => doc.id);
                const coursesMap = new Map();
                coursesSnapshot.docs.forEach(doc => {
                    coursesMap.set(doc.id, doc.data());
                });

                if (courseIds.length === 0) return [];

                // Get all flags, then filter client-side
                const flagsSnapshot = await this.db.collection('flags').get();
                
                const flags = [];
                flagsSnapshot.docs.forEach(doc => {
                    const flagData = { id: doc.id, ...doc.data() };
                    
                    // Check if this flag belongs to instructor's courses
                    if (courseIds.includes(flagData.courseId)) {
                        const courseData = coursesMap.get(flagData.courseId);
                        flagData.courseName = courseData?.name || 'Unknown Course';
                        flagData.courseCode = courseData?.code || 'Unknown';
                        flagData.createdAt = flagData.createdAt?.toDate?.() || new Date();
                        flags.push(flagData);
                    }
                });

                return flags.sort((a, b) => b.createdAt - a.createdAt);
            } catch (error) {
                console.error('Error fetching faculty flags (no-index):', error);
                return [];
            }
        };

        console.log('✅ Faculty dashboard queries fixed');
    }

    // Fix Admin Dashboard Data queries
    if (window.adminDashboardData) {
        // Override getRecentFlags to use simple query
        window.adminDashboardData.getRecentFlags = async function(limit = 10) {
            try {
                console.log('🚩 Fetching recent flags (no-index version)...');
                
                // Get all flags, then sort and limit client-side
                const snapshot = await this.db.collection('flags').get();

                const flags = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data(),
                    createdAt: doc.data().createdAt?.toDate?.() || new Date()
                }));

                // Sort by creation date and limit
                return flags
                    .sort((a, b) => b.createdAt - a.createdAt)
                    .slice(0, limit);
            } catch (error) {
                console.error('Error fetching recent flags (no-index):', error);
                return [];
            }
        };

        console.log('✅ Admin dashboard queries fixed');
    }

    console.log('🎉 All quick fixes applied successfully!');
}

// Apply fixes when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyQuickFixes);
} else {
    applyQuickFixes();
}

// Also apply fixes after a delay to ensure all modules are loaded
setTimeout(applyQuickFixes, 1000);

// Export for manual application
window.applyQuickFixes = applyQuickFixes;

console.log('✅ Quick Fix script loaded - Dashboard should work without indexes');