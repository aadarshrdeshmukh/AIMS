# AcademicGuard - Academic Integrity Platform

AcademicGuard is a comprehensive web application designed to help educational institutions detect and manage academic integrity violations including plagiarism, contract cheating, and suspicious exam behavior.

## 🎯 One-line Product Summary

A web app that helps institutions detect and manage academic integrity violations via automated pattern-detection, human review, and role-specific workflows.

## 👥 Users / Roles & Responsibilities

### Admin
- Manage institution settings, users & roles
- Configure system-wide rules and thresholds
- View system health, reports, and audit logs
- Handle appeals and API key management

### Faculty (Instructor / TA)
- Upload assignments and configure integrity checks
- Review flagged submissions
- Communicate with students
- Initiate appeals when necessary

### Student
- Submit assignments
- View submission history and similarity reports
- Start appeals
- Access resources about academic integrity

## 🚀 Key Features

### Core MVP Features
- **Landing & Marketing Pages** - Role-based login (email/password, SSO, guest demo)
- **Dashboard** - Role-specific dashboards for Admin, Faculty, and Student
- **Assignment Submission** - File upload and text paste interface
- **Automated Scanning** - Integration with pattern detection algorithms
- **Flag Review** - Side-by-side comparison with highlighted matches
- **Notifications** - In-app messaging and alerts
- **Reporting** - CSV export functionality
- **Accessibility** - Responsive design with keyboard navigation

### Detection Algorithms
- Shingling + MinHash + Jaccard similarity for text matching
- TF-IDF + Cosine Similarity for approximate matches
- Sequence-based detection (Levenshtein distance) for paraphrasing
- Stylometry analysis for contract cheating detection
- AST comparators for code submissions
- Transformer embeddings for semantic similarity

## 🎨 Design & UI

### Visual Language
- Clean, institutional but modern design
- Generous whitespace and 2-column layouts
- Card-based lists with soft shadows and rounded corners
- 8px grid system for consistent spacing

### Color Palette
- Primary: Deep blue (#4a90e2) for trust and professionalism
- Secondary: Teal (#00c6ff) for technology and innovation
- Success: Green (#50c878) for positive actions
- Warning: Amber (#ffc107) for caution
- Danger: Red (#dc3545) for critical alerts
- Neutral: Grayscale for backgrounds and text

### Typography
- Inter font family for modern, readable UI
- Clear hierarchy: 20px headings, 16px body, 14px UI text
- Responsive scaling for all device sizes

## 🗂️ File Structure

```
academic-integrity-app/
├── pages/
│   ├── index.html          # Landing page
│   ├── features.html       # Features overview
│   ├── about.html          # About page
│   ├── login.html          # Authentication page
│   ├── admin/
│   │   └── dashboard.html  # Admin dashboard
│   ├── faculty/
│   │   └── dashboard.html  # Faculty dashboard
│   └── student/
│       └── dashboard.html  # Student dashboard
├── assets/
│   ├── styles.css          # Main stylesheet
│   ├── logo.svg            # Brand logo
│   ├── illustration.svg    # Decorative illustrations
│   ├── profile1.png        # Profile images
│   └── profile2.png
├── firebase-config.js      # Firebase configuration
├── auth.js                 # Main authentication system
├── dashboard-auth.js       # Dashboard protection
├── auth-utils.js          # Authentication utilities
├── auth-demo.html         # Authentication demo page
├── AUTH_README.md         # Authentication documentation
└── README.md              # This file
```

## 🌐 Pages & Navigation

1. **Landing Page** - Product value proposition and CTAs
2. **Features Page** - Detailed feature descriptions
3. **About Page** - Mission, team, and values
4. **Login Page** - Role selection and authentication
5. **Dashboard** - Role-specific overview and quick actions
6. **Case Review** - Detailed submission analysis interface

## 🛠️ Technical Implementation

### Frontend
- Pure HTML/CSS/JS (Single Page App architecture)
- Responsive design for all device sizes
- Accessible with proper semantic markup
- Modern CSS features (Grid, Flexbox, Custom Properties)

### Backend Integration
- **Firebase Authentication** - Complete user management system with email/password and Google OAuth
- **Firestore** - Real-time data storage for user profiles and application data
- **Role-based Access Control** - Automatic dashboard routing and content filtering
- **Session Management** - Persistent authentication across browser sessions
- **Cloud Storage** - File uploads for assignments and documents (planned)

## 📱 Responsive Design

- Desktop: Two-column layouts for review pages
- Tablet: Adaptive grids and flexible components
- Mobile: Single column with floating action buttons
- Touch-friendly interface with appropriate tap targets

## 🔒 Security & Privacy

- **Role-based Access Control** - Automatic dashboard routing and content filtering based on user roles
- **Firebase Authentication** - Industry-standard authentication with email/password and Google OAuth
- **Session Management** - Secure token handling with automatic refresh
- **Input Validation** - Client and server-side validation for all user inputs
- **Error Handling** - Comprehensive error messages without exposing sensitive information
- **HTTPS Only** - All authentication requires secure connections
- **Data Encryption** - Firestore handles encryption at rest and in transit
- **Compliance Ready** - Architecture supports FERPA and GDPR requirements

## 🔐 Authentication System

The platform includes a comprehensive Firebase authentication system with:

### Features
- **Multiple Sign-in Methods**: Email/password and Google OAuth
- **Role Management**: Admin, Faculty, and Student roles with appropriate access control
- **Session Persistence**: Maintains login state across browser sessions
- **Real-time Monitoring**: Instant authentication state updates
- **Password Reset**: Email-based password recovery
- **Profile Management**: User profile updates and password changes

### Quick Start
1. Configure Firebase project credentials in `firebase-config.js`
2. Enable Authentication and Firestore in Firebase Console
3. Set up Google OAuth (optional)
4. Deploy and test with `auth-demo.html`

See `AUTH_README.md` for detailed setup instructions and API documentation.

## 🧪 Testing & QA

- Cross-browser compatibility testing
- Accessibility audits (WCAG AA compliance)
- Performance optimization for large file handling
- End-to-end workflow testing for all roles

## 🚀 Deployment

The application can be deployed to any static hosting service:
- GitHub Pages
- Netlify
- Vercel
- Traditional web servers

## 📈 Success Metrics

- Average time from submission to scan result: < 5 minutes
- % of submissions flagged and confirmed after human review
- Reviewer throughput: avg cases closed per reviewer per day
- Student appeal rate and resolution time

## 🤝 Contributing

This project is designed as a frontend template for academic integrity platforms. Contributions are welcome for:
- UI/UX improvements
- Additional features
- Accessibility enhancements
- Performance optimizations

## 📄 License

This project is open source and available under the MIT License.

## 🙏 Acknowledgments

Special thanks to educational institutions and faculty who provided insights into academic integrity challenges and requirements.