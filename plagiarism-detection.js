// AcademicGuard Plagiarism Detection System
// Comprehensive DSA algorithms for text similarity detection

class PlagiarismDetector {
    constructor() {
        this.stopWords = new Set([
            'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
            'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
            'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those'
        ]);
        
        // Prime numbers for hash functions
        this.primes = [
            2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71,
            73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151,
            157, 163, 167, 173, 179, 181, 191, 193, 197, 199, 211, 223, 227, 229, 233, 239
        ];
        
        this.largePrime = 1000000007;
        this.base = 256;
    }

    // ==================== TEXT PREPROCESSING ====================

    /**
     * Clean and normalize text for analysis
     * @param {string} text - Raw text input
     * @returns {string} - Cleaned and normalized text
     */
    preprocessText(text) {
        if (!text || typeof text !== 'string') {
            throw new Error('Invalid text input');
        }

        return text
            .toLowerCase()
            .replace(/[^\w\s]/g, ' ')  // Remove punctuation
            .replace(/\s+/g, ' ')      // Normalize whitespace
            .trim();
    }

    /**
     * Tokenize text into words
     * @param {string} text - Preprocessed text
     * @param {boolean} removeStopWords - Whether to remove stop words
     * @returns {string[]} - Array of tokens
     */
    tokenize(text, removeStopWords = false) {
        const tokens = this.preprocessText(text).split(' ').filter(token => token.length > 0);
        
        if (removeStopWords) {
            return tokens.filter(token => !this.stopWords.has(token));
        }
        
        return tokens;
    }

    // ==================== SHINGLING ALGORITHM ====================

    /**
     * Generate k-shingles from text
     * @param {string} text - Input text
     * @param {number} k - Shingle size (default: 4)
     * @returns {Set<string>} - Set of k-shingles
     */
    generateShingles(text, k = 4) {
        try {
            const tokens = this.tokenize(text);
            const shingles = new Set();

            if (tokens.length < k) {
                // If text is shorter than k, use the entire text as a single shingle
                shingles.add(tokens.join(' '));
                return shingles;
            }

            for (let i = 0; i <= tokens.length - k; i++) {
                const shingle = tokens.slice(i, i + k).join(' ');
                shingles.add(shingle);
            }

            return shingles;
        } catch (error) {
            console.error('Error generating shingles:', error);
            return new Set();
        }
    }

    /**
     * Generate character-based shingles
     * @param {string} text - Input text
     * @param {number} k - Shingle size (default: 5)
     * @returns {Set<string>} - Set of character k-shingles
     */
    generateCharacterShingles(text, k = 5) {
        try {
            const cleanText = this.preprocessText(text).replace(/\s/g, '');
            const shingles = new Set();

            if (cleanText.length < k) {
                shingles.add(cleanText);
                return shingles;
            }

            for (let i = 0; i <= cleanText.length - k; i++) {
                shingles.add(cleanText.substring(i, i + k));
            }

            return shingles;
        } catch (error) {
            console.error('Error generating character shingles:', error);
            return new Set();
        }
    }

    // ==================== MINHASH ALGORITHM ====================

