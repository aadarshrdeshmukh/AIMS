// Firebase Configuration for AcademicGuard
// Updated configuration - make sure this matches your Firebase project

// Check if Firebase is already initialized to prevent duplicate initialization
if (!firebase.apps.length) {
    const firebaseConfig = {
        apiKey: "AIzaSyCSg1K1xNMmvnnkDic6PAAO5E-BjSC6nhY",
        authDomain: "academicguard.firebaseapp.com",
        projectId: "academicguard",
        storageBucket: "academicguard.firebasestorage.app",
        messagingSenderId: "193597887663",
        appId: "1:193597887663:web:840436c5b6c95709c5705a"
    };

    // Initialize Firebase
    firebase.initializeApp(firebaseConfig);
    console.log('Firebase initialized with config:', firebaseConfig);
} else {
    console.log('Firebase already initialized');
}

// Initialize Firebase services
const auth = firebase.auth();
const db = firebase.firestore();

// Configure Google Auth Provider
const googleProvider = new firebase.auth.GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');

// Export for global access
window.auth = auth;
window.db = db;
window.googleProvider = googleProvider;

// Debug: Log the current configuration
console.log('Firebase services initialized');
console.log('Auth service:', auth);
console.log('Firestore service:', db);

// Verify the API key is being used correctly
const currentApp = firebase.app();
console.log('Current Firebase app options:', currentApp.options);