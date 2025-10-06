/**
 * Enhanced Plagiarism Analyzer - Core class for multi-algorithm plagiarism detection
 * Implements weighted scoring system and algorithm coordination
 */

class PlagiarismAnalyzer {
    constructor(options = {}) {
        // Default algorithm weights - can be configured
        this.weights = options.weights || {
            cosine: 0.3,
            ast: 0.25,
            ngram: 0.2,
            levenshtein: 0.15,
            minHash: 0.1
        };

        // Algorithm configuration parameters
        this.config = {
            thresholds: options.thresholds || {
                low: 0.3,
                medium: 0.6,
                high: 0.8
            },
            maxProcessingTime: options.maxProcessingTime || 30000, // 30 seconds
            chunkSize: options.chunkSize || 5000, // characters
            ...options.config
        };

        // Algorithm instances will be initialized when needed
        this.algorithms = new Map();
        this.isInitialized = false;
    }

    /**
     * Initialize algorithm instances
     */
    async initialize() {
        if (this.isInitialized) return;

        try {
            // Import and initialize algorithms (will be implemented in subtask 1.2)
            const { CosineAnalyzer } = await import('./algorithms/cosine-analyzer.js');
            const { ASTAnalyzer } = await import('./algorithms/ast-analyzer.js');
            const { NGramAnalyzer } = await import('./algorithms/ngram-analyzer.js');
            const { LevenshteinAnalyzer } = await import('./algorithms/levenshtein-analyzer.js');
            const { MinHashAnalyzer } = await import('./algorithms/minhash-analyzer.js');

            this.algorithms.set('cosine', new CosineAnalyzer(this.config));
            this.algorithms.set('ast', new ASTAnalyzer(this.config));
            this.algorithms.set('ngram', new NGramAnalyzer(this.config));
            this.algorithms.set('levenshtein', new LevenshteinAnalyzer(this.config));
            this.algorithms.set('minHash', new MinHashAnalyzer(this.config));

            this.isInitialized = true;
        } catch (error) {
            console.warn('Some algorithms failed to initialize:', error.message);
            // Continue with available algorithms
            this.isInitialized = true;
        }
    }

    /**
     * Analyze submission for plagiarism using multiple algorithms
     * @param {Object} submission - The submission to analyze
     * @param {Array} corpus - Array of documents to compare against
     * @returns {Promise<Object>} Analysis results with weighted scores
     */
    async analyzeSubmission(submission, corpus = []) {
        await this.initialize();

        const startTime = Date.now();
        const results = {
            submissionId: submission.id,
            overallSimilarity: 0,
            confidence: 0,
            algorithms: {},
            matches: [],
            evidence: [],
            processingTime: 0,
            analyzedAt: new Date().toISOString(),
            metadata: {
                algorithmsUsed: [],
                failedAlgorithms: [],
                processingNotes: []
            }
        };

        // Determine submission type for algorithm selection
        const submissionType = this.detectSubmissionType(submission.content);
        const selectedAlgorithms = this.selectAlgorithms(submissionType);

        // Run algorithms in parallel with timeout protection
        const algorithmPromises = selectedAlgorithms.map(async (algorithmName) => {
            try {
                const algorithm = this.algorithms.get(algorithmName);
                if (!algorithm) {
                    throw new Error(`Algorithm ${algorithmName} not available`);
                }

                const algorithmResult = await Promise.race([
                    algorithm.analyze(submission.content, corpus),
                    this.createTimeoutPromise(this.config.maxProcessingTime)
                ]);

                results.algorithms[algorithmName] = algorithmResult;
                results.metadata.algorithmsUsed.push(algorithmName);
                
                return { name: algorithmName, result: algorithmResult };
            } catch (error) {
                console.warn(`Algorithm ${algorithmName} failed:`, error.message);
                results.metadata.failedAlgorithms.push({
                    name: algorithmName,
                    error: error.message
                });
                return null;
            }
        });

        const algorithmResults = (await Promise.all(algorithmPromises)).filter(Boolean);

        // Calculate weighted overall similarity score
        if (algorithmResults.length > 0) {
            const weightedScore = this.calculateWeightedScore(algorithmResults);
            results.overallSimilarity = weightedScore.score;
            results.confidence = weightedScore.confidence;
            results.matches = this.consolidateMatches(algorithmResults);
            results.evidence = this.generateEvidenceReport(algorithmResults);
        }

        results.processingTime = Date.now() - startTime;
        
        // Add processing notes
        if (results.metadata.failedAlgorithms.length > 0) {
            results.metadata.processingNotes.push(
                `${results.metadata.failedAlgorithms.length} algorithms failed`
            );
        }

        return results;
    }

