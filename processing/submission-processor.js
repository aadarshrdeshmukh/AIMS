/**
 * Submission Processor - Manages plagiarism analysis workflow
 * Handles submission processing pipeline with retry logic and error handling
 */

import { PlagiarismAnalyzer } from '../plagiarism-analyzer.js';
import { ProcessingQueue } from './processing-queue.js';

class SubmissionProcessor {
    constructor(options = {}) {
        this.analyzer = new PlagiarismAnalyzer(options.analyzerConfig);
        this.queue = new ProcessingQueue(options.queueConfig);
        
        this.config = {
            maxRetries: options.maxRetries || 3,
            retryDelay: options.retryDelay || 1000, // Base delay in ms
            maxProcessingTime: options.maxProcessingTime || 300000, // 5 minutes
            batchSize: options.batchSize || 5,
            concurrentProcessing: options.concurrentProcessing || 3,
            ...options.config
        };

        // Processing state
        this.activeProcesses = new Map();
        this.processingStats = {
            totalProcessed: 0,
            successful: 0,
            failed: 0,
            retried: 0,
            averageProcessingTime: 0
        };

        // Initialize queue event handlers
        this.setupQueueHandlers();
    }

    /**
     * Process a submission for plagiarism analysis
     * @param {Object} submission - Submission object
     * @param {Array} corpus - Corpus to compare against (optional)
     * @returns {Promise<Object>} Processing result
     */
    async processSubmission(submission, corpus = []) {
        const processingId = `${submission.id}_${Date.now()}`;
        const startTime = Date.now();

        try {
            // Validate submission
            this.validateSubmission(submission);

            // Add to processing queue
            const queueItem = {
                id: processingId,
                submissionId: submission.id,
                submission: submission,
                corpus: corpus,
                priority: this.calculatePriority(submission),
                createdAt: new Date().toISOString(),
                retryCount: 0,
                status: 'queued'
            };

            await this.queue.enqueue(queueItem);

            // Update submission status
            await this.updateSubmissionStatus(submission.id, 'processing', {
                processingId: processingId,
                queuedAt: queueItem.createdAt
            });

            return {
                processingId: processingId,
                status: 'queued',
                estimatedProcessingTime: this.estimateProcessingTime(submission),
                queuePosition: await this.queue.getPosition(processingId)
            };

        } catch (error) {
            console.error('Failed to queue submission for processing:', error);
            
            await this.updateSubmissionStatus(submission.id, 'processing_failed', {
                error: error.message,
                failedAt: new Date().toISOString()
            });

            throw error;
        }
    }

    /**
     * Process multiple submissions in batch
     * @param {Array<Object>} submissions - Array of submissions
     * @param {Array} corpus - Shared corpus (optional)
     * @returns {Promise<Array<Object>>} Array of processing results
     */
    async processBatch(submissions, corpus = []) {
        const results = [];
        
        // Process in chunks to avoid overwhelming the system
        for (let i = 0; i < submissions.length; i += this.config.batchSize) {
            const batch = submissions.slice(i, i + this.config.batchSize);
            
            const batchPromises = batch.map(submission => 
                this.processSubmission(submission, corpus)
                    .catch(error => ({
                        submissionId: submission.id,
                        error: error.message,
                        status: 'failed'
                    }))
            );

            const batchResults = await Promise.all(batchPromises);
            results.push(...batchResults);

            // Small delay between batches to prevent system overload
            if (i + this.config.batchSize < submissions.length) {
                await this.delay(100);
            }
        }

        return results;
    }

    /**
     * Retry failed processing
     * @param {string} submissionId - Submission ID to retry
     * @returns {Promise<Object>} Retry result
     */
    async retryFailedProcessing(submissionId) {
        try {
            // Find failed processing record
            const failedItem = await this.findFailedProcessing(submissionId);
            
            if (!failedItem) {
                throw new Error(`No failed processing found for submission ${submissionId}`);
            }

            if (failedItem.retryCount >= this.config.maxRetries) {
                throw new Error(`Maximum retry attempts exceeded for submission ${submissionId}`);
            }

            // Create retry item
            const retryItem = {
                ...failedItem,
                id: `${submissionId}_retry_${Date.now()}`,
                retryCount: failedItem.retryCount + 1,
                status: 'queued',
                retriedAt: new Date().toISOString()
            };

            // Add back to queue with higher priority
            retryItem.priority = Math.max(retryItem.priority - 1, 0);
            await this.queue.enqueue(retryItem);

            this.processingStats.retried++;

            return {
                processingId: retryItem.id,
                retryCount: retryItem.retryCount,
                status: 'queued_for_retry'
            };

        } catch (error) {
            console.error('Failed to retry processing:', error);
            throw error;
        }
    }

