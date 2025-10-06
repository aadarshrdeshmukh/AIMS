/**
 * N-gram Analysis Algorithm
 * Implements sequence-based similarity detection for paraphrase identification
 */

import { TextBasedAlgorithm, SimilarityResult, Match } from './similarity-algorithm.js';

class NGramAnalyzer extends TextBasedAlgorithm {
    constructor(config = {}) {
        super(config);
        this.metadata = {
            ...this.metadata,
            name: 'NGramAnalyzer',
            description: 'N-gram sequence analysis for paraphrase detection',
            version: '1.0.0'
        };
        
        this.ngramConfig = {
            nValues: config.nValues || [2, 3, 4], // Character and word n-gram sizes
            minSimilarity: config.minSimilarity || 0.15,
            characterNGrams: config.characterNGrams !== false,
            wordNGrams: config.wordNGrams !== false,
            skipGrams: config.skipGrams === true,
            skipDistance: config.skipDistance || 2,
            ...config.ngramConfig
        };
    }

    /**
     * Analyze similarity using n-gram analysis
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
            
            if (pairResult.score > this.ngramConfig.minSimilarity) {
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
     * Analyze similarity between two texts using n-grams
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzePair(text1, text2) {
        if (!text1 || !text2) {
            return new SimilarityResult(0, 0, []);
        }

        const results = [];
        const allMatches = [];

        // Analyze character n-grams
        if (this.ngramConfig.characterNGrams) {
            for (const n of this.ngramConfig.nValues) {
                const charResult = this.analyzeCharacterNGrams(text1, text2, n);
                results.push({ type: 'character', n, ...charResult });
                allMatches.push(...charResult.matches);
            }
        }

        // Analyze word n-grams
        if (this.ngramConfig.wordNGrams) {
            const tokens1 = this.tokenize(text1);
            const tokens2 = this.tokenize(text2);
            
            for (const n of this.ngramConfig.nValues) {
                const wordResult = this.analyzeWordNGrams(tokens1, tokens2, n);
                results.push({ type: 'word', n, ...wordResult });
                allMatches.push(...wordResult.matches);
            }
        }

        // Analyze skip-grams if enabled
        if (this.ngramConfig.skipGrams) {
            const skipResult = this.analyzeSkipGrams(text1, text2);
            results.push({ type: 'skip', ...skipResult });
            allMatches.push(...skipResult.matches);
        }

        // Calculate overall similarity
        const overallSimilarity = this.calculateOverallSimilarity(results);
        const confidence = this.getConfidenceLevel({ score: overallSimilarity, matches: allMatches });

        // Remove duplicate and overlapping matches
        const uniqueMatches = this.deduplicateMatches(allMatches);

        return new SimilarityResult(overallSimilarity, confidence, uniqueMatches, {
            ngramResults: results,
            analysisTypes: results.map(r => `${r.type}-${r.n || 'skip'}`).join(', ')
        });
    }

    /**
     * Analyze character n-grams
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @param {number} n - N-gram size
     * @returns {Object} Analysis result
     */
    analyzeCharacterNGrams(text1, text2, n) {
        const ngrams1 = this.generateCharacterNGrams(text1, n);
        const ngrams2 = this.generateCharacterNGrams(text2, n);
        
        if (ngrams1.length === 0 || ngrams2.length === 0) {
            return { similarity: 0, matches: [] };
        }

        // Calculate Jaccard similarity
        const set1 = new Set(ngrams1);
        const set2 = new Set(ngrams2);
        const intersection = new Set([...set1].filter(x => set2.has(x)));
        const union = new Set([...set1, ...set2]);
        
        const similarity = intersection.size / union.size;
        
        // Find matching sequences
        const matches = this.findNGramMatches(text1, text2, intersection, n, 'character');
        
        return { similarity, matches };
    }

    /**
     * Analyze word n-grams
     * @param {Array<string>} tokens1 - Source tokens
     * @param {Array<string>} tokens2 - Target tokens
     * @param {number} n - N-gram size
     * @returns {Object} Analysis result
     */
    analyzeWordNGrams(tokens1, tokens2, n) {
        const ngrams1 = this.generateWordNGrams(tokens1, n);
        const ngrams2 = this.generateWordNGrams(tokens2, n);
        
        if (ngrams1.length === 0 || ngrams2.length === 0) {
            return { similarity: 0, matches: [] };
        }

        // Calculate similarity with frequency weighting
        const freq1 = this.calculateNGramFrequencies(ngrams1);
        const freq2 = this.calculateNGramFrequencies(ngrams2);
        
        const similarity = this.calculateWeightedSimilarity(freq1, freq2);
        
        // Find matching word sequences
        const commonNGrams = new Set(ngrams1.filter(ng => ngrams2.includes(ng)));
        const matches = this.findWordNGramMatches(tokens1, tokens2, commonNGrams, n);
        
        return { similarity, matches };
    }

