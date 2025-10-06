4**
 * MinHash Algorithm for Large-Scale Similarity Detection
 * Implements locality-sensitive hashing for efficient document comparison
 */

import { TextBasedAlgorithm, SimilarityResult, Match } from './similarity-algorithm.js';

class MinHashAnalyzer extends TextBasedAlgorithm {
    constructor(config = {}) {
        super(config);
        this.metadata = {
            ...this.metadata,
            name: 'MinHashAnalyzer',
            description: 'MinHash locality-sensitive hashing for scalable similarity detection',
            version: '1.0.0'
        };
        
        this.minHashConfig = {
            numHashes: config.numHashes || 128, // Number of hash functions
            shingleSize: config.shingleSize || 3, // Size of character shingles
            minSimilarity: config.minSimilarity || 0.1,
            bands: config.bands || 16, // Number of bands for LSH
            rowsPerBand: config.rowsPerBand || 8, // Rows per band
            seed: config.seed || 42, // Random seed for reproducibility
            ...config.minHashConfig
        };
        
        // Initialize hash functions
        this.hashFunctions = this.generateHashFunctions();
    }

    /**
     * Analyze similarity using MinHash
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
     * Analyze text against a large corpus using LSH
     * @param {string} text - Source text
     * @param {Array} corpus - Array of documents
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzeAgainstCorpus(text, corpus) {
        const textSignature = this.generateMinHashSignature(text);
        const matches = [];
        let maxSimilarity = 0;
        
        // Build LSH index for efficient similarity search
        const lshIndex = this.buildLSHIndex(corpus);
        
        // Find candidate documents using LSH
        const candidates = this.findLSHCandidates(textSignature, lshIndex);
        
        // Perform detailed comparison with candidates
        for (const candidateId of candidates) {
            const doc = corpus[candidateId];
            const docText = typeof doc === 'string' ? doc : doc.content || '';
            
            const pairResult = await this.analyzePair(text, docText);
            
            if (pairResult.score > this.minHashConfig.minSimilarity) {
                pairResult.matches.forEach(match => {
                    match.metadata = {
                        ...match.metadata,
                        sourceDocument: candidateId,
                        documentId: doc.id || `doc_${candidateId}`,
                        lshCandidate: true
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
            candidatesChecked: candidates.length,
            lshEfficiency: candidates.length / corpus.length,
            totalMatches: matches.length
        });
    }

    /**
     * Analyze similarity between two texts using MinHash
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzePair(text1, text2) {
        if (!text1 || !text2) {
            return new SimilarityResult(0, 0, []);
        }

        // Generate MinHash signatures
        const signature1 = this.generateMinHashSignature(text1);
        const signature2 = this.generateMinHashSignature(text2);
        
        // Calculate Jaccard similarity estimate
        const similarity = this.estimateJaccardSimilarity(signature1, signature2);
        
        // Find matching shingles for detailed analysis
        const matches = this.findShingleMatches(text1, text2);
        
        const confidence = this.getConfidenceLevel({ score: similarity, matches });
        
        return new SimilarityResult(similarity, confidence, matches, {
            signatureSize: this.minHashConfig.numHashes,
            shingleSize: this.minHashConfig.shingleSize,
            estimatedJaccard: similarity,
            actualShingles1: this.generateShingles(text1).length,
            actualShingles2: this.generateShingles(text2).length
        });
    }

    /**
     * Generate MinHash signature for text
     * @param {string} text - Input text
     * @returns {Array<number>} MinHash signature
     */
    generateMinHashSignature(text) {
        const shingles = this.generateShingles(text);
        const signature = new Array(this.minHashConfig.numHashes).fill(Infinity);
        
        shingles.forEach(shingle => {
            const shingleHash = this.hashString(shingle);
            
            for (let i = 0; i < this.minHashConfig.numHashes; i++) {
                const hashValue = this.hashFunctions[i](shingleHash);
                signature[i] = Math.min(signature[i], hashValue);
            }
        });
        
        return signature;
    }