    /**
     * Setup queue event handlers
     */
    setupQueueHandlers() {
        this.queue.on('process', async (item) => {
            await this.handleQueueItem(item);
        });

        this.queue.on('error', async (error, item) => {
            await this.handleProcessingError(error, item);
        });

        this.queue.on('complete', async (result, item) => {
            await this.handleProcessingComplete(result, item);
        });
    }

    /**
     * Handle queue item processing
     * @param {Object} item - Queue item
     */
    async handleQueueItem(item) {
        const startTime = Date.now();
        
        try {
            // Mark as active
            this.activeProcesses.set(item.id, {
                item: item,
                startTime: startTime,
                status: 'analyzing'
            });

            // Update submission status
            await this.updateSubmissionStatus(item.submissionId, 'analyzing', {
                processingId: item.id,
                startedAt: new Date().toISOString()
            });

            // Perform plagiarism analysis with timeout
            const analysisPromise = this.analyzer.analyzeSubmission(item.submission, item.corpus);
            const timeoutPromise = this.createTimeoutPromise(this.config.maxProcessingTime);
            
            const result = await Promise.race([analysisPromise, timeoutPromise]);

            // Store analysis results
            await this.storeAnalysisResults(item.submissionId, result);

            // Generate flags if necessary
            await this.generateFlags(item.submissionId, result);

            // Update final status
            const finalStatus = result.overallSimilarity > 0.3 ? 'flagged' : 'submitted';
            await this.updateSubmissionStatus(item.submissionId, finalStatus, {
                processingId: item.id,
                completedAt: new Date().toISOString(),
                processingTime: Date.now() - startTime,
                overallSimilarity: result.overallSimilarity
            });

            // Update statistics
            this.updateProcessingStats(true, Date.now() - startTime);

            return result;

        } catch (error) {
            console.error('Processing failed for item:', item.id, error);
            
            // Update statistics
            this.updateProcessingStats(false, Date.now() - startTime);
            
            throw error;
        } finally {
            // Remove from active processes
            this.activeProcesses.delete(item.id);
        }
    }

    /**
     * Handle processing error with retry logic
     * @param {Error} error - Processing error
     * @param {Object} item - Queue item
     */
    async handleProcessingError(error, item) {
        console.error(`Processing error for ${item.id}:`, error.message);

        try {
            if (item.retryCount < this.config.maxRetries) {
                // Calculate exponential backoff delay
                const delay = this.calculateRetryDelay(item.retryCount);
                
                // Schedule retry
                setTimeout(async () => {
                    const retryItem = {
                        ...item,
                        retryCount: item.retryCount + 1,
                        lastError: error.message,
                        retryScheduledAt: new Date().toISOString()
                    };
                    
                    await this.queue.enqueue(retryItem);
                }, delay);

                // Update submission status
                await this.updateSubmissionStatus(item.submissionId, 'processing_retry', {
                    processingId: item.id,
                    retryCount: item.retryCount + 1,
                    nextRetryAt: new Date(Date.now() + delay).toISOString(),
                    error: error.message
                });

            } else {
                // Max retries exceeded
                await this.updateSubmissionStatus(item.submissionId, 'processing_failed', {
                    processingId: item.id,
                    finalError: error.message,
                    failedAt: new Date().toISOString(),
                    totalRetries: item.retryCount
                });

                // Log permanent failure
                console.error(`Permanent processing failure for submission ${item.submissionId} after ${item.retryCount} retries`);
            }

        } catch (statusError) {
            console.error('Failed to update status after processing error:', statusError);
        }
    }