    /**
     * Analyze skip-grams (non-contiguous n-grams)
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Object} Analysis result
     */
    analyzeSkipGrams(text1, text2) {
        const tokens1 = this.tokenize(text1);
        const tokens2 = this.tokenize(text2);
        
        const skipGrams1 = this.generateSkipGrams(tokens1, 3, this.ngramConfig.skipDistance);
        const skipGrams2 = this.generateSkipGrams(tokens2, 3, this.ngramConfig.skipDistance);
        
        if (skipGrams1.length === 0 || skipGrams2.length === 0) {
            return { similarity: 0, matches: [] };
        }

        const set1 = new Set(skipGrams1);
        const set2 = new Set(skipGrams2);
        const intersection = new Set([...set1].filter(x => set2.has(x)));
        
        const similarity = intersection.size / Math.max(set1.size, set2.size);
        
        // Create matches for skip-grams
        const matches = Array.from(intersection).map(skipGram => {
            return new Match(
                skipGram,
                skipGram,
                1.0,
                null,
                'skip_gram'
            );
        });

        return { similarity, matches };
    }

    /**
     * Generate character n-grams
     * @param {string} text - Input text
     * @param {number} n - N-gram size
     * @returns {Array<string>} Array of n-grams
     */
    generateCharacterNGrams(text, n) {
        const ngrams = [];
        const cleanText = text.replace(/\s+/g, ' ');
        
        for (let i = 0; i <= cleanText.length - n; i++) {
            ngrams.push(cleanText.substring(i, i + n));
        }
        
        return ngrams;
    }

    /**
     * Generate word n-grams
     * @param {Array<string>} tokens - Token array
     * @param {number} n - N-gram size
     * @returns {Array<string>} Array of n-grams
     */
    generateWordNGrams(tokens, n) {
        const ngrams = [];
        
        for (let i = 0; i <= tokens.length - n; i++) {
            const ngram = tokens.slice(i, i + n).join(' ');
            ngrams.push(ngram);
        }
        
        return ngrams;
    }

    /**
     * Generate skip-grams
     * @param {Array<string>} tokens - Token array
     * @param {number} n - N-gram size
     * @param {number} skip - Skip distance
     * @returns {Array<string>} Array of skip-grams
     */
    generateSkipGrams(tokens, n, skip) {
        const skipGrams = [];
        
        for (let i = 0; i <= tokens.length - n; i++) {
            for (let s = 0; s <= skip; s++) {
                if (i + n + s <= tokens.length) {
                    const skipGram = [];
                    for (let j = 0; j < n; j++) {
                        skipGram.push(tokens[i + j + (j > 0 ? s : 0)]);
                    }
                    skipGrams.push(skipGram.join(' '));
                }
            }
        }
        
        return skipGrams;
    }

    /**
     * Calculate n-gram frequencies
     * @param {Array<string>} ngrams - Array of n-grams
     * @returns {Map<string, number>} Frequency map
     */
    calculateNGramFrequencies(ngrams) {
        const frequencies = new Map();
        
        ngrams.forEach(ngram => {
            frequencies.set(ngram, (frequencies.get(ngram) || 0) + 1);
        });
        
        return frequencies;
    }

    /**
     * Calculate weighted similarity using frequencies
     * @param {Map<string, number>} freq1 - First frequency map
     * @param {Map<string, number>} freq2 - Second frequency map
     * @returns {number} Weighted similarity
     */
    calculateWeightedSimilarity(freq1, freq2) {
        const allNGrams = new Set([...freq1.keys(), ...freq2.keys()]);
        
        let dotProduct = 0;
        let norm1 = 0;
        let norm2 = 0;
        
        allNGrams.forEach(ngram => {
            const f1 = freq1.get(ngram) || 0;
            const f2 = freq2.get(ngram) || 0;
            
            dotProduct += f1 * f2;
            norm1 += f1 * f1;
            norm2 += f2 * f2;
        });
        
        if (norm1 === 0 || norm2 === 0) return 0;
        
        return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
    }

