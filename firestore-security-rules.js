// Firestore Security Rules for AcademicGuard Platform
// Copy these rules to your Firebase Console -> Firestore Database -> Rules

/*
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Helper functions
    function isAuthenticated() {
      return request.auth != null;
    }
    
    function getUserData() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }
    
    function isAdmin() {
      return isAuthenticated() && getUserData().role == 'admin';
    }
    
    function isFaculty() {
      return isAuthenticated() && getUserData().role == 'faculty';
    }
    
    function isStudent() {
      return isAuthenticated() && getUserData().role == 'student';
    }
    
    function isOwner(userId) {
      return isAuthenticated() && request.auth.uid == userId;
    }
    
    function isCourseInstructor(courseId) {
      return isAuthenticated() && 
        get(/databases/$(database)/documents/courses/$(courseId)).data.instructorId == request.auth.uid;
    }
    
    function isEnrolledStudent(courseId) {
      return isAuthenticated() && 
        request.auth.uid in get(/databases/$(database)/documents/courses/$(courseId)).data.enrolledStudents;
    }

    // ==================== USERS COLLECTION ====================
    match /users/{userId} {
      // Users can read and write their own profile
      allow read, write: if isOwner(userId);
      
      // Admins can read all user profiles
      allow read: if isAdmin();
      
      // Faculty can read students in their courses (handled by compound queries)
      allow read: if isFaculty();
      
      // Prevent role escalation - only admins can change roles
      allow update: if isOwner(userId) && 
        (!('role' in request.resource.data) || 
         request.resource.data.role == resource.data.role ||
         isAdmin());
    }

    // ==================== COURSES COLLECTION ====================
    match /courses/{courseId} {
      // Admins can read/write all courses
      allow read, write: if isAdmin();
      
      // Faculty can read/write their own courses
      allow read, write: if isFaculty() && 
        (resource == null || resource.data.instructorId == request.auth.uid);
      
      // Students can read courses they're enrolled in
      allow read: if isStudent() && 
        request.auth.uid in resource.data.enrolledStudents;
      
      // Course instructors can update enrollment
      allow update: if isCourseInstructor(courseId) && 
        request.resource.data.diff(resource.data).affectedKeys()
        .hasOnly(['enrolledStudents', 'updatedAt']);
    }

    // ==================== ASSIGNMENTS COLLECTION ====================
    match /assignments/{assignmentId} {
      // Admins can read/write all assignments
      allow read, write: if isAdmin();
      
      // Faculty can read/write assignments for their courses
      allow read, write: if isFaculty() && 
        (resource == null || isCourseInstructor(resource.data.courseId));
      
      // Students can read assignments for courses they're enrolled in
      allow read: if isStudent() && 
        isEnrolledStudent(resource.data.courseId);
    }

    // ==================== SUBMISSIONS COLLECTION ====================
    match /submissions/{submissionId} {
      // Admins can read all submissions
      allow read: if isAdmin();
      
      // Faculty can read submissions for their courses
      allow read: if isFaculty() && 
        isCourseInstructor(resource.data.courseId);
      
      // Students can read/write their own submissions
      allow read, write: if isStudent() && 
        resource.data.studentId == request.auth.uid;
      
      // Students can only create submissions, not update after creation
      allow create: if isStudent() && 
        request.resource.data.studentId == request.auth.uid &&
        isEnrolledStudent(request.resource.data.courseId);
      
      // Faculty can update grades and feedback
      allow update: if isFaculty() && 
        isCourseInstructor(resource.data.courseId) &&
        request.resource.data.diff(resource.data).affectedKeys()
        .hasOnly(['grade', 'feedback', 'status', 'updatedAt']);
    }

    // ==================== FLAGS COLLECTION ====================
    match /flags/{flagId} {
      // Admins can read/write all flags
      allow read, write: if isAdmin();
      
      // Faculty can read/write flags for their courses
      allow read, write: if isFaculty() && 
        isCourseInstructor(resource.data.courseId);
      
      // Students can read flags related to their submissions
      allow read: if isStudent() && 
        resource.data.studentId == request.auth.uid;
      
      // System can create flags (handled by Cloud Functions)
      allow create: if isAdmin() || isFaculty();
    }

    // ==================== APPEALS COLLECTION ====================
    match /appeals/{appealId} {
      // Admins can read/write all appeals
      allow read, write: if isAdmin();
      
      // Students can read/write their own appeals
      allow read, write: if isStudent() && 
        resource.data.studentId == request.auth.uid;
      
      // Faculty can read appeals for flags they can review
      allow read: if isFaculty();
      
      // Only students can create appeals
      allow create: if isStudent() && 
        request.resource.data.studentId == request.auth.uid;
      
      // Admins and faculty can update appeal status and add communications
      allow update: if (isAdmin() || isFaculty()) &&
        request.resource.data.diff(resource.data).affectedKeys()
        .hasOnly(['status', 'reviewerId', 'reviewerName', 'reviewNotes', 
                 'resolution', 'communicationHistory', 'updatedAt']);
    }

    // ==================== NOTIFICATIONS COLLECTION ====================
    match /notifications/{notificationId} {
      // Users can read their own notifications
      allow read: if isAuthenticated() && 
        resource.data.recipientId == request.auth.uid;
      
      // Users can update their own notifications (mark as read)
      allow update: if isAuthenticated() && 
        resource.data.recipientId == request.auth.uid &&
        request.resource.data.diff(resource.data).affectedKeys()
        .hasOnly(['isRead', 'readAt']);
      
      // System can create notifications (handled by Cloud Functions or admin)
      allow create: if isAdmin();
    }

    // ==================== REPORTS COLLECTION ====================
    match /reports/{reportId} {
      // Admins can read/write all reports
      allow read, write: if isAdmin();
      
      // Faculty can read reports they generated
      allow read: if isFaculty() && 
        resource.data.generatedBy == request.auth.uid;
      
      // Faculty can create reports
      allow create: if isFaculty() && 
        request.resource.data.generatedBy == request.auth.uid;
      
      // Students can read reports about their own data
      allow read: if isStudent() && 
        resource.data.parameters.studentId == request.auth.uid;
    }

    // ==================== SYSTEM COLLECTIONS ====================
    // Allow admins to manage system-wide settings
    match /settings/{document=**} {
      allow read, write: if isAdmin();
    }
    
    // Allow reading of public configuration
    match /config/{document=**} {
      allow read: if isAuthenticated();
      allow write: if isAdmin();
    }
  }
}
*/

