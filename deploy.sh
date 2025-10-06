#!/bin/bash

# AcademicGuard Firebase Deployment Script
# Automated deployment with error checking and validation

echo "🚀 Starting AcademicGuard Firebase Deployment..."
echo "================================================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Firebase CLI is installed
print_status "Checking Firebase CLI installation..."
if ! command -v firebase &> /dev/null; then
    print_error "Firebase CLI is not installed!"
    echo "Please install it with: npm install -g firebase-tools"
    exit 1
fi

print_success "Firebase CLI found: $(firebase --version)"

# Check if user is logged in
print_status "Checking Firebase authentication..."
if ! firebase projects:list &> /dev/null; then
    print_error "Not logged in to Firebase!"
    echo "Please run: firebase login"
    exit 1
fi

print_success "Firebase authentication verified"

# Check if project exists
print_status "Verifying Firebase project..."
if ! firebase use --add academicguard &> /dev/null; then
    print_warning "Setting project to academicguard..."
    firebase use academicguard
fi

print_success "Using Firebase project: academicguard"

# Pre-deployment checks
print_status "Running pre-deployment checks..."

# Check if required files exist
required_files=("firebase.json" "firestore.rules" "firestore.indexes.json" "index.html" "404.html" "pages/index.html")
for file in "${required_files[@]}"; do
    if [ ! -f "$file" ]; then
        print_error "Required file missing: $file"
        exit 1
    fi
done

print_success "All required files present"

# Check if Firebase config is valid
if [ ! -f "firebase-config.js" ]; then
    print_error "Firebase configuration file missing: firebase-config.js"
    exit 1
fi

# Validate Firebase config
if ! grep -q "academicguard" firebase-config.js; then
    print_warning "Firebase config may not be set to academicguard project"
fi

print_success "Firebase configuration validated"

# Build step (if needed)
print_status "Preparing files for deployment..."

# Remove test files from deployment
if [ -f "test-dashboard.html" ]; then
    print_status "Test files will be excluded from deployment (configured in firebase.json)"
fi

print_success "Files prepared for deployment"

# Verify directory structure
print_status "Verifying directory structure..."
if [ ! -f "index.html" ]; then
    print_error "Root index.html missing - this will cause 404 errors"
    exit 1
fi

if [ ! -f "404.html" ]; then
    print_warning "404.html missing - users will see default Firebase 404 page"
fi

if [ ! -d "assets" ]; then
    print_error "Assets directory missing - CSS and images won't load"
    exit 1
fi

print_success "Directory structure verified"

# Deploy Firestore rules and indexes first
print_status "Deploying Firestore rules and indexes..."
if firebase deploy --only firestore; then
    print_success "Firestore rules and indexes deployed successfully"
else
    print_error "Failed to deploy Firestore configuration"
    exit 1
fi

# Deploy hosting
print_status "Deploying hosting files..."
if firebase deploy --only hosting; then
    print_success "Hosting deployed successfully"
else
    print_error "Failed to deploy hosting"
    exit 1
fi

# Get deployment URLs
print_status "Retrieving deployment information..."
PROJECT_ID=$(firebase use)
HOSTING_URL="https://${PROJECT_ID}.web.app"
FIREBASE_URL="https://${PROJECT_ID}.firebaseapp.com"

echo ""
echo "🎉 Deployment Completed Successfully!"
echo "===================================="
echo ""
print_success "Primary URL: $HOSTING_URL"
print_success "Firebase URL: $FIREBASE_URL"
echo ""

# Post-deployment verification
print_status "Running post-deployment verification..."

# Check if site is accessible
if curl -s --head "$HOSTING_URL" | head -n 1 | grep -q "200 OK"; then
    print_success "Site is accessible and responding"
else
    print_warning "Site may not be fully accessible yet (DNS propagation can take a few minutes)"
fi

# Display next steps
echo ""
echo "📋 Next Steps:"
echo "=============="
echo "1. 🌐 Visit your deployed site: $HOSTING_URL"
echo "2. 🔐 Test authentication with your Firebase project"
echo "3. 📊 Verify all dashboards are working correctly"
echo "4. 👥 Share the URL with your users"
echo ""

# Display useful commands
echo "🔧 Useful Commands:"
echo "=================="
echo "• View deployment status: firebase hosting:sites:list"
echo "• Check logs: firebase functions:log"
echo "• Redeploy: ./deploy.sh"
echo "• Local testing: python3 -m http.server 8080"
echo ""

# Display monitoring info
echo "📈 Monitoring:"
echo "============="
echo "• Firebase Console: https://console.firebase.google.com/project/$PROJECT_ID"
echo "• Hosting Dashboard: https://console.firebase.google.com/project/$PROJECT_ID/hosting"
echo "• Firestore Database: https://console.firebase.google.com/project/$PROJECT_ID/firestore"
echo ""

print_success "Deployment script completed successfully!"
echo "Your AcademicGuard dashboard is now live at: $HOSTING_URL"