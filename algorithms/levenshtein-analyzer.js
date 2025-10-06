/**
 * Levenshtein Distance Algorithm
 * Implements edit distance analysis for detecting minor text modifications
 */

import { TextBasedAlgorithm, SimilarityResult, Match } from './similarity-algorithm.js';

class LevenshteinAnalyzer extends TextBasedAlgorithm {
    constructor(config = {}) {
        super(config);
        this.metadata = {
            ...this.metadata,
            name: 'LevenshteinAnalyzer',
            description: 'Edit distance analysis for detecting text modifications',
            version: '1.0.0'
        };
        
        this.levenshteinConfig = {
            minSimilarity: config.minSimilarity || 0.2,
            maxLength: config.maxLength || 1000, // Max text length for comparison
            windowSize: config.windowSize || 200, // Sliding window size
            stepSize: config.stepSize || 50, // Step size for sliding window
            normalizeByLength: config.normalizeByLength !== false,
            ...config.levenshteinConfig
        };
    }

    /**
     * Analyze similarity using Levenshtein distance
     * @param {string} text1 - Source text
     * @param {string|Array} text2OrCorpus - Target text or corpus
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyze(text1, text2OrCorpus) {
        const startTime = Date.now();
        
        try {
            const processedText1 = this.preprocessText(text1);
            
            if (Array.isArray(text2OrCorpus)) {
                return await this.analyzeAgainstCorpus(processedText1, text2OrCorpus);
            } else {
                const processedText2 = this.preprocessText(text2OrCorpus);
                return await this.analyzePair(processedText1, processedText2);
            }
        } catch (error) {
            return new SimilarityResult(0, 0, [], {
                error: error.message,
                executionTime: Date.now() - startTime
            });
        }
    }

    /**
     * Analyze text against a corpus
     * @param {string} text - Source text
     * @param {Array} corpus - Array of documents
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzeAgainstCorpus(text, corpus) {
        const matches = [];
        let maxSimilarity = 0;
        
        for (let i = 0; i < corpus.length; i++) {
            const doc = corpus[i];
            const docText = typeof doc === 'string' ? doc : doc.content || '';
            
            const pairResult = await this.analyzePair(text, docText);
            
            if (pairResult.score > this.levenshteinConfig.minSimilarity) {
                pairResult.matches.forEach(match => {
                    match.metadata = {
                        ...match.metadata,
                        sourceDocument: i,
                        documentId: doc.id || `doc_${i}`
                    };
                });
                
                matches.push(...pairResult.matches);
                maxSimilarity = Math.max(maxSimilarity, pairResult.score);
            }
        }

        matches.sort((a, b) => b.similarity - a.similarity);
        const confidence = this.getConfidenceLevel({ score: maxSimilarity, matches });
        
        return new SimilarityResult(maxSimilarity, confidence, matches, {
            corpusSize: corpus.length,
            totalMatches: matches.length
        });
    }

    /**
     * Analyze similarity between two texts using Levenshtein distance
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzePair(text1, text2) {
        if (!text1 || !text2) {
            return new SimilarityResult(0, 0, []);
        }

        // Handle very long texts by using sliding window approach
        if (text1.length > this.levenshteinConfig.maxLength || 
            text2.length > this.levenshteinConfig.maxLength) {
            return await this.analyzeLongTexts(text1, text2);
        }

        // Direct comparison for shorter texts
        const distance = this.calculateLevenshteinDistance(text1, text2);
        const maxLength = Math.max(text1.length, text2.length);
        const similarity = maxLength > 0 ? 1 - (distance / maxLength) : 1;
        
        // Find specific edit operations and matching segments
        const matches = this.findEditMatches(text1, text2, distance);
        const confidence = this.getConfidenceLevel({ score: similarity, matches });
        
        return new SimilarityResult(similarity, confidence, matches, {
            editDistance: distance,
            maxLength: maxLength,
            editOperations: this.analyzeEditOperations(text1, text2)
        });
    }

    /**
     * Analyze long texts using sliding window approach
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzeLongTexts(text1, text2) {
        const matches = [];
        let maxSimilarity = 0;
        let totalComparisons = 0;
        let totalSimilarity = 0;

        const windowSize = this.levenshteinConfig.windowSize;
        const stepSize = this.levenshteinConfig.stepSize;

        // Sliding window over text1
        for (let i = 0; i <= text1.length - windowSize; i += stepSize) {
            const window1 = text1.substring(i, i + windowSize);
            
            // Compare with sliding window over text2
            for (let j = 0; j <= text2.length - windowSize; j += stepSize) {
                const window2 = text2.substring(j, j + windowSize);
                
                const distance = this.calculateLevenshteinDistance(window1, window2);
                const similarity = 1 - (distance / windowSize);
                
                totalComparisons++;
                totalSimilarity += similarity;
                maxSimilarity = Math.max(maxSimilarity, similarity);
                
                if (similarity > this.levenshteinConfig.minSimilarity) {
                    const match = new Match(
                        window1,
                        window2,
                        similarity,
                        { start: i, end: i + windowSize },
                        'edit_distance'
                    );
                    
                    match.setMetadata({
                        algorithm: 'levenshtein',
                        editDistance: distance,
                        windowSize: windowSize,
                        sourcePosition: i,
                        targetPosition: j
                    });
                    
                    matches.push(match);
                }
            }
        }

        // Remove overlapping matches
        const filteredMatches = this.removeOverlappingMatches(matches);
        
        const avgSimilarity = totalComparisons > 0 ? totalSimilarity / totalComparisons : 0;
        const confidence = this.getConfidenceLevel({ score: maxSimilarity, matches: filteredMatches });
        
        return new SimilarityResult(maxSimilarity, confidence, filteredMatches, {
            averageSimilarity: avgSimilarity,
            totalComparisons: totalComparisons,
            windowAnalysis: true
        });
    }

    /**
     * Calculate Levenshtein distance between two strings
     * @param {string} str1 - First string
     * @param {string} str2 - Second string
     * @returns {number} Edit distance
     */
    calculateLevenshteinDistance(str1, str2) {
        const len1 = str1.length;
        const len2 = str2.length;
        
        // Create matrix
        const matrix = Array(len1 + 1).fill().map(() => Array(len2 + 1).fill(0));
        
        // Initialize first row and column
        for (let i = 0; i <= len1; i++) {
            matrix[i][0] = i;
        }
        for (let j = 0; j <= len2; j++) {
            matrix[0][j] = j;
        }
        
        // Fill matrix
        for (let i = 1; i <= len1; i++) {
            for (let j = 1; j <= len2; j++) {
                const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
                
                matrix[i][j] = Math.min(
                    matrix[i - 1][j] + 1,     // deletion
                    matrix[i][j - 1] + 1,     // insertion
                    matrix[i - 1][j - 1] + cost // substitution
                );
            }
        }
        
        return matrix[len1][len2];
    }

