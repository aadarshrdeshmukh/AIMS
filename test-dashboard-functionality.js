// Dashboard Functionality Test Script
// Tests all dashboard data fetching and display functionality

class DashboardTester {
    constructor() {
        this.testResults = [];
        this.init();
    }

    async init() {
        console.log('🧪 Starting Dashboard Functionality Tests...');
        
        // Wait for Firebase to be ready
        await this.waitForFirebase();
        
        // Run all tests
        await this.runAllTests();
        
        // Display results
        this.displayResults();
    }

    async waitForFirebase() {
        return new Promise((resolve) => {
            const checkFirebase = () => {
                if (typeof firebase !== 'undefined' && window.db) {
                    console.log('✅ Firebase is ready');
                    resolve();
                } else {
                    setTimeout(checkFirebase, 100);
                }
            };
            checkFirebase();
        });
    }

    async runAllTests() {
        const tests = [
            { name: 'Firebase Configuration', test: () => this.testFirebaseConfig() },
            { name: 'Authentication System', test: () => this.testAuthSystem() },
            { name: 'Database Connection', test: () => this.testDatabaseConnection() },
            { name: 'Admin Dashboard Data', test: () => this.testAdminDashboardData() },
            { name: 'Faculty Dashboard Data', test: () => this.testFacultyDashboardData() },
            { name: 'Student Dashboard Data', test: () => this.testStudentDashboardData() },
            { name: 'Data Fetching Performance', test: () => this.testDataFetchingPerformance() }
        ];

        for (const test of tests) {
            try {
                console.log(`🔍 Testing: ${test.name}`);
                const result = await test.test();
                this.testResults.push({
                    name: test.name,
                    status: 'PASS',
                    result: result,
                    error: null
                });
                console.log(`✅ ${test.name}: PASSED`);
            } catch (error) {
                this.testResults.push({
                    name: test.name,
                    status: 'FAIL',
                    result: null,
                    error: error.message
                });
                console.error(`❌ ${test.name}: FAILED - ${error.message}`);
            }
        }
    }

    async testFirebaseConfig() {
        // Test Firebase configuration
        if (!firebase.apps.length) {
            throw new Error('Firebase not initialized');
        }

        const app = firebase.app();
        if (!app.options.apiKey) {
            throw new Error('Firebase API key not configured');
        }

        if (!app.options.projectId) {
            throw new Error('Firebase project ID not configured');
        }

        return {
            projectId: app.options.projectId,
            authDomain: app.options.authDomain,
            initialized: true
        };
    }

    async testAuthSystem() {
        // Test authentication system availability
        if (!window.academicGuardAuth) {
            throw new Error('Authentication system not loaded');
        }

        if (!firebase.auth()) {
            throw new Error('Firebase Auth not available');
        }

        return {
            authSystemLoaded: true,
            firebaseAuthAvailable: true,
            currentUser: firebase.auth().currentUser ? 'Authenticated' : 'Not authenticated'
        };
    }

    async testDatabaseConnection() {
        // Test Firestore connection
        if (!window.db) {
            throw new Error('Firestore database not available');
        }

        // Try to read from a collection (this will work even without data)
        try {
            const testQuery = await window.db.collection('users').limit(1).get();
            return {
                connected: true,
                canRead: true,
                collectionsAccessible: true
            };
        } catch (error) {
            throw new Error(`Database connection failed: ${error.message}`);
        }
    }

    async testAdminDashboardData() {
        // Test admin dashboard data fetching
        if (!window.adminDashboardData) {
            throw new Error('Admin dashboard data system not loaded');
        }

        const startTime = Date.now();
        
        try {
            // Test individual data fetching methods
            const stats = await window.adminDashboardData.getDashboardStats();
            const flags = await window.adminDashboardData.getRecentFlags(5);
            const trends = await window.adminDashboardData.getSubmissionTrends(7);
            
            const endTime = Date.now();
            
            return {
                statsLoaded: !!stats,
                flagsLoaded: Array.isArray(flags),
                trendsLoaded: !!trends,
                loadTime: endTime - startTime,
                dataStructure: {
                    stats: Object.keys(stats || {}),
                    flagsCount: flags ? flags.length : 0,
                    trendsKeys: trends ? Object.keys(trends) : []
                }
            };
        } catch (error) {
            throw new Error(`Admin dashboard data failed: ${error.message}`);
        }
    }