    /**
     * Calculate weighted similarity score from multiple algorithm results
     * @param {Array} algorithmResults - Results from individual algorithms
     * @returns {Object} Weighted score and confidence
     */
    calculateWeightedScore(algorithmResults) {
        let totalWeight = 0;
        let weightedSum = 0;
        let confidenceSum = 0;

        algorithmResults.forEach(({ name, result }) => {
            const weight = this.weights[name] || 0;
            if (weight > 0 && result.score !== undefined) {
                weightedSum += result.score * weight;
                confidenceSum += (result.confidence || 0.5) * weight;
                totalWeight += weight;
            }
        });

        if (totalWeight === 0) {
            return { score: 0, confidence: 0 };
        }

        // Normalize scores
        const normalizedScore = Math.min(1.0, Math.max(0.0, weightedSum / totalWeight));
        const normalizedConfidence = Math.min(1.0, Math.max(0.0, confidenceSum / totalWeight));

        // Adjust confidence based on number of successful algorithms
        const algorithmCount = algorithmResults.length;
        const maxAlgorithms = Object.keys(this.weights).length;
        const algorithmCoverage = algorithmCount / maxAlgorithms;
        const adjustedConfidence = normalizedConfidence * (0.5 + 0.5 * algorithmCoverage);

        return {
            score: normalizedScore,
            confidence: adjustedConfidence
        };
    }

    /**
     * Detect submission type (text, code, etc.)
     * @param {string} content - Submission content
     * @returns {string} Detected type
     */
    detectSubmissionType(content) {
        // Simple heuristics for type detection
        const codePatterns = [
            /function\s+\w+\s*\(/,
            /class\s+\w+/,
            /import\s+.*from/,
            /def\s+\w+\s*\(/,
            /public\s+class/,
            /#include\s*</,
            /\{\s*[\w\s]*:\s*[\w\s]*\}/
        ];

        const hasCodePatterns = codePatterns.some(pattern => pattern.test(content));
        
        if (hasCodePatterns) {
            return 'code';
        }
        
        return 'text';
    }

    /**
     * Select appropriate algorithms based on submission type
     * @param {string} submissionType - Type of submission
     * @returns {Array} Array of algorithm names to use
     */
    selectAlgorithms(submissionType) {
        const baseAlgorithms = ['cosine', 'ngram', 'levenshtein'];
        
        if (submissionType === 'code') {
            return [...baseAlgorithms, 'ast', 'minHash'];
        }
        
        return [...baseAlgorithms, 'minHash'];
    }

    /**
     * Consolidate matches from multiple algorithms
     * @param {Array} algorithmResults - Results from algorithms
     * @returns {Array} Consolidated matches
     */
    consolidateMatches(algorithmResults) {
        const allMatches = [];
        
        algorithmResults.forEach(({ name, result }) => {
            if (result.matches && Array.isArray(result.matches)) {
                result.matches.forEach(match => {
                    allMatches.push({
                        ...match,
                        algorithm: name,
                        algorithmConfidence: result.confidence || 0.5
                    });
                });
            }
        });

        // Sort by similarity score (highest first)
        return allMatches.sort((a, b) => (b.similarity || 0) - (a.similarity || 0));
    }

    /**
     * Generate comprehensive evidence report
     * @param {Array} algorithmResults - Results from algorithms
     * @returns {Array} Evidence items
     */
    generateEvidenceReport(algorithmResults) {
        const evidence = [];
        
        algorithmResults.forEach(({ name, result }) => {
            if (result.score > this.config.thresholds.low) {
                evidence.push({
                    type: 'algorithm_detection',
                    algorithm: name,
                    score: result.score,
                    confidence: result.confidence || 0.5,
                    description: `${name} algorithm detected ${(result.score * 100).toFixed(1)}% similarity`,
                    matches: result.matches || [],
                    metadata: result.metadata || {}
                });
            }
        });

        return evidence;
    }

    /**
     * Create a timeout promise for algorithm execution
     * @param {number} timeout - Timeout in milliseconds
     * @returns {Promise} Promise that rejects after timeout
     */
    createTimeoutPromise(timeout) {
        return new Promise((_, reject) => {
            setTimeout(() => {
                reject(new Error(`Algorithm execution timed out after ${timeout}ms`));
            }, timeout);
        });
    }

    /**
     * Update algorithm weights
     * @param {Object} newWeights - New weight configuration
     */
    updateWeights(newWeights) {
        this.weights = { ...this.weights, ...newWeights };
    }

    /**
     * Update configuration parameters
     * @param {Object} newConfig - New configuration
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
    }

    /**
     * Get current configuration
     * @returns {Object} Current configuration
     */
    getConfig() {
        return {
            weights: { ...this.weights },
            config: { ...this.config }
        };
    }
}

export { PlagiarismAnalyzer };