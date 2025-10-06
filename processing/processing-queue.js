/**
 * Processing Queue - Manages concurrent submission processing
 * Implements priority queue with event handling and concurrency control
 */

class ProcessingQueue {
    constructor(options = {}) {
        this.config = {
            maxConcurrent: options.maxConcurrent || 3,
            maxQueueSize: options.maxQueueSize || 100,
            processingTimeout: options.processingTimeout || 300000, // 5 minutes
            retryDelay: options.retryDelay || 1000,
            ...options
        };

        // Queue state
        this.queue = [];
        this.processing = new Map(); // Currently processing items
        this.completed = new Map(); // Completed items (for history)
        this.failed = new Map(); // Failed items
        
        // Event handlers
        this.eventHandlers = {
            process: [],
            complete: [],
            error: [],
            drain: [],
            full: []
        };

        // Statistics
        this.stats = {
            totalEnqueued: 0,
            totalProcessed: 0,
            totalCompleted: 0,
            totalFailed: 0,
            averageProcessingTime: 0,
            peakQueueSize: 0
        };

        // Start processing loop
        this.startProcessingLoop();
    }

    /**
     * Add item to processing queue
     * @param {Object} item - Item to process
     * @returns {Promise<void>}
     */
    async enqueue(item) {
        if (this.queue.length >= this.config.maxQueueSize) {
            this.emit('full', this.queue.length);
            throw new Error(`Queue is full (max size: ${this.config.maxQueueSize})`);
        }

        // Validate item
        this.validateQueueItem(item);

        // Add metadata
        item.enqueuedAt = new Date().toISOString();
        item.status = 'queued';
        
        // Insert in priority order (lower priority number = higher priority)
        const insertIndex = this.findInsertPosition(item);
        this.queue.splice(insertIndex, 0, item);

        // Update statistics
        this.stats.totalEnqueued++;
        this.stats.peakQueueSize = Math.max(this.stats.peakQueueSize, this.queue.length);

        console.log(`Enqueued item ${item.id} at position ${insertIndex} (priority: ${item.priority})`);
    }

    /**
     * Remove item from queue
     * @param {string} itemId - Item ID to remove
     * @returns {boolean} True if item was removed
     */
    dequeue(itemId) {
        const index = this.queue.findIndex(item => item.id === itemId);
        
        if (index !== -1) {
            const item = this.queue.splice(index, 1)[0];
            console.log(`Dequeued item ${itemId}`);
            return true;
        }
        
        return false;
    }

    /**
     * Get queue position for item
     * @param {string} itemId - Item ID
     * @returns {number} Position in queue (0-based), -1 if not found
     */
    async getPosition(itemId) {
        const index = this.queue.findIndex(item => item.id === itemId);
        return index;
    }

    /**
     * Get queue size
     * @returns {number} Current queue size
     */
    size() {
        return this.queue.length;
    }

    /**
     * Get processing status
     * @returns {Object} Processing status information
     */
    getStatus() {
        return {
            queueSize: this.queue.length,
            processing: this.processing.size,
            maxConcurrent: this.config.maxConcurrent,
            canProcess: this.processing.size < this.config.maxConcurrent && this.queue.length > 0,
            stats: { ...this.stats }
        };
    }

    /**
     * Get item by ID
     * @param {string} itemId - Item ID
     * @returns {Object|null} Item or null if not found
     */
    getItem(itemId) {
        // Check queue
        let item = this.queue.find(item => item.id === itemId);
        if (item) return { ...item, location: 'queue' };

        // Check processing
        item = this.processing.get(itemId);
        if (item) return { ...item.item, location: 'processing' };

        // Check completed
        item = this.completed.get(itemId);
        if (item) return { ...item.item, location: 'completed' };

        // Check failed
        item = this.failed.get(itemId);
        if (item) return { ...item.item, location: 'failed' };

        return null;
    }

    /**
     * Clear queue (remove all pending items)
     * @param {boolean} includeProcessing - Whether to cancel processing items
     */
    clear(includeProcessing = false) {
        const queueSize = this.queue.length;
        this.queue = [];
        
        if (includeProcessing) {
            this.processing.forEach((processInfo, itemId) => {
                if (processInfo.timeoutId) {
                    clearTimeout(processInfo.timeoutId);
                }
            });
            this.processing.clear();
        }

        console.log(`Cleared queue (${queueSize} items removed)`);
    }