    async testFacultyDashboardData() {
        // Test faculty dashboard data fetching
        if (!window.facultyPagesData) {
            throw new Error('Faculty dashboard data system not loaded');
        }

        const startTime = Date.now();
        
        try {
            // Test individual data fetching methods
            const dashboardData = await window.facultyPagesData.getDashboardData();
            const coursesData = await window.facultyPagesData.getCoursesPageData();
            const assignmentsData = await window.facultyPagesData.getAssignmentsPageData();
            
            const endTime = Date.now();
            
            return {
                dashboardDataLoaded: !!dashboardData,
                coursesDataLoaded: !!coursesData,
                assignmentsDataLoaded: !!assignmentsData,
                loadTime: endTime - startTime,
                dataStructure: {
                    dashboard: Object.keys(dashboardData || {}),
                    courses: Object.keys(coursesData || {}),
                    assignments: Object.keys(assignmentsData || {})
                }
            };
        } catch (error) {
            throw new Error(`Faculty dashboard data failed: ${error.message}`);
        }
    }

    async testStudentDashboardData() {
        // Test student dashboard data fetching
        if (!window.studentPagesData) {
            throw new Error('Student dashboard data system not loaded');
        }

        const startTime = Date.now();
        
        try {
            // Test individual data fetching methods
            const dashboardData = await window.studentPagesData.getDashboardData();
            const coursesData = await window.studentPagesData.getStudentCourses();
            const assignmentsData = await window.studentPagesData.getStudentAssignments();
            
            const endTime = Date.now();
            
            return {
                dashboardDataLoaded: !!dashboardData,
                coursesDataLoaded: Array.isArray(coursesData),
                assignmentsDataLoaded: Array.isArray(assignmentsData),
                loadTime: endTime - startTime,
                dataStructure: {
                    dashboard: Object.keys(dashboardData || {}),
                    coursesCount: coursesData ? coursesData.length : 0,
                    assignmentsCount: assignmentsData ? assignmentsData.length : 0
                }
            };
        } catch (error) {
            throw new Error(`Student dashboard data failed: ${error.message}`);
        }
    }

    async testDataFetchingPerformance() {
        // Test overall performance of data fetching
        const performanceTests = [];
        
        // Test admin data performance
        if (window.adminDashboardData) {
            const startTime = Date.now();
            try {
                await window.adminDashboardData.getAllDashboardData();
                performanceTests.push({
                    type: 'admin',
                    time: Date.now() - startTime,
                    status: 'success'
                });
            } catch (error) {
                performanceTests.push({
                    type: 'admin',
                    time: Date.now() - startTime,
                    status: 'error',
                    error: error.message
                });
            }
        }

        // Test faculty data performance
        if (window.facultyPagesData) {
            const startTime = Date.now();
            try {
                await window.facultyPagesData.getDashboardData();
                performanceTests.push({
                    type: 'faculty',
                    time: Date.now() - startTime,
                    status: 'success'
                });
            } catch (error) {
                performanceTests.push({
                    type: 'faculty',
                    time: Date.now() - startTime,
                    status: 'error',
                    error: error.message
                });
            }
        }

        // Test student data performance
        if (window.studentPagesData) {
            const startTime = Date.now();
            try {
                await window.studentPagesData.getDashboardData();
                performanceTests.push({
                    type: 'student',
                    time: Date.now() - startTime,
                    status: 'success'
                });
            } catch (error) {
                performanceTests.push({
                    type: 'student',
                    time: Date.now() - startTime,
                    status: 'error',
                    error: error.message
                });
            }
        }

        const avgTime = performanceTests.reduce((sum, test) => sum + test.time, 0) / performanceTests.length;
        const successRate = performanceTests.filter(test => test.status === 'success').length / performanceTests.length;

        return {
            tests: performanceTests,
            averageLoadTime: avgTime,
            successRate: successRate,
            recommendation: avgTime < 2000 ? 'Good performance' : 'Consider optimization'
        };
    }