    /**
     * Generate character shingles from text
     * @param {string} text - Input text
     * @returns {Set<string>} Set of shingles
     */
    generateShingles(text) {
        const shingles = new Set();
        const cleanText = text.replace(/\s+/g, ' ').toLowerCase();
        
        for (let i = 0; i <= cleanText.length - this.minHashConfig.shingleSize; i++) {
            const shingle = cleanText.substring(i, i + this.minHashConfig.shingleSize);
            shingles.add(shingle);
        }
        
        return shingles;
    }

    /**
     * Generate hash functions for MinHash
     * @returns {Array<Function>} Array of hash functions
     */
    generateHashFunctions() {
        const functions = [];
        const prime = 2147483647; // Large prime number
        
        for (let i = 0; i < this.minHashConfig.numHashes; i++) {
            // Generate random coefficients for hash function
            const a = this.seededRandom(this.minHashConfig.seed + i * 2) * (prime - 1) + 1;
            const b = this.seededRandom(this.minHashConfig.seed + i * 2 + 1) * prime;
            
            functions.push((x) => {
                return ((a * x + b) % prime) >>> 0; // Ensure positive 32-bit integer
            });
        }
        
        return functions;
    }

    /**
     * Seeded random number generator
     * @param {number} seed - Random seed
     * @returns {number} Random number between 0 and 1
     */
    seededRandom(seed) {
        const x = Math.sin(seed) * 10000;
        return x - Math.floor(x);
    }

