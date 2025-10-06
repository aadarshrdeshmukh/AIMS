/**
 * Base interface and classes for similarity algorithms
 * Provides consistent implementation patterns for all plagiarism detection algorithms
 */

/**
 * Base interface for all similarity algorithms
 * All concrete algorithms must implement these methods
 */
class SimilarityAlgorithm {
    constructor(config = {}) {
        this.config = config;
        this.metadata = {
            name: this.constructor.name,
            version: '1.0.0',
            type: 'base',
            description: 'Base similarity algorithm interface'
        };
    }

    /**
     * Analyze similarity between two texts
     * @param {string} text1 - Source text
     * @param {string|Array} text2OrCorpus - Target text or corpus of texts
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyze(text1, text2OrCorpus) {
        throw new Error('analyze() method must be implemented by concrete algorithm');
    }

    /**
     * Calculate confidence level for the result
     * @param {SimilarityResult} result - Analysis result
     * @returns {number} Confidence level (0-1)
     */
    getConfidenceLevel(result) {
        // Default confidence calculation based on result quality
        if (!result || result.score === undefined) return 0;
        
        // Higher confidence for more extreme scores (very high or very low)
        const extremeness = Math.abs(result.score - 0.5) * 2;
        const baseConfidence = 0.5 + (extremeness * 0.3);
        
        // Adjust based on number of matches found
        const matchBonus = result.matches ? Math.min(0.2, result.matches.length * 0.05) : 0;
        
        return Math.min(1.0, baseConfidence + matchBonus);
    }

    /**
     * Generate evidence from analysis result
     * @param {SimilarityResult} result - Analysis result
     * @returns {Array<Evidence>} Evidence items
     */
    generateEvidence(result) {
        if (!result || !result.matches) return [];
        
        return result.matches.map((match, index) => ({
            id: `${this.metadata.name}_${index}`,
            type: 'text_match',
            algorithm: this.metadata.name,
            similarity: match.similarity,
            sourceText: match.sourceText,
            targetText: match.targetText,
            position: match.position,
            confidence: this.getConfidenceLevel({ score: match.similarity, matches: [match] })
        }));
    }

    /**
     * Preprocess text before analysis
     * @param {string} text - Raw text
     * @returns {string} Preprocessed text
     */
    preprocessText(text) {
        if (!text || typeof text !== 'string') return '';
        
        // Basic preprocessing - can be overridden by specific algorithms
        return text
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * Get algorithm metadata
     * @returns {Object} Algorithm metadata
     */
    getMetadata() {
        return { ...this.metadata };
    }
}

/**
 * Base class for text-based similarity algorithms
 */
class TextBasedAlgorithm extends SimilarityAlgorithm {
    constructor(config = {}) {
        super(config);
        this.metadata.type = 'text';
        
        // Text-specific configuration
        this.textConfig = {
            removeStopWords: config.removeStopWords !== false,
            caseSensitive: config.caseSensitive === true,
            minWordLength: config.minWordLength || 2,
            ...config.textConfig
        };
    }

    /**
     * Enhanced text preprocessing for text-based algorithms
     * @param {string} text - Raw text
     * @returns {string} Preprocessed text
     */
    preprocessText(text) {
        if (!text || typeof text !== 'string') return '';
        
        let processed = text;
        
        // Case sensitivity handling
        if (!this.textConfig.caseSensitive) {
            processed = processed.toLowerCase();
        }
        
        // Remove extra whitespace
        processed = processed.replace(/\s+/g, ' ').trim();
        
        // Remove stop words if configured
        if (this.textConfig.removeStopWords) {
            processed = this.removeStopWords(processed);
        }
        
        return processed;
    }

    /**
     * Remove common stop words from text
     * @param {string} text - Input text
     * @returns {string} Text with stop words removed
     */
    removeStopWords(text) {
        const stopWords = new Set([
            'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
            'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
            'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
            'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these',
            'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him',
            'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their'
        ]);
        
        return text
            .split(/\s+/)
            .filter(word => word.length >= this.textConfig.minWordLength && !stopWords.has(word))
            .join(' ');
    }

    /**
     * Tokenize text into words
     * @param {string} text - Input text
     * @returns {Array<string>} Array of tokens
     */
    tokenize(text) {
        return this.preprocessText(text)
            .split(/\s+/)
            .filter(token => token.length > 0);
    }
}

/**
 * Base class for code-based similarity algorithms
 */
class CodeBasedAlgorithm extends SimilarityAlgorithm {
    constructor(config = {}) {
        super(config);
        this.metadata.type = 'code';
        
        // Code-specific configuration
        this.codeConfig = {
            ignoreComments: config.ignoreComments !== false,
            ignoreWhitespace: config.ignoreWhitespace !== false,
            normalizeVariables: config.normalizeVariables === true,
            language: config.language || 'auto',
            ...config.codeConfig
        };
    }