    displayResults() {
        console.log('\n📊 TEST RESULTS SUMMARY');
        console.log('========================');
        
        const passed = this.testResults.filter(r => r.status === 'PASS').length;
        const failed = this.testResults.filter(r => r.status === 'FAIL').length;
        
        console.log(`✅ Passed: ${passed}`);
        console.log(`❌ Failed: ${failed}`);
        console.log(`📈 Success Rate: ${((passed / this.testResults.length) * 100).toFixed(1)}%`);
        
        console.log('\n📋 DETAILED RESULTS:');
        this.testResults.forEach(result => {
            console.log(`\n${result.status === 'PASS' ? '✅' : '❌'} ${result.name}`);
            if (result.status === 'FAIL') {
                console.log(`   Error: ${result.error}`);
            } else if (result.result) {
                console.log(`   Result:`, result.result);
            }
        });

        // Create visual report
        this.createVisualReport();
    }

    createVisualReport() {
        // Create a visual report in the DOM if we're in a browser
        if (typeof document !== 'undefined') {
            const reportDiv = document.createElement('div');
            reportDiv.id = 'dashboard-test-report';
            reportDiv.style.cssText = `
                position: fixed; top: 20px; right: 20px; width: 400px; max-height: 80vh;
                background: white; border-radius: 10px; box-shadow: 0 4px 20px rgba(0,0,0,0.15);
                padding: 20px; z-index: 10000; overflow-y: auto; font-family: monospace;
                border: 2px solid #4a90e2;
            `;

            const passed = this.testResults.filter(r => r.status === 'PASS').length;
            const failed = this.testResults.filter(r => r.status === 'FAIL').length;
            const successRate = ((passed / this.testResults.length) * 100).toFixed(1);

            reportDiv.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                    <h3 style="margin: 0; color: #4a90e2;">🧪 Dashboard Tests</h3>
                    <button onclick="this.parentElement.parentElement.remove()" style="background: none; border: none; font-size: 18px; cursor: pointer;">×</button>
                </div>
                <div style="margin-bottom: 15px; padding: 10px; background: #f8f9fa; border-radius: 5px;">
                    <div style="color: #28a745;">✅ Passed: ${passed}</div>
                    <div style="color: #dc3545;">❌ Failed: ${failed}</div>
                    <div style="color: #4a90e2; font-weight: bold;">📈 Success Rate: ${successRate}%</div>
                </div>
                <div style="max-height: 300px; overflow-y: auto;">
                    ${this.testResults.map(result => `
                        <div style="margin-bottom: 10px; padding: 8px; border-radius: 5px; background: ${result.status === 'PASS' ? '#d4edda' : '#f8d7da'};">
                            <div style="font-weight: bold; color: ${result.status === 'PASS' ? '#155724' : '#721c24'};">
                                ${result.status === 'PASS' ? '✅' : '❌'} ${result.name}
                            </div>
                            ${result.status === 'FAIL' ? `<div style="font-size: 12px; color: #721c24; margin-top: 5px;">${result.error}</div>` : ''}
                        </div>
                    `).join('')}
                </div>
                <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #eee; font-size: 12px; color: #666;">
                    Test completed at ${new Date().toLocaleTimeString()}
                </div>
            `;

            document.body.appendChild(reportDiv);
        }
    }
}

// Auto-run tests when script loads
if (typeof window !== 'undefined') {
    window.addEventListener('load', () => {
        // Wait a bit for all scripts to load
        setTimeout(() => {
            new DashboardTester();
        }, 2000);
    });
}

// Export for manual testing
window.DashboardTester = DashboardTester;
window.runDashboardTests = () => new DashboardTester();