    /**
     * Handle successful processing completion
     * @param {Object} result - Analysis result
     * @param {Object} item - Queue item
     */
    async handleProcessingComplete(result, item) {
        console.log(`Processing completed for submission ${item.submissionId}`);
        
        // Send notifications if needed
        await this.sendProcessingNotifications(item.submissionId, result);
    }

    /**
     * Validate submission before processing
     * @param {Object} submission - Submission to validate
     */
    validateSubmission(submission) {
        if (!submission) {
            throw new Error('Submission is required');
        }

        if (!submission.id) {
            throw new Error('Submission ID is required');
        }

        if (!submission.content && !submission.fileUrl) {
            throw new Error('Submission must have content or file URL');
        }

        if (submission.content && submission.content.length < 10) {
            throw new Error('Submission content is too short for analysis');
        }
    }

    /**
     * Calculate processing priority based on submission properties
     * @param {Object} submission - Submission object
     * @returns {number} Priority (lower number = higher priority)
     */
    calculatePriority(submission) {
        let priority = 5; // Default priority

        // Higher priority for assignments with deadlines
        if (submission.assignmentDeadline) {
            const deadline = new Date(submission.assignmentDeadline);
            const now = new Date();
            const daysUntilDeadline = (deadline - now) / (1000 * 60 * 60 * 24);
            
            if (daysUntilDeadline < 1) {
                priority = 1; // Urgent
            } else if (daysUntilDeadline < 3) {
                priority = 2; // High
            } else if (daysUntilDeadline < 7) {
                priority = 3; // Medium-high
            }
        }

        // Higher priority for resubmissions
        if (submission.isResubmission) {
            priority = Math.max(1, priority - 1);
        }

        // Lower priority for very large submissions
        if (submission.content && submission.content.length > 50000) {
            priority = Math.min(10, priority + 2);
        }

        return priority;
    }

    /**
     * Estimate processing time for submission
     * @param {Object} submission - Submission object
     * @returns {number} Estimated time in milliseconds
     */
    estimateProcessingTime(submission) {
        const baseTime = 5000; // 5 seconds base
        const contentLength = submission.content ? submission.content.length : 1000;
        
        // Estimate based on content length
        const lengthFactor = Math.min(contentLength / 1000, 10); // Max 10x multiplier
        
        return Math.round(baseTime * lengthFactor);
    }

    /**
     * Calculate retry delay with exponential backoff
     * @param {number} retryCount - Current retry count
     * @returns {number} Delay in milliseconds
     */
    calculateRetryDelay(retryCount) {
        const baseDelay = this.config.retryDelay;
        const exponentialDelay = baseDelay * Math.pow(2, retryCount);
        const jitter = Math.random() * 1000; // Add jitter to prevent thundering herd
        
        return Math.min(exponentialDelay + jitter, 60000); // Max 1 minute delay
    }

    /**
     * Create timeout promise
     * @param {number} timeout - Timeout in milliseconds
     * @returns {Promise} Promise that rejects after timeout
     */
    createTimeoutPromise(timeout) {
        return new Promise((_, reject) => {
            setTimeout(() => {
                reject(new Error(`Processing timed out after ${timeout}ms`));
            }, timeout);
        });
    }

    /**
     * Update processing statistics
     * @param {boolean} success - Whether processing was successful
     * @param {number} processingTime - Processing time in milliseconds
     */
    updateProcessingStats(success, processingTime) {
        this.processingStats.totalProcessed++;
        
        if (success) {
            this.processingStats.successful++;
        } else {
            this.processingStats.failed++;
        }

        // Update average processing time
        const total = this.processingStats.totalProcessed;
        const currentAvg = this.processingStats.averageProcessingTime;
        this.processingStats.averageProcessingTime = 
            ((currentAvg * (total - 1)) + processingTime) / total;
    }

    /**
     * Utility delay function
     * @param {number} ms - Milliseconds to delay
     * @returns {Promise} Promise that resolves after delay
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get processing statistics
     * @returns {Object} Processing statistics
     */
    getProcessingStats() {
        return {
            ...this.processingStats,
            activeProcesses: this.activeProcesses.size,
            queueSize: this.queue.size(),
            successRate: this.processingStats.totalProcessed > 0 
                ? this.processingStats.successful / this.processingStats.totalProcessed 
                : 0
        };
    }