    /**
     * Generate hash value for a string
     * @param {string} str - Input string
     * @param {number} prime - Prime number for hashing
     * @returns {number} - Hash value
     */
    hashString(str, prime) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = (hash * this.base + str.charCodeAt(i)) % this.largePrime;
        }
        return (hash * prime) % this.largePrime;
    }

    /**
     * Generate MinHash signature for a set of shingles
     * @param {Set<string>} shingles - Set of shingles
     * @param {number} numHashes - Number of hash functions (default: 100)
     * @returns {number[]} - MinHash signature
     */
    generateMinHashSignature(shingles, numHashes = 100) {
        try {
            const signature = new Array(numHashes).fill(Infinity);
            const shingleArray = Array.from(shingles);

            for (let i = 0; i < numHashes; i++) {
                const prime = this.primes[i % this.primes.length];
                
                for (const shingle of shingleArray) {
                    const hashValue = this.hashString(shingle, prime);
                    signature[i] = Math.min(signature[i], hashValue);
                }
            }

            return signature;
        } catch (error) {
            console.error('Error generating MinHash signature:', error);
            return [];
        }
    }

    /**
     * Estimate Jaccard similarity using MinHash signatures
     * @param {number[]} sig1 - First MinHash signature
     * @param {number[]} sig2 - Second MinHash signature
     * @returns {number} - Estimated Jaccard similarity (0-1)
     */
    minHashSimilarity(sig1, sig2) {
        try {
            if (sig1.length !== sig2.length) {
                throw new Error('Signatures must have the same length');
            }

            let matches = 0;
            for (let i = 0; i < sig1.length; i++) {
                if (sig1[i] === sig2[i]) {
                    matches++;
                }
            }

            return matches / sig1.length;
        } catch (error) {
            console.error('Error calculating MinHash similarity:', error);
            return 0;
        }
    }

    // ==================== JACCARD SIMILARITY ====================

    /**
     * Calculate exact Jaccard similarity between two sets
     * @param {Set} set1 - First set
     * @param {Set} set2 - Second set
     * @returns {number} - Jaccard similarity (0-1)
     */
    jaccardSimilarity(set1, set2) {
        try {
            if (set1.size === 0 && set2.size === 0) {
                return 1.0; // Both empty sets are identical
            }

            const intersection = new Set([...set1].filter(x => set2.has(x)));
            const union = new Set([...set1, ...set2]);

            return intersection.size / union.size;
        } catch (error) {
            console.error('Error calculating Jaccard similarity:', error);
            return 0;
        }
    }

    // ==================== TF-IDF WITH COSINE SIMILARITY ====================

    /**
     * Calculate term frequency for a document
     * @param {string[]} tokens - Document tokens
     * @returns {Map<string, number>} - Term frequency map
     */
    calculateTF(tokens) {
        const tf = new Map();
        const totalTerms = tokens.length;

        for (const token of tokens) {
            tf.set(token, (tf.get(token) || 0) + 1);
        }

        // Normalize by total terms
        for (const [term, freq] of tf.entries()) {
            tf.set(term, freq / totalTerms);
        }

        return tf;
    }

    /**
     * Calculate inverse document frequency
     * @param {string[][]} documents - Array of tokenized documents
     * @returns {Map<string, number>} - IDF map
     */
    calculateIDF(documents) {
        const idf = new Map();
        const totalDocs = documents.length;
        const vocabulary = new Set();

        // Build vocabulary
        for (const doc of documents) {
            for (const token of doc) {
                vocabulary.add(token);
            }
        }

        // Calculate IDF for each term
        for (const term of vocabulary) {
            let docCount = 0;
            for (const doc of documents) {
                if (doc.includes(term)) {
                    docCount++;
                }
            }
            idf.set(term, Math.log(totalDocs / docCount));
        }

        return idf;
    }

    /**
     * Calculate TF-IDF vector for a document
     * @param {string[]} tokens - Document tokens
     * @param {Map<string, number>} idf - IDF map
     * @returns {Map<string, number>} - TF-IDF vector
     */
    calculateTFIDF(tokens, idf) {
        const tf = this.calculateTF(tokens);
        const tfidf = new Map();

        for (const [term, tfValue] of tf.entries()) {
            const idfValue = idf.get(term) || 0;
            tfidf.set(term, tfValue * idfValue);
        }

        return tfidf;
    }

    /**
     * Calculate cosine similarity between two TF-IDF vectors
     * @param {Map<string, number>} vec1 - First TF-IDF vector
     * @param {Map<string, number>} vec2 - Second TF-IDF vector
     * @returns {number} - Cosine similarity (0-1)
     */
    cosineSimilarity(vec1, vec2) {
        try {
            const terms = new Set([...vec1.keys(), ...vec2.keys()]);
            
            let dotProduct = 0;
            let norm1 = 0;
            let norm2 = 0;

            for (const term of terms) {
                const val1 = vec1.get(term) || 0;
                const val2 = vec2.get(term) || 0;

                dotProduct += val1 * val2;
                norm1 += val1 * val1;
                norm2 += val2 * val2;
            }

            if (norm1 === 0 || norm2 === 0) {
                return 0;
            }

            return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
        } catch (error) {
            console.error('Error calculating cosine similarity:', error);
            return 0;
        }
    }

    // ==================== LEVENSHTEIN DISTANCE ====================

    /**
     * Calculate Levenshtein distance between two strings
     * @param {string} str1 - First string
     * @param {string} str2 - Second string
     * @returns {number} - Edit distance
     */
    levenshteinDistance(str1, str2) {
        try {
            const m = str1.length;
            const n = str2.length;

            // Create DP table
            const dp = Array(m + 1).fill().map(() => Array(n + 1).fill(0));

            // Initialize base cases
            for (let i = 0; i <= m; i++) {
                dp[i][0] = i;
            }
            for (let j = 0; j <= n; j++) {
                dp[0][j] = j;
            }

            // Fill DP table
            for (let i = 1; i <= m; i++) {
                for (let j = 1; j <= n; j++) {
                    if (str1[i - 1] === str2[j - 1]) {
                        dp[i][j] = dp[i - 1][j - 1];
                    } else {
                        dp[i][j] = 1 + Math.min(
                            dp[i - 1][j],     // deletion
                            dp[i][j - 1],     // insertion
                            dp[i - 1][j - 1]  // substitution
                        );
                    }
                }
            }

            return dp[m][n];
        } catch (error) {
            console.error('Error calculating Levenshtein distance:', error);
            return Math.max(str1.length, str2.length);
        }
    }

    /**
     * Convert Levenshtein distance to similarity score
     * @param {string} str1 - First string
     * @param {string} str2 - Second string
     * @returns {number} - Similarity score (0-1)
     */
    levenshteinSimilarity(str1, str2) {
        try {
            const distance = this.levenshteinDistance(str1, str2);
            const maxLength = Math.max(str1.length, str2.length);
            
            if (maxLength === 0) {
                return 1.0;
            }
            
            return 1 - (distance / maxLength);
        } catch (error) {
            console.error('Error calculating Levenshtein similarity:', error);
            return 0;
        }
    }

    // ==================== N-GRAM ANALYSIS ====================

    /**
     * Generate n-grams from tokens
     * @param {string[]} tokens - Input tokens
     * @param {number} n - N-gram size
     * @returns {Map<string, number>} - N-gram frequency map
     */
    generateNGrams(tokens, n) {
        try {
            const ngrams = new Map();

            if (tokens.length < n) {
                const ngram = tokens.join(' ');
                ngrams.set(ngram, 1);
                return ngrams;
            }

            for (let i = 0; i <= tokens.length - n; i++) {
                const ngram = tokens.slice(i, i + n).join(' ');
                ngrams.set(ngram, (ngrams.get(ngram) || 0) + 1);
            }

            return ngrams;
        } catch (error) {
            console.error('Error generating n-grams:', error);
            return new Map();
        }
    }

    /**
     * Generate character n-grams
     * @param {string} text - Input text
     * @param {number} n - N-gram size
     * @returns {Map<string, number>} - Character n-gram frequency map
     */
    generateCharacterNGrams(text, n) {
        try {
            const cleanText = this.preprocessText(text).replace(/\s/g, '');
            const ngrams = new Map();

            if (cleanText.length < n) {
                ngrams.set(cleanText, 1);
                return ngrams;
            }

            for (let i = 0; i <= cleanText.length - n; i++) {
                const ngram = cleanText.substring(i, i + n);
                ngrams.set(ngram, (ngrams.get(ngram) || 0) + 1);
            }

            return ngrams;
        } catch (error) {
            console.error('Error generating character n-grams:', error);
            return new Map();
        }
    }

    /**
     * Compare n-gram frequency distributions
     * @param {Map<string, number>} ngrams1 - First n-gram distribution
     * @param {Map<string, number>} ngrams2 - Second n-gram distribution
     * @returns {number} - Similarity score (0-1)
     */
    compareNGramDistributions(ngrams1, ngrams2) {
        try {
            const allNGrams = new Set([...ngrams1.keys(), ...ngrams2.keys()]);
            
            if (allNGrams.size === 0) {
                return 1.0;
            }

            let similarity = 0;
            let total1 = 0;
            let total2 = 0;

            // Calculate totals
            for (const count of ngrams1.values()) {
                total1 += count;
            }
            for (const count of ngrams2.values()) {
                total2 += count;
            }

            // Calculate similarity using normalized frequencies
            for (const ngram of allNGrams) {
                const freq1 = (ngrams1.get(ngram) || 0) / total1;
                const freq2 = (ngrams2.get(ngram) || 0) / total2;
                similarity += Math.min(freq1, freq2);
            }

            return similarity;
        } catch (error) {
            console.error('Error comparing n-gram distributions:', error);
            return 0;
        }
    }

    // ==================== COMPREHENSIVE PLAGIARISM DETECTION ====================

    /**
     * Detect suspicious passages using sliding window
     * @param {string} text1 - First text
     * @param {string} text2 - Second text
     * @param {number} windowSize - Window size in words
     * @param {number} threshold - Similarity threshold
     * @returns {Object[]} - Array of suspicious passages
     */
    detectSuspiciousPassages(text1, text2, windowSize = 20, threshold = 0.7) {
        try {
            const tokens1 = this.tokenize(text1);
            const tokens2 = this.tokenize(text2);
            const suspiciousPassages = [];

            for (let i = 0; i <= tokens1.length - windowSize; i++) {
                const window1 = tokens1.slice(i, i + windowSize);
                const windowText1 = window1.join(' ');

                for (let j = 0; j <= tokens2.length - windowSize; j++) {
                    const window2 = tokens2.slice(j, j + windowSize);
                    const windowText2 = window2.join(' ');

                    const similarity = this.levenshteinSimilarity(windowText1, windowText2);

                    if (similarity >= threshold) {
                        suspiciousPassages.push({
                            text1: windowText1,
                            text2: windowText2,
                            similarity: similarity,
                            position1: { start: i, end: i + windowSize },
                            position2: { start: j, end: j + windowSize }
                        });
                    }
                }
            }

            return suspiciousPassages;
        } catch (error) {
            console.error('Error detecting suspicious passages:', error);
            return [];
        }
    }

    /**
     * Comprehensive plagiarism analysis
     * @param {string} text1 - First document
     * @param {string} text2 - Second document
     * @param {Object} options - Analysis options
     * @returns {Object} - Comprehensive analysis results
     */
    analyzePlagiarism(text1, text2, options = {}) {
        try {
            const {
                shingleSize = 4,
                minHashFunctions = 100,
                ngramSize = 3,
                windowSize = 20,
                suspiciousThreshold = 0.7,
                includePassages = true
            } = options;

            const results = {
                timestamp: new Date().toISOString(),
                algorithms: {},
                overallSimilarity: 0,
                suspiciousPassages: [],
                metadata: {
                    text1Length: text1.length,
                    text2Length: text2.length,
                    processingTime: 0
                }
            };

            const startTime = performance.now();

            // 1. Shingling + Jaccard Similarity
            const shingles1 = this.generateShingles(text1, shingleSize);
            const shingles2 = this.generateShingles(text2, shingleSize);
            results.algorithms.jaccard = this.jaccardSimilarity(shingles1, shingles2);

            // 2. MinHash Similarity
            const minHash1 = this.generateMinHashSignature(shingles1, minHashFunctions);
            const minHash2 = this.generateMinHashSignature(shingles2, minHashFunctions);
            results.algorithms.minHash = this.minHashSimilarity(minHash1, minHash2);

            // 3. TF-IDF + Cosine Similarity
            const tokens1 = this.tokenize(text1, true); // Remove stop words
            const tokens2 = this.tokenize(text2, true);
            const documents = [tokens1, tokens2];
            const idf = this.calculateIDF(documents);
            const tfidf1 = this.calculateTFIDF(tokens1, idf);
            const tfidf2 = this.calculateTFIDF(tokens2, idf);
            results.algorithms.cosine = this.cosineSimilarity(tfidf1, tfidf2);

            // 4. Levenshtein Similarity
            results.algorithms.levenshtein = this.levenshteinSimilarity(
                this.preprocessText(text1),
                this.preprocessText(text2)
            );

            // 5. N-gram Analysis
            const ngrams1 = this.generateNGrams(this.tokenize(text1), ngramSize);
            const ngrams2 = this.generateNGrams(this.tokenize(text2), ngramSize);
            results.algorithms.ngram = this.compareNGramDistributions(ngrams1, ngrams2);

            // 6. Character N-gram Analysis
            const charNgrams1 = this.generateCharacterNGrams(text1, 5);
            const charNgrams2 = this.generateCharacterNGrams(text2, 5);
            results.algorithms.characterNgram = this.compareNGramDistributions(charNgrams1, charNgrams2);

            // Calculate weighted overall similarity
            const weights = {
                jaccard: 0.25,
                minHash: 0.20,
                cosine: 0.20,
                levenshtein: 0.15,
                ngram: 0.15,
                characterNgram: 0.05
            };

            results.overallSimilarity = Object.entries(weights).reduce((sum, [algorithm, weight]) => {
                return sum + (results.algorithms[algorithm] * weight);
            }, 0);

            // Detect suspicious passages
            if (includePassages) {
                results.suspiciousPassages = this.detectSuspiciousPassages(
                    text1, text2, windowSize, suspiciousThreshold
                );
            }

            const endTime = performance.now();
            results.metadata.processingTime = endTime - startTime;

            return results;
        } catch (error) {
            console.error('Error in plagiarism analysis:', error);
            return {
                error: error.message,
                algorithms: {},
                overallSimilarity: 0,
                suspiciousPassages: []
            };
        }
    }

    /**
     * Quick similarity check for real-time analysis
     * @param {string} text1 - First text
     * @param {string} text2 - Second text
     * @returns {number} - Quick similarity score (0-1)
     */
    quickSimilarityCheck(text1, text2) {
        try {
            // Use character shingles for speed
            const shingles1 = this.generateCharacterShingles(text1, 5);
            const shingles2 = this.generateCharacterShingles(text2, 5);
            
            return this.jaccardSimilarity(shingles1, shingles2);
        } catch (error) {
            console.error('Error in quick similarity check:', error);
            return 0;
        }
    }
}