    /**
     * Hash string to 32-bit integer
     * @param {string} str - Input string
     * @returns {number} Hash value
     */
    hashString(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    /**
     * Estimate Jaccard similarity from MinHash signatures
     * @param {Array<number>} signature1 - First signature
     * @param {Array<number>} signature2 - Second signature
     * @returns {number} Estimated Jaccard similarity
     */
    estimateJaccardSimilarity(signature1, signature2) {
        if (signature1.length !== signature2.length) {
            throw new Error('Signatures must have the same length');
        }
        
        let matches = 0;
        for (let i = 0; i < signature1.length; i++) {
            if (signature1[i] === signature2[i]) {
                matches++;
            }
        }
        
        return matches / signature1.length;
    }

    /**
     * Build LSH index for corpus
     * @param {Array} corpus - Document corpus
     * @returns {Map<string, Set<number>>} LSH index
     */
    buildLSHIndex(corpus) {
        const index = new Map();
        
        corpus.forEach((doc, docId) => {
            const text = typeof doc === 'string' ? doc : doc.content || '';
            const signature = this.generateMinHashSignature(text);
            
            // Create LSH bands
            for (let band = 0; band < this.minHashConfig.bands; band++) {
                const bandStart = band * this.minHashConfig.rowsPerBand;
                const bandEnd = bandStart + this.minHashConfig.rowsPerBand;
                const bandSignature = signature.slice(bandStart, bandEnd).join(',');
                
                if (!index.has(bandSignature)) {
                    index.set(bandSignature, new Set());
                }
                index.get(bandSignature).add(docId);
            }
        });
        
        return index;
    }

    /**
     * Find LSH candidates for a signature
     * @param {Array<number>} signature - Query signature
     * @param {Map<string, Set<number>>} lshIndex - LSH index
     * @returns {Set<number>} Set of candidate document IDs
     */
    findLSHCandidates(signature, lshIndex) {
        const candidates = new Set();
        
        // Check each band
        for (let band = 0; band < this.minHashConfig.bands; band++) {
            const bandStart = band * this.minHashConfig.rowsPerBand;
            const bandEnd = bandStart + this.minHashConfig.rowsPerBand;
            const bandSignature = signature.slice(bandStart, bandEnd).join(',');
            
            if (lshIndex.has(bandSignature)) {
                lshIndex.get(bandSignature).forEach(docId => {
                    candidates.add(docId);
                });
            }
        }
        
        return candidates;
    }

    /**
     * Find matching shingles between texts
     * @param {string} text1 - Source text
     * @param {string} text2 - Target text
     * @returns {Array<Match>} Array of shingle matches
     */
    findShingleMatches(text1, text2) {
        const shingles1 = this.generateShingles(text1);
        const shingles2 = this.generateShingles(text2);
        
        const commonShingles = new Set([...shingles1].filter(s => shingles2.has(s)));
        const matches = [];
        
        commonShingles.forEach(shingle => {
            // Find positions of this shingle in both texts
            const positions1 = this.findShinglePositions(text1, shingle);
            const positions2 = this.findShinglePositions(text2, shingle);
            
            // Create matches for each occurrence
            positions1.forEach(pos1 => {
                positions2.forEach(pos2 => {
                    const match = new Match(
                        shingle,
                        shingle,
                        1.0,
                        { start: pos1, end: pos1 + shingle.length },
                        'shingle'
                    );
                    
                    match.setMetadata({
                        algorithm: 'minhash',
                        shingleSize: this.minHashConfig.shingleSize,
                        sourcePosition: pos1,
                        targetPosition: pos2
                    });
                    
                    matches.push(match);
                });
            });
        });
        
        // Remove duplicate matches and sort by position
        return this.deduplicateShingleMatches(matches);
    }

    /**
     * Find positions of shingle in text
     * @param {string} text - Text to search
     * @param {string} shingle - Shingle to find
     * @returns {Array<number>} Array of positions
     */
    findShinglePositions(text, shingle) {
        const positions = [];
        const cleanText = text.replace(/\s+/g, ' ').toLowerCase();
        let index = cleanText.indexOf(shingle);
        
        while (index !== -1) {
            positions.push(index);
            index = cleanText.indexOf(shingle, index + 1);
        }
        
        return positions;
    }

    /**
     * Remove duplicate shingle matches
     * @param {Array<Match>} matches - Array of matches
     * @returns {Array<Match>} Deduplicated matches
     */
    deduplicateShingleMatches(matches) {
        const seen = new Set();
        const unique = [];
        
        matches.forEach(match => {
            const key = `${match.sourceText}-${match.position?.start || 0}`;
            if (!seen.has(key)) {
                seen.add(key);
                unique.push(match);
            }
        });
        
        // Sort by position
        return unique.sort((a, b) => {
            const posA = a.position?.start || 0;
            const posB = b.position?.start || 0;
            return posA - posB;
        });
    }

    /**
     * Calculate theoretical LSH probability
     * @param {number} jaccardSimilarity - Jaccard similarity
     * @returns {number} Probability of being found by LSH
     */
    calculateLSHProbability(jaccardSimilarity) {
        const s = jaccardSimilarity;
        const r = this.minHashConfig.rowsPerBand;
        const b = this.minHashConfig.bands;
        
        // Probability that at least one band matches
        return 1 - Math.pow(1 - Math.pow(s, r), b);
    }

    /**
     * Get LSH configuration summary
     * @returns {Object} Configuration summary
     */
    getLSHConfig() {
        return {
            numHashes: this.minHashConfig.numHashes,
            bands: this.minHashConfig.bands,
            rowsPerBand: this.minHashConfig.rowsPerBand,
            shingleSize: this.minHashConfig.shingleSize,
            expectedThreshold: Math.pow(1 / this.minHashConfig.bands, 1 / this.minHashConfig.rowsPerBand)
        };
    }

    /**
     * Estimate memory usage for corpus
     * @param {number} corpusSize - Size of corpus
     * @returns {Object} Memory usage estimate
     */
    estimateMemoryUsage(corpusSize) {
        const signatureSize = this.minHashConfig.numHashes * 4; // 4 bytes per hash
        const indexEntries = corpusSize * this.minHashConfig.bands;
        const indexSize = indexEntries * 8; // Approximate size per entry
        
        return {
            signaturesSize: corpusSize * signatureSize,
            indexSize: indexSize,
            totalSize: corpusSize * signatureSize + indexSize,
            sizePerDocument: signatureSize
        };
    }
}

export { MinHashAnalyzer };44