    /**
     * Get active processes
     * @returns {Array<Object>} Array of active process info
     */
    getActiveProcesses() {
        return Array.from(this.activeProcesses.entries()).map(([id, process]) => ({
            processingId: id,
            submissionId: process.item.submissionId,
            status: process.status,
            startTime: process.startTime,
            duration: Date.now() - process.startTime
        }));
    }

    /**
     * Emit status update event for real-time listeners
     * @param {string} submissionId - Submission ID
     * @param {string} status - New status
     * @param {Object} metadata - Status metadata
     */
    emitStatusUpdate(submissionId, status, metadata) {
        // Emit custom event for real-time UI updates
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('submissionStatusUpdate', {
                detail: {
                    submissionId,
                    status,
                    metadata,
                    timestamp: new Date().toISOString()
                }
            }));
        }
    }

    /**
     * Extract algorithm scores from results
     * @param {Object} algorithms - Algorithm results
     * @returns {Object} Simplified algorithm scores
     */
    extractAlgorithmScores(algorithms) {
        const scores = {};
        
        Object.entries(algorithms || {}).forEach(([name, result]) => {
            scores[name] = result.score || 0;
        });

        return scores;
    }

    /**
     * Extract suspicious passages from matches
     * @param {Array} matches - Match results
     * @returns {Array} Suspicious passages
     */
    extractSuspiciousPassages(matches) {
        return (matches || [])
            .filter(match => match.similarity > 0.5)
            .map(match => ({
                text: match.sourceText || match.text,
                similarity: match.similarity,
                position: match.position,
                source: match.source || 'unknown'
            }))
            .slice(0, 10); // Limit to top 10 passages
    }

    /**
     * Create flag notification
     * @param {Object} flagData - Flag data
     */
    async createFlagNotification(flagData) {
        try {
            // Get course instructor for notification
            const courseDoc = await window.db.collection('courses').doc(flagData.courseId).get();
            if (!courseDoc.exists) return;

            const course = courseDoc.data();
            
            await this.createNotification({
                type: 'flag_created',
                title: 'New Academic Integrity Flag',
                message: `A ${flagData.flagType} flag has been created for ${flagData.studentName} with ${(flagData.overallSimilarity * 100).toFixed(1)}% similarity.`,
                recipientId: course.instructorId,
                priority: flagData.priority === 'critical' ? 'high' : 'normal',
                data: {
                    flagId: flagData.id,
                    submissionId: flagData.submissionId,
                    studentId: flagData.studentId,
                    similarity: flagData.overallSimilarity
                }
            });

        } catch (error) {
            console.error('Failed to create flag notification:', error);
        }
    }

    /**
     * Create notification
     * @param {Object} notificationData - Notification data
     */
    async createNotification(notificationData) {
        try {
            if (!window.db) return;

            const notification = {
                id: window.db.collection('notifications').doc().id,
                type: notificationData.type,
                title: notificationData.title,
                message: notificationData.message,
                recipientId: notificationData.recipientId,
                senderId: 'system',
                data: notificationData.data || {},
                isRead: false,
                priority: notificationData.priority || 'normal',
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            };

            await window.db.collection('notifications').doc(notification.id).set(notification);

        } catch (error) {
            console.error('Failed to create notification:', error);
        }
    }

    /**
     * Get retry count from processing history
     * @param {Array} processingHistory - Processing history
     * @returns {number} Retry count
     */
    getRetryCount(processingHistory) {
        return (processingHistory || [])
            .filter(entry => entry.status === 'processing_retry')
            .length;
    }

    /**
     * Set up automatic processing triggers
     * Listen for new submissions and automatically trigger analysis
     */
    setupAutoProcessingTriggers() {
        if (!window.db) {
            console.warn('Firestore not available, cannot set up auto-processing triggers');
            return;
        }

        // Listen for new submissions
        const unsubscribe = window.db.collection('submissions')
            .where('status', '==', 'submitted')
            .onSnapshot(
                (snapshot) => {
                    snapshot.docChanges().forEach(async (change) => {
                        if (change.type === 'added') {
                            const submission = { id: change.doc.id, ...change.doc.data() };
                            
                            // Check if this submission needs processing
                            if (!submission.plagiarismResults && submission.status === 'submitted') {
                                console.log(`Auto-triggering plagiarism analysis for submission ${submission.id}`);
                                
                                try {
                                    // Get corpus for comparison (other submissions in the same assignment)
                                    const corpus = await this.getComparisonCorpus(submission.assignmentId, submission.id);
                                    
                                    // Process the submission
                                    await this.processSubmission(submission, corpus);
                                    
                                } catch (error) {
                                    console.error(`Failed to auto-process submission ${submission.id}:`, error);
                                }
                            }
                        }
                    });
                },
                (error) => {
                    console.error('Error in auto-processing listener:', error);
                }
            );

        // Store unsubscribe function for cleanup
        this.autoProcessingUnsubscribe = unsubscribe;
        
        console.log('Auto-processing triggers set up successfully');
    }

    /**
     * Get comparison corpus for plagiarism analysis
     * @param {string} assignmentId - Assignment ID
     * @param {string} excludeSubmissionId - Submission ID to exclude
     * @returns {Promise<Array>} Array of submissions for comparison
     */
    async getComparisonCorpus(assignmentId, excludeSubmissionId) {
        try {
            if (!window.db) return [];

            // Get other submissions for the same assignment
            const snapshot = await window.db.collection('submissions')
                .where('assignmentId', '==', assignmentId)
                .limit(50) // Limit corpus size for performance
                .get();

            const corpus = [];
            
            snapshot.docs.forEach(doc => {
                const submission = doc.data();
                
                // Exclude the current submission and submissions without content
                if (doc.id !== excludeSubmissionId && submission.content) {
                    corpus.push({
                        id: doc.id,
                        content: submission.content,
                        studentId: submission.studentId,
                        submittedAt: submission.submittedAt
                    });
                }
            });

            console.log(`Retrieved corpus of ${corpus.length} submissions for comparison`);
            return corpus;

        } catch (error) {
            console.error('Failed to get comparison corpus:', error);
            return [];
        }
    }

    /**
     * Stop auto-processing triggers
     */
    stopAutoProcessingTriggers() {
        if (this.autoProcessingUnsubscribe) {
            this.autoProcessingUnsubscribe();
            this.autoProcessingUnsubscribe = null;
            console.log('Auto-processing triggers stopped');
        }
    }

    /**
     * Initialize the submission processor
     * Sets up auto-processing triggers and other initialization tasks
     */
    async initialize() {
        try {
            // Wait for Firestore to be available
            if (typeof window !== 'undefined' && !window.db) {
                await this.waitForFirestore();
            }

            // Set up auto-processing triggers
            this.setupAutoProcessingTriggers();

            console.log('SubmissionProcessor initialized successfully');

        } catch (error) {
            console.error('Failed to initialize SubmissionProcessor:', error);
            throw error;
        }
    }

    /**
     * Wait for Firestore to be available
     * @returns {Promise<void>}
     */
    waitForFirestore() {
        return new Promise((resolve, reject) => {
            const maxWait = 10000; // 10 seconds
            const startTime = Date.now();
            
            const checkFirestore = () => {
                if (window.db) {
                    resolve();
                } else if (Date.now() - startTime > maxWait) {
                    reject(new Error('Firestore initialization timeout'));
                } else {
                    setTimeout(checkFirestore, 100);
                }
            };
            
            checkFirestore();
        });
    }

    /**
     * Cleanup resources
     */
    cleanup() {
        this.stopAutoProcessingTriggers();
        
        // Clear active processes
        this.activeProcesses.clear();
        
        // Stop queue processing
        if (this.queue && typeof this.queue.cleanup === 'function') {
            this.queue.cleanup();
        }
        
        console.log('SubmissionProcessor cleanup completed');
    }

    // Placeholder methods for external integrations
    // These would be implemented based on the specific database/storage system

    /**
     * Update submission status in database
     * @param {string} submissionId - Submission ID
     * @param {string} status - New status
     * @param {Object} metadata - Additional metadata
     */
    async updateSubmissionStatus(submissionId, status, metadata = {}) {
        try {
            if (!window.db) {
                throw new Error('Firestore database not initialized');
            }

            const updateData = {
                status: status,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                processingMetadata: {
                    ...metadata,
                    lastStatusUpdate: new Date().toISOString()
                }
            };

            // Add status to processing history
            const statusHistoryEntry = {
                status: status,
                timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                metadata: metadata
            };

            updateData.processingHistory = firebase.firestore.FieldValue.arrayUnion(statusHistoryEntry);

            await window.db.collection('submissions').doc(submissionId).update(updateData);
            
            console.log(`Updated submission ${submissionId} status to ${status}`, metadata);

            // Emit status update event for real-time listeners
            this.emitStatusUpdate(submissionId, status, metadata);

        } catch (error) {
            console.error(`Failed to update submission ${submissionId} status:`, error);
            throw error;
        }
    }

    /**
     * Store analysis results in database
     * @param {string} submissionId - Submission ID
     * @param {Object} results - Analysis results
     */
    async storeAnalysisResults(submissionId, results) {
        try {
            if (!window.db) {
                throw new Error('Firestore database not initialized');
            }

            const analysisData = {
                plagiarismResults: {
                    overallSimilarity: results.overallSimilarity || 0,
                    confidence: results.confidence || 0,
                    algorithms: results.algorithms || {},
                    matches: results.matches || [],
                    evidence: results.evidence || [],
                    processingTime: results.processingTime || 0,
                    analyzedAt: firebase.firestore.FieldValue.serverTimestamp(),
                    metadata: {
                        algorithmsUsed: results.metadata?.algorithmsUsed || [],
                        failedAlgorithms: results.metadata?.failedAlgorithms || [],
                        processingNotes: results.metadata?.processingNotes || []
                    }
                },
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            };

            await window.db.collection('submissions').doc(submissionId).update(analysisData);
            
            console.log(`Stored analysis results for submission ${submissionId}`, {
                similarity: results.overallSimilarity,
                confidence: results.confidence,
                algorithmsUsed: results.metadata?.algorithmsUsed?.length || 0
            });

            return analysisData;

        } catch (error) {
            console.error(`Failed to store analysis results for submission ${submissionId}:`, error);
            throw error;
        }
    }

    /**
     * Generate plagiarism flags based on analysis results
     * @param {string} submissionId - Submission ID
     * @param {Object} results - Analysis results
     */
    async generateFlags(submissionId, results) {
        try {
            if (!window.db) {
                throw new Error('Firestore database not initialized');
            }

            // Get submission details for flag creation
            const submissionDoc = await window.db.collection('submissions').doc(submissionId).get();
            if (!submissionDoc.exists) {
                throw new Error(`Submission ${submissionId} not found`);
            }

            const submission = submissionDoc.data();
            const threshold = this.config.flagThreshold || 0.3;

            if (results.overallSimilarity > threshold) {
                // Determine flag priority based on similarity score
                let priority = 'medium';
                if (results.overallSimilarity > 0.8) {
                    priority = 'critical';
                } else if (results.overallSimilarity > 0.6) {
                    priority = 'high';
                } else if (results.overallSimilarity > 0.4) {
                    priority = 'medium';
                } else {
                    priority = 'low';
                }

                const flagData = {
                    id: window.db.collection('flags').doc().id,
                    submissionId: submissionId,
                    assignmentId: submission.assignmentId,
                    courseId: submission.courseId,
                    studentId: submission.studentId,
                    studentName: submission.studentName,
                    studentEmail: submission.studentEmail,
                    flagType: 'plagiarism',
                    overallSimilarity: results.overallSimilarity,
                    confidence: results.confidence,
                    algorithmResults: this.extractAlgorithmScores(results.algorithms),
                    matches: results.matches || [],
                    evidence: results.evidence || [],
                    suspiciousPassages: this.extractSuspiciousPassages(results.matches),
                    status: 'pending',
                    priority: priority,
                    reviewerId: null,
                    reviewerName: null,
                    reviewNotes: '',
                    resolution: null,
                    statusHistory: [{
                        status: 'pending',
                        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                        action: 'flag_created',
                        notes: `Auto-generated flag with ${(results.overallSimilarity * 100).toFixed(1)}% similarity`
                    }],
                    reviewHistory: [],
                    autoGenerated: true,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                };

                await window.db.collection('flags').doc(flagData.id).set(flagData);
                
                console.log(`Generated flag ${flagData.id} for submission ${submissionId} with similarity ${results.overallSimilarity}`);

                // Create notification for faculty
                await this.createFlagNotification(flagData);

                return flagData;
            }

            return null;

        } catch (error) {
            console.error(`Failed to generate flags for submission ${submissionId}:`, error);
            throw error;
        }
    }

    /**
     * Find failed processing record
     * @param {string} submissionId - Submission ID
     * @returns {Object|null} Failed processing item
     */
    async findFailedProcessing(submissionId) {
        try {
            if (!window.db) {
                throw new Error('Firestore database not initialized');
            }

            // Get submission with processing history
            const submissionDoc = await window.db.collection('submissions').doc(submissionId).get();
            
            if (!submissionDoc.exists) {
                return null;
            }

            const submission = submissionDoc.data();
            
            // Check if submission has failed status
            if (submission.status === 'processing_failed' || submission.status === 'processing_retry') {
                // Find the most recent failed processing attempt from history
                const processingHistory = submission.processingHistory || [];
                const failedEntry = processingHistory
                    .filter(entry => entry.status === 'processing_failed' || entry.status === 'processing_retry')
                    .sort((a, b) => b.timestamp?.toDate() - a.timestamp?.toDate())[0];

                if (failedEntry) {
                    return {
                        id: `${submissionId}_failed_${Date.now()}`,
                        submissionId: submissionId,
                        submission: submission,
                        corpus: [], // Would need to be retrieved from original processing request
                        priority: this.calculatePriority(submission),
                        retryCount: this.getRetryCount(processingHistory),
                        status: 'failed',
                        lastError: failedEntry.metadata?.error || 'Unknown error',
                        failedAt: failedEntry.timestamp?.toDate()?.toISOString() || new Date().toISOString()
                    };
                }
            }

            return null;

        } catch (error) {
            console.error(`Failed to find failed processing record for submission ${submissionId}:`, error);
            return null;
        }
    }

    /**
     * Send processing notifications
     * @param {string} submissionId - Submission ID
     * @param {Object} results - Analysis results
     */
    async sendProcessingNotifications(submissionId, results) {
        try {
            if (!window.db) {
                throw new Error('Firestore database not initialized');
            }

            // Get submission details
            const submissionDoc = await window.db.collection('submissions').doc(submissionId).get();
            if (!submissionDoc.exists) {
                throw new Error(`Submission ${submissionId} not found`);
            }

            const submission = submissionDoc.data();

            // Notify student about processing completion
            await this.createNotification({
                type: 'processing_complete',
                title: 'Submission Processing Complete',
                message: `Your submission for assignment has been processed successfully.`,
                recipientId: submission.studentId,
                data: {
                    submissionId: submissionId,
                    assignmentId: submission.assignmentId,
                    similarity: results.overallSimilarity,
                    flagged: results.overallSimilarity > (this.config.flagThreshold || 0.3)
                }
            });

            // If flagged, notify faculty
            if (results.overallSimilarity > (this.config.flagThreshold || 0.3)) {
                // Get course instructor
                const courseDoc = await window.db.collection('courses').doc(submission.courseId).get();
                if (courseDoc.exists) {
                    const course = courseDoc.data();
                    
                    await this.createNotification({
                        type: 'flag_generated',
                        title: 'Plagiarism Flag Generated',
                        message: `A plagiarism flag has been generated for ${submission.studentName} with ${(results.overallSimilarity * 100).toFixed(1)}% similarity.`,
                        recipientId: course.instructorId,
                        priority: 'high',
                        data: {
                            submissionId: submissionId,
                            studentId: submission.studentId,
                            studentName: submission.studentName,
                            similarity: results.overallSimilarity,
                            courseId: submission.courseId
                        }
                    });
                }
            }

            console.log(`Sent processing notifications for submission ${submissionId}`);

        } catch (error) {
            console.error(`Failed to send processing notifications for submission ${submissionId}:`, error);
            // Don't throw error as this is not critical for processing
        }
    }
}

export { SubmissionProcessor };