    /**
     * Find n-gram matches in texts
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @param {Set<string>} commonNGrams - Common n-grams
     * @param {number} n - N-gram size
     * @param {string} type - Match type
     * @returns {Array<Match>} Array of matches
     */
    findNGramMatches(text1, text2, commonNGrams, n, type) {
        const matches = [];
        
        commonNGrams.forEach(ngram => {
            const positions1 = this.findNGramPositions(text1, ngram);
            const positions2 = this.findNGramPositions(text2, ngram);
            
            positions1.forEach(pos1 => {
                positions2.forEach(pos2 => {
                    const match = new Match(
                        ngram,
                        ngram,
                        1.0,
                        { start: pos1, end: pos1 + ngram.length },
                        `${type}_ngram`
                    );
                    
                    match.setMetadata({
                        algorithm: 'ngram',
                        ngramSize: n,
                        ngramType: type,
                        sourcePosition: pos1,
                        targetPosition: pos2
                    });
                    
                    matches.push(match);
                });
            });
        });
        
        return matches;
    }

    /**
     * Find word n-gram matches
     * @param {Array<string>} tokens1 - Source tokens
     * @param {Array<string>} tokens2 - Target tokens
     * @param {Set<string>} commonNGrams - Common n-grams
     * @param {number} n - N-gram size
     * @returns {Array<Match>} Array of matches
     */
    findWordNGramMatches(tokens1, tokens2, commonNGrams, n) {
        const matches = [];
        
        commonNGrams.forEach(ngram => {
            const ngramTokens = ngram.split(' ');
            
            // Find positions in token arrays
            const positions1 = this.findTokenSequencePositions(tokens1, ngramTokens);
            const positions2 = this.findTokenSequencePositions(tokens2, ngramTokens);
            
            positions1.forEach(pos1 => {
                positions2.forEach(pos2 => {
                    const match = new Match(
                        ngram,
                        ngram,
                        1.0,
                        { start: pos1, end: pos1 + n },
                        'word_ngram'
                    );
                    
                    match.setMetadata({
                        algorithm: 'ngram',
                        ngramSize: n,
                        ngramType: 'word',
                        sourceTokenPosition: pos1,
                        targetTokenPosition: pos2
                    });
                    
                    matches.push(match);
                });
            });
        });
        
        return matches;
    }

    /**
     * Find positions of n-gram in text
     * @param {string} text - Text to search
     * @param {string} ngram - N-gram to find
     * @returns {Array<number>} Array of positions
     */
    findNGramPositions(text, ngram) {
        const positions = [];
        let index = text.indexOf(ngram);
        
        while (index !== -1) {
            positions.push(index);
            index = text.indexOf(ngram, index + 1);
        }
        
        return positions;
    }

    /**
     * Find positions of token sequence
     * @param {Array<string>} tokens - Token array
     * @param {Array<string>} sequence - Sequence to find
     * @returns {Array<number>} Array of positions
     */
    findTokenSequencePositions(tokens, sequence) {
        const positions = [];
        
        for (let i = 0; i <= tokens.length - sequence.length; i++) {
            let match = true;
            for (let j = 0; j < sequence.length; j++) {
                if (tokens[i + j] !== sequence[j]) {
                    match = false;
                    break;
                }
            }
            if (match) {
                positions.push(i);
            }
        }
        
        return positions;
    }

    /**
     * Calculate overall similarity from multiple n-gram results
     * @param {Array<Object>} results - Array of n-gram results
     * @returns {number} Overall similarity
     */
    calculateOverallSimilarity(results) {
        if (results.length === 0) return 0;
        
        // Weight different n-gram types
        const weights = {
            character: 0.3,
            word: 0.5,
            skip: 0.2
        };
        
        let weightedSum = 0;
        let totalWeight = 0;
        
        results.forEach(result => {
            const weight = weights[result.type] || 0.1;
            weightedSum += result.similarity * weight;
            totalWeight += weight;
        });
        
        return totalWeight > 0 ? weightedSum / totalWeight : 0;
    }

    /**
     * Remove duplicate and overlapping matches
     * @param {Array<Match>} matches - Array of matches
     * @returns {Array<Match>} Deduplicated matches
     */
    deduplicateMatches(matches) {
        if (matches.length === 0) return matches;
        
        // Sort by similarity (highest first)
        matches.sort((a, b) => b.similarity - a.similarity);
        
        const unique = [];
        const seen = new Set();
        
        matches.forEach(match => {
            const key = `${match.sourceText}-${match.targetText}-${match.type}`;
            if (!seen.has(key)) {
                seen.add(key);
                unique.push(match);
            }
        });
        
        return unique;
    }
}

export { NGramAnalyzer };