    /**
     * Find matching segments based on edit distance analysis
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @param {number} distance - Edit distance
     * @returns {Array<Match>} Array of matches
     */
    findEditMatches(text1, text2, distance) {
        const matches = [];
        
        // If texts are very similar, find the longest common subsequences
        const maxLength = Math.max(text1.length, text2.length);
        const similarity = 1 - (distance / maxLength);
        
        if (similarity > 0.7) {
            const lcs = this.findLongestCommonSubsequences(text1, text2);
            
            lcs.forEach(subsequence => {
                if (subsequence.length > 10) { // Only include substantial matches
                    const match = new Match(
                        subsequence,
                        subsequence,
                        1.0,
                        null,
                        'common_subsequence'
                    );
                    
                    match.setMetadata({
                        algorithm: 'levenshtein',
                        matchType: 'lcs',
                        length: subsequence.length
                    });
                    
                    matches.push(match);
                }
            });
        }
        
        // Find character-level differences for detailed analysis
        if (text1.length < 500 && text2.length < 500) {
            const editOps = this.getEditOperations(text1, text2);
            const unchangedSegments = this.findUnchangedSegments(text1, text2, editOps);
            
            unchangedSegments.forEach(segment => {
                if (segment.text.length > 5) {
                    const match = new Match(
                        segment.text,
                        segment.text,
                        1.0,
                        { start: segment.start, end: segment.end },
                        'unchanged_segment'
                    );
                    
                    match.setMetadata({
                        algorithm: 'levenshtein',
                        matchType: 'unchanged',
                        editOperations: editOps.length
                    });
                    
                    matches.push(match);
                }
            });
        }
        
        return matches;
    }

    /**
     * Find longest common subsequences
     * @param {string} text1 - First text
     * @param {string} text2 - Second text
     * @returns {Array<string>} Array of common subsequences
     */
    findLongestCommonSubsequences(text1, text2) {
        const subsequences = [];
        const len1 = text1.length;
        const len2 = text2.length;
        
        // Dynamic programming approach for LCS
        const lcs = Array(len1 + 1).fill().map(() => Array(len2 + 1).fill(0));
        
        for (let i = 1; i <= len1; i++) {
            for (let j = 1; j <= len2; j++) {
                if (text1[i - 1] === text2[j - 1]) {
                    lcs[i][j] = lcs[i - 1][j - 1] + 1;
                } else {
                    lcs[i][j] = Math.max(lcs[i - 1][j], lcs[i][j - 1]);
                }
            }
        }
        
        // Backtrack to find actual subsequences
        const result = this.backtrackLCS(text1, text2, lcs, len1, len2);
        if (result.length > 0) {
            subsequences.push(result);
        }
        
        return subsequences;
    }