    /**
     * Add event listener
     * @param {string} event - Event name
     * @param {Function} handler - Event handler
     */
    on(event, handler) {
        if (!this.eventHandlers[event]) {
            this.eventHandlers[event] = [];
        }
        this.eventHandlers[event].push(handler);
    }

    /**
     * Remove event listener
     * @param {string} event - Event name
     * @param {Function} handler - Event handler to remove
     */
    off(event, handler) {
        if (this.eventHandlers[event]) {
            const index = this.eventHandlers[event].indexOf(handler);
            if (index !== -1) {
                this.eventHandlers[event].splice(index, 1);
            }
        }
    }

    /**
     * Emit event to all listeners
     * @param {string} event - Event name
     * @param {...any} args - Event arguments
     */
    emit(event, ...args) {
        if (this.eventHandlers[event]) {
            this.eventHandlers[event].forEach(handler => {
                try {
                    handler(...args);
                } catch (error) {
                    console.error(`Error in event handler for ${event}:`, error);
                }
            });
        }
    }

    /**
     * Start the processing loop
     */
    startProcessingLoop() {
        setInterval(() => {
            this.processNext();
        }, 100); // Check every 100ms
    }

    /**
     * Process next item in queue if capacity allows
     */
    async processNext() {
        // Check if we can process more items
        if (this.processing.size >= this.config.maxConcurrent || this.queue.length === 0) {
            return;
        }

        // Get next item (highest priority)
        const item = this.queue.shift();
        if (!item) return;

        // Mark as processing
        const processInfo = {
            item: item,
            startTime: Date.now(),
            timeoutId: null
        };

        this.processing.set(item.id, processInfo);
        item.status = 'processing';
        item.processingStartedAt = new Date().toISOString();

        console.log(`Started processing item ${item.id}`);

        try {
            // Set up timeout
            processInfo.timeoutId = setTimeout(() => {
                this.handleTimeout(item.id);
            }, this.config.processingTimeout);

            // Emit process event
            this.emit('process', item);

            // The actual processing is handled by the event listener
            // This method just manages the queue state

        } catch (error) {
            await this.handleProcessingError(error, item);
        }
    }

    /**
     * Mark item as completed
     * @param {string} itemId - Item ID
     * @param {Object} result - Processing result
     */
    async markCompleted(itemId, result) {
        const processInfo = this.processing.get(itemId);
        
        if (!processInfo) {
            console.warn(`Attempted to mark non-processing item as completed: ${itemId}`);
            return;
        }

        // Clear timeout
        if (processInfo.timeoutId) {
            clearTimeout(processInfo.timeoutId);
        }

        // Calculate processing time
        const processingTime = Date.now() - processInfo.startTime;

        // Update item
        const item = processInfo.item;
        item.status = 'completed';
        item.completedAt = new Date().toISOString();
        item.processingTime = processingTime;
        item.result = result;

        // Move to completed
        this.processing.delete(itemId);
        this.completed.set(itemId, { item, result, processingTime });

        // Update statistics
        this.stats.totalProcessed++;
        this.stats.totalCompleted++;
        this.updateAverageProcessingTime(processingTime);

        // Emit complete event
        this.emit('complete', result, item);

        // Check if queue is drained
        if (this.queue.length === 0 && this.processing.size === 0) {
            this.emit('drain');
        }

        console.log(`Completed processing item ${itemId} in ${processingTime}ms`);
    }

    /**
     * Mark item as failed
     * @param {string} itemId - Item ID
     * @param {Error} error - Processing error
     */
    async markFailed(itemId, error) {
        const processInfo = this.processing.get(itemId);
        
        if (!processInfo) {
            console.warn(`Attempted to mark non-processing item as failed: ${itemId}`);
            return;
        }

        // Clear timeout
        if (processInfo.timeoutId) {
            clearTimeout(processInfo.timeoutId);
        }

        // Calculate processing time
        const processingTime = Date.now() - processInfo.startTime;

        // Update item
        const item = processInfo.item;
        item.status = 'failed';
        item.failedAt = new Date().toISOString();
        item.processingTime = processingTime;
        item.error = error.message;

        // Move to failed
        this.processing.delete(itemId);
        this.failed.set(itemId, { item, error, processingTime });

        // Update statistics
        this.stats.totalProcessed++;
        this.stats.totalFailed++;

        // Emit error event
        this.emit('error', error, item);

        console.log(`Failed processing item ${itemId} after ${processingTime}ms: ${error.message}`);
    }

