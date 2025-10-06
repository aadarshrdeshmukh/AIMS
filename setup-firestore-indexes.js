// Firestore Index Setup Guide for AcademicGuard
// This script provides the necessary Firestore security rules and index configurations

console.log('🔧 Firestore Setup Guide for AcademicGuard');

// ==================== SECURITY RULES ====================
const FIRESTORE_SECURITY_RULES = `
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection - users can read/write their own data, admins can read all
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
      allow read: if request.auth != null && 
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    // Courses collection - role-based access
    match /courses/{courseId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && 
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        (get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin' ||
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'faculty');
    }
    
    // Assignments collection - instructors and students can read, instructors can write
    match /assignments/{assignmentId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && 
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        (get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin' ||
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'faculty');
    }
    
    // Submissions collection - students can write their own, faculty/admin can read
    match /submissions/{submissionId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null && 
        request.auth.uid == resource.data.studentId;
      allow update: if request.auth != null && 
        (request.auth.uid == resource.data.studentId ||
         exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
         (get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin' ||
          get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'faculty'));
    }
    
    // Flags collection - faculty and admin can read/write
    match /flags/{flagId} {
      allow read, write: if request.auth != null && 
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        (get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin' ||
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'faculty');
      allow read: if request.auth != null && 
        request.auth.uid == resource.data.studentId;
    }
    
    // Appeals collection - students can create/read their own, admin can read/write all
    match /appeals/{appealId} {
      allow read: if request.auth != null && 
        (request.auth.uid == resource.data.studentId ||
         exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin');
      allow create: if request.auth != null && 
        request.auth.uid == request.resource.data.studentId;
      allow update: if request.auth != null && 
        (request.auth.uid == resource.data.studentId ||
         exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin');
    }
    
    // Notifications collection - users can read their own
    match /notifications/{notificationId} {
      allow read: if request.auth != null && 
        request.auth.uid == resource.data.recipientId;
      allow write: if request.auth != null && 
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        (get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin' ||
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'faculty');
    }
    
    // Activity log - users can read their own, admin can read all
    match /activity_log/{activityId} {
      allow read: if request.auth != null && 
        (request.auth.uid == resource.data.userId ||
         exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin');
      allow write: if request.auth != null;
    }
  }
}
`;

// ==================== REQUIRED INDEXES ====================
const REQUIRED_INDEXES = [
  {
    collection: 'submissions',
    fields: [
      { field: 'studentId', order: 'ASCENDING' },
      { field: 'submittedAt', order: 'DESCENDING' }
    ],
    description: 'For student submissions ordered by submission date'
  },
  {
    collection: 'courses',
    fields: [
      { field: 'enrolledStudents', arrayConfig: 'CONTAINS' },
      { field: 'isActive', order: 'ASCENDING' },
      { field: 'createdAt', order: 'DESCENDING' }
    ],
    description: 'For student courses filtered by enrollment and active status'
  },
  {
    collection: 'activity_log',
    fields: [
      { field: 'userId', order: 'ASCENDING' },
      { field: 'createdAt', order: 'DESCENDING' }
    ],
    description: 'For user activity log ordered by date'
  },
  {
    collection: 'assignments',
    fields: [
      { field: 'courseId', order: 'ASCENDING' },
      { field: 'isActive', order: 'ASCENDING' },
      { field: 'createdAt', order: 'DESCENDING' }
    ],
    description: 'For course assignments filtered by active status'
  },
  {
    collection: 'flags',
    fields: [
      { field: 'courseId', order: 'ASCENDING' },
      { field: 'status', order: 'ASCENDING' },
      { field: 'createdAt', order: 'DESCENDING' }
    ],
    description: 'For course flags filtered by status'
  },
  {
    collection: 'flags',
    fields: [
      { field: 'status', order: 'ASCENDING' },
      { field: 'priority', order: 'DESCENDING' },
      { field: 'createdAt', order: 'DESCENDING' }
    ],
    description: 'For flags ordered by priority and date'
  },
  {
    collection: 'notifications',
    fields: [
      { field: 'recipientId', order: 'ASCENDING' },
      { field: 'isRead', order: 'ASCENDING' },
      { field: 'createdAt', order: 'DESCENDING' }
    ],
    description: 'For user notifications filtered by read status'
  }
];

// ==================== SETUP FUNCTIONS ====================

function displaySecurityRules() {
  console.log('\n📋 FIRESTORE SECURITY RULES');
  console.log('Copy and paste these rules into Firebase Console > Firestore > Rules:');
  console.log('\n' + FIRESTORE_SECURITY_RULES);
}

function displayIndexInstructions() {
  console.log('\n🔍 REQUIRED FIRESTORE INDEXES');
  console.log('Create these indexes in Firebase Console > Firestore > Indexes:\n');
  
  REQUIRED_INDEXES.forEach((index, i) => {
    console.log(`${i + 1}. ${index.description}`);
    console.log(`   Collection: ${index.collection}`);
    console.log('   Fields:');
    index.fields.forEach(field => {
      if (field.arrayConfig) {
        console.log(`     - ${field.field} (Array: ${field.arrayConfig})`);
      } else {
        console.log(`     - ${field.field} (${field.order})`);
      }
    });
    console.log('');
  });
}

function generateFirebaseCLICommands() {
  console.log('\n🚀 FIREBASE CLI COMMANDS');
  console.log('Run these commands if you have Firebase CLI installed:\n');
  
  console.log('# Deploy security rules');
  console.log('firebase deploy --only firestore:rules\n');
  
  console.log('# Create indexes (requires firestore.indexes.json file)');
  console.log('firebase deploy --only firestore:indexes\n');
}

function generateIndexesJSON() {
  console.log('\n📄 FIRESTORE.INDEXES.JSON');
  console.log('Create this file in your project root for Firebase CLI:\n');
  
  const indexesConfig = {
    indexes: REQUIRED_INDEXES.map(index => ({
      collectionGroup: index.collection,
      queryScope: 'COLLECTION',
      fields: index.fields.map(field => {
        if (field.arrayConfig) {
          return {
            fieldPath: field.field,
            arrayConfig: field.arrayConfig
          };
        } else {
          return {
            fieldPath: field.field,
            order: field.order
          };
        }
      })
    })),
    fieldOverrides: []
  };
  
  console.log(JSON.stringify(indexesConfig, null, 2));
}

// ==================== AUTOMATED SETUP ====================

async function setupFirestoreIndexes() {
  console.log('\n🔧 AUTOMATED FIRESTORE SETUP');
  
  if (typeof firebase === 'undefined' || !window.db) {
    console.error('❌ Firebase not initialized. Please ensure Firebase is loaded first.');
    return;
  }
  
  console.log('✅ Firebase detected');
  console.log('📝 Note: Indexes must be created manually in Firebase Console');
  console.log('🔗 The error messages in console contain direct links to create indexes');
  
  // Display helpful information
  displayIndexInstructions();
  displaySecurityRules();
  generateFirebaseCLICommands();
  generateIndexesJSON();
}

// ==================== EXPORT FUNCTIONS ====================

// Make functions available globally
window.setupFirestoreIndexes = setupFirestoreIndexes;
window.displaySecurityRules = displaySecurityRules;
window.displayIndexInstructions = displayIndexInstructions;

// Auto-run setup instructions
if (typeof window !== 'undefined') {
  console.log('\n🔧 Firestore Setup Guide Loaded');
  console.log('Run setupFirestoreIndexes() to see setup instructions');
  
  // Auto-display instructions after a delay
  setTimeout(() => {
    setupFirestoreIndexes();
  }, 2000);
}

console.log('✅ Firestore setup guide loaded successfully');