// Initialize and expose the plagiarism detector
const plagiarismDetector = new PlagiarismDetector();

// Expose functions to global scope following project standards
window.PlagiarismDetector = PlagiarismDetector;
window.plagiarismDetector = plagiarismDetector;

// Individual algorithm functions
window.generateShingles = (text, k) => plagiarismDetector.generateShingles(text, k);
window.generateMinHashSignature = (shingles, numHashes) => plagiarismDetector.generateMinHashSignature(shingles, numHashes);
window.jaccardSimilarity = (set1, set2) => plagiarismDetector.jaccardSimilarity(set1, set2);
window.cosineSimilarity = (vec1, vec2) => plagiarismDetector.cosineSimilarity(vec1, vec2);
window.levenshteinDistance = (str1, str2) => plagiarismDetector.levenshteinDistance(str1, str2);
window.levenshteinSimilarity = (str1, str2) => plagiarismDetector.levenshteinSimilarity(str1, str2);
window.generateNGrams = (tokens, n) => plagiarismDetector.generateNGrams(tokens, n);
window.analyzePlagiarism = (text1, text2, options) => plagiarismDetector.analyzePlagiarism(text1, text2, options);
window.quickSimilarityCheck = (text1, text2) => plagiarismDetector.quickSimilarityCheck(text1, text2);

console.log('AcademicGuard Plagiarism Detection System loaded successfully');

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PlagiarismDetector;
}