    /**
     * Handle processing timeout
     * @param {string} itemId - Item ID that timed out
     */
    async handleTimeout(itemId) {
        const error = new Error(`Processing timeout after ${this.config.processingTimeout}ms`);
        await this.markFailed(itemId, error);
    }

    /**
     * Handle processing error
     * @param {Error} error - Processing error
     * @param {Object} item - Queue item
     */
    async handleProcessingError(error, item) {
        console.error(`Processing error for item ${item.id}:`, error);
        await this.markFailed(item.id, error);
    }

    /**
     * Validate queue item
     * @param {Object} item - Item to validate
     */
    validateQueueItem(item) {
        if (!item) {
            throw new Error('Queue item is required');
        }

        if (!item.id) {
            throw new Error('Queue item must have an ID');
        }

        if (typeof item.priority !== 'number') {
            item.priority = 5; // Default priority
        }

        if (!item.submissionId) {
            throw new Error('Queue item must have a submissionId');
        }
    }

    /**
     * Find insertion position for item based on priority
     * @param {Object} item - Item to insert
     * @returns {number} Insert position
     */
    findInsertPosition(item) {
        // Binary search for insertion position
        let left = 0;
        let right = this.queue.length;

        while (left < right) {
            const mid = Math.floor((left + right) / 2);
            
            if (this.queue[mid].priority <= item.priority) {
                left = mid + 1;
            } else {
                right = mid;
            }
        }

        return left;
    }

    /**
     * Update average processing time
     * @param {number} processingTime - New processing time
     */
    updateAverageProcessingTime(processingTime) {
        const total = this.stats.totalProcessed;
        const currentAvg = this.stats.averageProcessingTime;
        
        this.stats.averageProcessingTime = 
            ((currentAvg * (total - 1)) + processingTime) / total;
    }

    /**
     * Get queue items by status
     * @param {string} status - Status to filter by
     * @returns {Array<Object>} Array of items
     */
    getItemsByStatus(status) {
        switch (status) {
            case 'queued':
                return [...this.queue];
            case 'processing':
                return Array.from(this.processing.values()).map(p => p.item);
            case 'completed':
                return Array.from(this.completed.values()).map(c => c.item);
            case 'failed':
                return Array.from(this.failed.values()).map(f => f.item);
            default:
                return [];
        }
    }

    /**
     * Get processing history for item
     * @param {string} itemId - Item ID
     * @returns {Object|null} Processing history
     */
    getProcessingHistory(itemId) {
        // Check completed
        const completed = this.completed.get(itemId);
        if (completed) {
            return {
                status: 'completed',
                ...completed
            };
        }

        // Check failed
        const failed = this.failed.get(itemId);
        if (failed) {
            return {
                status: 'failed',
                ...failed
            };
        }

        return null;
    }

    /**
     * Clean up old completed/failed items
     * @param {number} maxAge - Maximum age in milliseconds
     */
    cleanup(maxAge = 24 * 60 * 60 * 1000) { // Default 24 hours
        const cutoff = Date.now() - maxAge;
        
        // Clean completed items
        for (const [itemId, info] of this.completed.entries()) {
            const completedTime = new Date(info.item.completedAt).getTime();
            if (completedTime < cutoff) {
                this.completed.delete(itemId);
            }
        }

        // Clean failed items
        for (const [itemId, info] of this.failed.entries()) {
            const failedTime = new Date(info.item.failedAt).getTime();
            if (failedTime < cutoff) {
                this.failed.delete(itemId);
            }
        }

        console.log(`Cleaned up old processing records (cutoff: ${new Date(cutoff).toISOString()})`);
    }
}

export { ProcessingQueue };