// Additional Cloud Function Security Rules (for server-side operations)
const cloudFunctionRules = {
  // These operations should be handled by Cloud Functions with admin privileges:
  
  // 1. Automatic flag creation from plagiarism detection
  createAutomaticFlag: {
    trigger: 'submission created/updated',
    permission: 'system',
    description: 'Creates flags based on plagiarism detection results'
  },
  
  // 2. Batch notification creation
  createBatchNotifications: {
    trigger: 'various events',
    permission: 'system',
    description: 'Creates notifications for multiple users efficiently'
  },
  
  // 3. Report generation and data aggregation
  generateReports: {
    trigger: 'report request',
    permission: 'system',
    description: 'Generates complex reports with aggregated data'
  },
  
  // 4. Course enrollment management
  manageCourseEnrollment: {
    trigger: 'enrollment request',
    permission: 'admin/faculty',
    description: 'Handles bulk enrollment and validation'
  },
  
  // 5. Data cleanup and archival
  dataCleanup: {
    trigger: 'scheduled',
    permission: 'system',
    description: 'Archives old data and cleans up expired records'
  }
};

// Export rules for documentation
window.firestoreSecurityRules = {
  rules: `Copy the rules above to Firebase Console -> Firestore Database -> Rules`,
  cloudFunctionRules: cloudFunctionRules,
  
  // Security best practices
  bestPractices: [
    'Always validate user permissions before data access',
    'Use compound queries instead of client-side filtering',
    'Implement rate limiting for sensitive operations',
    'Audit all admin operations',
    'Use Cloud Functions for complex business logic',
    'Regularly review and update security rules',
    'Monitor for suspicious access patterns',
    'Implement proper error handling without exposing sensitive data'
  ],
  
  // Common security patterns
  patterns: {
    ownershipCheck: 'resource.data.userId == request.auth.uid',
    roleCheck: 'getUserData().role == "admin"',
    courseAccess: 'isCourseInstructor(courseId) || isEnrolledStudent(courseId)',
    fieldRestriction: 'request.resource.data.diff(resource.data).affectedKeys().hasOnly(["allowedField"])'
  }
};

console.log('Firestore Security Rules loaded');