/**
 * Cosine Similarity Algorithm with TF-IDF weighting
 * Implements semantic similarity analysis for text-based plagiarism detection
 */

import { TextBasedAlgorithm, SimilarityResult, Match } from './similarity-algorithm.js';

class CosineAnalyzer extends TextBasedAlgorithm {
    constructor(config = {}) {
        super(config);
        this.metadata = {
            ...this.metadata,
            name: 'CosineAnalyzer',
            description: 'TF-IDF weighted cosine similarity analysis',
            version: '1.0.0'
        };
        
        this.cosineConfig = {
            minSimilarity: config.minSimilarity || 0.1,
            maxMatches: config.maxMatches || 50,
            windowSize: config.windowSize || 100,
            ...config.cosineConfig
        };
    }

    /**
     * Analyze similarity using cosine similarity with TF-IDF
     * @param {string} text1 - Source text
     * @param {string|Array} text2OrCorpus - Target text or corpus
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyze(text1, text2OrCorpus) {
        const startTime = Date.now();
        
        try {
            const processedText1 = this.preprocessText(text1);
            
            if (Array.isArray(text2OrCorpus)) {
                // Corpus analysis
                return await this.analyzeAgainstCorpus(processedText1, text2OrCorpus);
            } else {
                // Single document analysis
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
     * Analyze text against a corpus of documents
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
            const processedDoc = this.preprocessText(docText);
            
            const pairResult = await this.analyzePair(text, processedDoc);
            
            if (pairResult.score > this.cosineConfig.minSimilarity) {
                // Add document metadata to matches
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

        // Sort matches by similarity and limit
        matches.sort((a, b) => b.similarity - a.similarity);
        const limitedMatches = matches.slice(0, this.cosineConfig.maxMatches);

        const confidence = this.getConfidenceLevel({ score: maxSimilarity, matches: limitedMatches });
        
        return new SimilarityResult(maxSimilarity, confidence, limitedMatches, {
            corpusSize: corpus.length,
            totalMatches: matches.length
        });
    }

    /**
     * Analyze similarity between two texts
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzePair(text1, text2) {
        if (!text1 || !text2) {
            return new SimilarityResult(0, 0, []);
        }

        // Tokenize texts
        const tokens1 = this.tokenize(text1);
        const tokens2 = this.tokenize(text2);
        
        if (tokens1.length === 0 || tokens2.length === 0) {
            return new SimilarityResult(0, 0, []);
        }

        // Build vocabulary and calculate TF-IDF
        const vocabulary = this.buildVocabulary([tokens1, tokens2]);
        const tfidf1 = this.calculateTFIDF(tokens1, vocabulary, [tokens1, tokens2]);
        const tfidf2 = this.calculateTFIDF(tokens2, vocabulary, [tokens1, tokens2]);

        // Calculate cosine similarity
        const similarity = this.cosineSimilarity(tfidf1, tfidf2);
        
        // Find matching passages
        const matches = this.findMatchingPassages(text1, text2, tokens1, tokens2);
        
        const confidence = this.getConfidenceLevel({ score: similarity, matches });
        
        return new SimilarityResult(similarity, confidence, matches, {
            vocabularySize: vocabulary.size,
            text1Length: tokens1.length,
            text2Length: tokens2.length
        });
    }

    /**
     * Build vocabulary from token arrays
     * @param {Array<Array<string>>} tokenArrays - Arrays of tokens
     * @returns {Set<string>} Vocabulary set
     */
    buildVocabulary(tokenArrays) {
        const vocabulary = new Set();
        tokenArrays.forEach(tokens => {
            tokens.forEach(token => vocabulary.add(token));
        });
        return vocabulary;
    }

    /**
     * Calculate TF-IDF vector for tokens
     * @param {Array<string>} tokens - Token array
     * @param {Set<string>} vocabulary - Vocabulary set
     * @param {Array<Array<string>>} corpus - Corpus for IDF calculation
     * @returns {Map<string, number>} TF-IDF vector
     */
    calculateTFIDF(tokens, vocabulary, corpus) {
        const tfidf = new Map();
        const tf = this.calculateTF(tokens);
        const idf = this.calculateIDF(vocabulary, corpus);
        
        vocabulary.forEach(term => {
            const tfValue = tf.get(term) || 0;
            const idfValue = idf.get(term) || 0;
            tfidf.set(term, tfValue * idfValue);
        });
        
        return tfidf;
    }