    /**
     * Enhanced preprocessing for code-based algorithms
     * @param {string} code - Raw code
     * @returns {string} Preprocessed code
     */
    preprocessText(code) {
        if (!code || typeof code !== 'string') return '';
        
        let processed = code;
        
        // Remove comments if configured
        if (this.codeConfig.ignoreComments) {
            processed = this.removeComments(processed);
        }
        
        // Normalize whitespace if configured
        if (this.codeConfig.ignoreWhitespace) {
            processed = this.normalizeWhitespace(processed);
        }
        
        // Normalize variable names if configured
        if (this.codeConfig.normalizeVariables) {
            processed = this.normalizeVariables(processed);
        }
        
        return processed;
    }

    /**
     * Remove comments from code
     * @param {string} code - Input code
     * @returns {string} Code with comments removed
     */
    removeComments(code) {
        // Remove single-line comments (// and #)
        code = code.replace(/\/\/.*$/gm, '');
        code = code.replace(/#.*$/gm, '');
        
        // Remove multi-line comments (/* */)
        code = code.replace(/\/\*[\s\S]*?\*\//g, '');
        
        // Remove Python docstrings
        code = code.replace(/"""[\s\S]*?"""/g, '');
        code = code.replace(/'''[\s\S]*?'''/g, '');
        
        return code;
    }

    /**
     * Normalize whitespace in code
     * @param {string} code - Input code
     * @returns {string} Code with normalized whitespace
     */
    normalizeWhitespace(code) {
        return code
            .replace(/\s+/g, ' ')
            .replace(/\s*([{}();,])\s*/g, '$1')
            .trim();
    }

    /**
     * Normalize variable names (basic implementation)
     * @param {string} code - Input code
     * @returns {string} Code with normalized variables
     */
    normalizeVariables(code) {
        // Simple variable normalization - replace identifiers with generic names
        let varCounter = 0;
        const varMap = new Map();
        
        return code.replace(/\b[a-zA-Z_][a-zA-Z0-9_]*\b/g, (match) => {
            // Skip keywords and built-in functions
            const keywords = new Set([
                'function', 'var', 'let', 'const', 'if', 'else', 'for', 'while',
                'return', 'class', 'def', 'import', 'from', 'true', 'false',
                'null', 'undefined', 'console', 'log', 'print'
            ]);
            
            if (keywords.has(match)) {
                return match;
            }
            
            if (!varMap.has(match)) {
                varMap.set(match, `var${varCounter++}`);
            }
            
            return varMap.get(match);
        });
    }

    /**
     * Detect programming language
     * @param {string} code - Input code
     * @returns {string} Detected language
     */
    detectLanguage(code) {
        const patterns = {
            javascript: [/function\s+\w+/, /const\s+\w+/, /=>\s*{/, /console\.log/],
            python: [/def\s+\w+/, /import\s+\w+/, /print\s*\(/, /if\s+__name__/],
            java: [/public\s+class/, /public\s+static\s+void/, /System\.out/],
            cpp: [/#include\s*</, /std::/, /cout\s*<</, /int\s+main/],
            csharp: [/using\s+System/, /public\s+class/, /Console\.WriteLine/]
        };
        
        for (const [language, langPatterns] of Object.entries(patterns)) {
            const matches = langPatterns.filter(pattern => pattern.test(code)).length;
            if (matches >= 2) {
                return language;
            }
        }
        
        return 'unknown';
    }
}

/**
 * Result structure for similarity analysis
 */
class SimilarityResult {
    constructor(score = 0, confidence = 0, matches = [], metadata = {}) {
        this.score = Math.max(0, Math.min(1, score)); // Ensure 0-1 range
        this.confidence = Math.max(0, Math.min(1, confidence)); // Ensure 0-1 range
        this.matches = matches || [];
        this.metadata = {
            executionTime: 0,
            parameters: {},
            processingNotes: [],
            ...metadata
        };
    }

    /**
     * Add a match to the result
     * @param {Match} match - Match object
     */
    addMatch(match) {
        this.matches.push(match);
    }

    /**
     * Update metadata
     * @param {Object} metadata - Metadata to merge
     */
    updateMetadata(metadata) {
        this.metadata = { ...this.metadata, ...metadata };
    }
}

/**
 * Match structure for similarity results
 */
class Match {
    constructor(sourceText, targetText, similarity, position = null, type = 'text') {
        this.sourceText = sourceText;
        this.targetText = targetText;
        this.similarity = Math.max(0, Math.min(1, similarity));
        this.position = position || { start: 0, end: sourceText.length };
        this.type = type;
        this.metadata = {};
    }

    /**
     * Set match metadata
     * @param {Object} metadata - Metadata object
     */
    setMetadata(metadata) {
        this.metadata = { ...this.metadata, ...metadata };
    }
}

/**
 * Evidence structure for plagiarism detection
 */
class Evidence {
    constructor(type, description, confidence = 0.5, data = {}) {
        this.type = type;
        this.description = description;
        this.confidence = Math.max(0, Math.min(1, confidence));
        this.data = data;
        this.timestamp = new Date().toISOString();
    }
}

export {
    SimilarityAlgorithm,
    TextBasedAlgorithm,
    CodeBasedAlgorithm,
    SimilarityResult,
    Match,
    Evidence
};