    /**
     * Backtrack to reconstruct LCS
     * @param {string} text1 - First text
     * @param {string} text2 - Second text
     * @param {Array<Array<number>>} lcs - LCS matrix
     * @param {number} i - Current position in text1
     * @param {number} j - Current position in text2
     * @returns {string} LCS string
     */
    backtrackLCS(text1, text2, lcs, i, j) {
        if (i === 0 || j === 0) {
            return '';
        }
        
        if (text1[i - 1] === text2[j - 1]) {
            return this.backtrackLCS(text1, text2, lcs, i - 1, j - 1) + text1[i - 1];
        }
        
        if (lcs[i - 1][j] > lcs[i][j - 1]) {
            return this.backtrackLCS(text1, text2, lcs, i - 1, j);
        } else {
            return this.backtrackLCS(text1, text2, lcs, i, j - 1);
        }
    }

    /**
     * Get detailed edit operations
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Array<Object>} Array of edit operations
     */
    getEditOperations(text1, text2) {
        const operations = [];
        const len1 = text1.length;
        const len2 = text2.length;
        
        // Simplified edit operation detection
        let i = 0, j = 0;
        
        while (i < len1 && j < len2) {
            if (text1[i] === text2[j]) {
                i++;
                j++;
            } else {
                // Look ahead to determine operation type
                let foundMatch = false;
                
                // Check for insertion
                for (let k = j + 1; k < Math.min(j + 5, len2); k++) {
                    if (text1[i] === text2[k]) {
                        operations.push({
                            type: 'insert',
                            position: i,
                            text: text2.substring(j, k)
                        });
                        j = k;
                        foundMatch = true;
                        break;
                    }
                }
                
                if (!foundMatch) {
                    // Check for deletion
                    for (let k = i + 1; k < Math.min(i + 5, len1); k++) {
                        if (text1[k] === text2[j]) {
                            operations.push({
                                type: 'delete',
                                position: i,
                                text: text1.substring(i, k)
                            });
                            i = k;
                            foundMatch = true;
                            break;
                        }
                    }
                }
                
                if (!foundMatch) {
                    // Substitution
                    operations.push({
                        type: 'substitute',
                        position: i,
                        from: text1[i],
                        to: text2[j]
                    });
                    i++;
                    j++;
                }
            }
        }
        
        return operations;
    }

    /**
     * Find unchanged segments between texts
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @param {Array<Object>} editOps - Edit operations
     * @returns {Array<Object>} Unchanged segments
     */
    findUnchangedSegments(text1, text2, editOps) {
        const segments = [];
        let lastPos = 0;
        
        editOps.forEach(op => {
            if (op.position > lastPos) {
                const segmentText = text1.substring(lastPos, op.position);
                if (segmentText.trim().length > 0) {
                    segments.push({
                        text: segmentText,
                        start: lastPos,
                        end: op.position
                    });
                }
            }
            lastPos = op.position + (op.text ? op.text.length : 1);
        });
        
        // Add final segment if exists
        if (lastPos < text1.length) {
            const segmentText = text1.substring(lastPos);
            if (segmentText.trim().length > 0) {
                segments.push({
                    text: segmentText,
                    start: lastPos,
                    end: text1.length
                });
            }
        }
        
        return segments;
    }

    /**
     * Analyze types of edit operations
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Object} Edit operation analysis
     */
    analyzeEditOperations(text1, text2) {
        const operations = this.getEditOperations(text1, text2);
        
        const analysis = {
            totalOperations: operations.length,
            insertions: operations.filter(op => op.type === 'insert').length,
            deletions: operations.filter(op => op.type === 'delete').length,
            substitutions: operations.filter(op => op.type === 'substitute').length,
            operationDensity: operations.length / Math.max(text1.length, text2.length, 1)
        };
        
        return analysis;
    }

    /**
     * Remove overlapping matches
     * @param {Array<Match>} matches - Array of matches
     * @returns {Array<Match>} Filtered matches
     */
    removeOverlappingMatches(matches) {
        if (matches.length === 0) return matches;
        
        // Sort by similarity (highest first)
        matches.sort((a, b) => b.similarity - a.similarity);
        
        const filtered = [];
        const usedRanges = [];
        
        matches.forEach(match => {
            if (!match.position) {
                filtered.push(match);
                return;
            }
            
            const start = match.position.start;
            const end = match.position.end;
            
            // Check for overlap with existing ranges
            const overlaps = usedRanges.some(range => 
                (start >= range.start && start < range.end) ||
                (end > range.start && end <= range.end) ||
                (start <= range.start && end >= range.end)
            );
            
            if (!overlaps) {
                filtered.push(match);
                usedRanges.push({ start, end });
            }
        });
        
        return filtered;
    }
}

export { LevenshteinAnalyzer };