    /**
     * Calculate term frequency
     * @param {Array<string>} tokens - Token array
     * @returns {Map<string, number>} TF map
     */
    calculateTF(tokens) {
        const tf = new Map();
        const totalTokens = tokens.length;
        
        tokens.forEach(token => {
            tf.set(token, (tf.get(token) || 0) + 1);
        });
        
        // Normalize by total tokens
        tf.forEach((count, term) => {
            tf.set(term, count / totalTokens);
        });
        
        return tf;
    }

    /**
     * Calculate inverse document frequency
     * @param {Set<string>} vocabulary - Vocabulary set
     * @param {Array<Array<string>>} corpus - Corpus of token arrays
     * @returns {Map<string, number>} IDF map
     */
    calculateIDF(vocabulary, corpus) {
        const idf = new Map();
        const totalDocs = corpus.length;
        
        vocabulary.forEach(term => {
            const docsWithTerm = corpus.filter(doc => doc.includes(term)).length;
            const idfValue = Math.log(totalDocs / (1 + docsWithTerm));
            idf.set(term, idfValue);
        });
        
        return idf;
    }

    /**
     * Calculate cosine similarity between two TF-IDF vectors
     * @param {Map<string, number>} vector1 - First TF-IDF vector
     * @param {Map<string, number>} vector2 - Second TF-IDF vector
     * @returns {number} Cosine similarity (0-1)
     */
    cosineSimilarity(vector1, vector2) {
        let dotProduct = 0;
        let norm1 = 0;
        let norm2 = 0;
        
        const allTerms = new Set([...vector1.keys(), ...vector2.keys()]);
        
        allTerms.forEach(term => {
            const val1 = vector1.get(term) || 0;
            const val2 = vector2.get(term) || 0;
            
            dotProduct += val1 * val2;
            norm1 += val1 * val1;
            norm2 += val2 * val2;
        });
        
        if (norm1 === 0 || norm2 === 0) {
            return 0;
        }
        
        return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
    }

    /**
     * Find matching passages between two texts
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @param {Array<string>} tokens1 - Source tokens
     * @param {Array<string>} tokens2 - Target tokens
     * @returns {Array<Match>} Array of matches
     */
    findMatchingPassages(text1, text2, tokens1, tokens2) {
        const matches = [];
        const windowSize = this.cosineConfig.windowSize;
        
        // Sliding window approach to find similar passages
        for (let i = 0; i <= tokens1.length - windowSize; i += Math.floor(windowSize / 2)) {
            const window1 = tokens1.slice(i, i + windowSize);
            const windowText1 = window1.join(' ');
            
            for (let j = 0; j <= tokens2.length - windowSize; j += Math.floor(windowSize / 2)) {
                const window2 = tokens2.slice(j, j + windowSize);
                const windowText2 = window2.join(' ');
                
                // Calculate similarity for this window pair
                const vocab = this.buildVocabulary([window1, window2]);
                const tfidf1 = this.calculateTFIDF(window1, vocab, [window1, window2]);
                const tfidf2 = this.calculateTFIDF(window2, vocab, [window1, window2]);
                const similarity = this.cosineSimilarity(tfidf1, tfidf2);
                
                if (similarity > this.cosineConfig.minSimilarity) {
                    const match = new Match(
                        windowText1,
                        windowText2,
                        similarity,
                        { start: i, end: i + windowSize },
                        'passage'
                    );
                    
                    match.setMetadata({
                        algorithm: 'cosine',
                        windowSize: windowSize,
                        sourcePosition: i,
                        targetPosition: j
                    });
                    
                    matches.push(match);
                }
            }
        }
        
        // Remove overlapping matches, keeping the highest similarity
        return this.removeOverlappingMatches(matches);
    }

    /**
     * Remove overlapping matches, keeping the best ones
     * @param {Array<Match>} matches - Array of matches
     * @returns {Array<Match>} Filtered matches
     */
    removeOverlappingMatches(matches) {
        if (matches.length === 0) return matches;
        
        // Sort by similarity (highest first)
        matches.sort((a, b) => b.similarity - a.similarity);
        
        const filtered = [];
        const used = new Set();
        
        matches.forEach(match => {
            const start = match.position.start;
            const end = match.position.end;
            
            // Check if this range overlaps with any already used range
            let overlaps = false;
            for (let i = start; i < end; i++) {
                if (used.has(i)) {
                    overlaps = true;
                    break;
                }
            }
            
            if (!overlaps) {
                filtered.push(match);
                // Mark this range as used
                for (let i = start; i < end; i++) {
                    used.add(i);
                }
            }
        });
        
        return filtered;
    }
}

export { CosineAnalyzer };