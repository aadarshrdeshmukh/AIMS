/**
 * AST-based Code Similarity Analyzer
 * Implements structural comparison for code plagiarism detection
 */

import { CodeBasedAlgorithm, SimilarityResult, Match } from './similarity-algorithm.js';

class ASTAnalyzer extends CodeBasedAlgorithm {
    constructor(config = {}) {
        super(config);
        this.metadata = {
            ...this.metadata,
            name: 'ASTAnalyzer',
            description: 'Abstract Syntax Tree structural similarity analysis',
            version: '1.0.0'
        };
        
        this.astConfig = {
            minSimilarity: config.minSimilarity || 0.2,
            maxDepth: config.maxDepth || 10,
            ignoreIdentifiers: config.ignoreIdentifiers !== false,
            structureWeight: config.structureWeight || 0.7,
            contentWeight: config.contentWeight || 0.3,
            ...config.astConfig
        };
    }

    /**
     * Analyze code similarity using AST comparison
     * @param {string} code1 - Source code
     * @param {string|Array} code2OrCorpus - Target code or corpus
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyze(code1, code2OrCorpus) {
        const startTime = Date.now();
        
        try {
            const processedCode1 = this.preprocessText(code1);
            
            if (Array.isArray(code2OrCorpus)) {
                return await this.analyzeAgainstCorpus(processedCode1, code2OrCorpus);
            } else {
                const processedCode2 = this.preprocessText(code2OrCorpus);
                return await this.analyzePair(processedCode1, processedCode2);
            }
        } catch (error) {
            return new SimilarityResult(0, 0, [], {
                error: error.message,
                executionTime: Date.now() - startTime
            });
        }
    }

    /**
     * Analyze code against a corpus
     * @param {string} code - Source code
     * @param {Array} corpus - Array of code documents
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzeAgainstCorpus(code, corpus) {
        const matches = [];
        let maxSimilarity = 0;
        
        for (let i = 0; i < corpus.length; i++) {
            const doc = corpus[i];
            const docCode = typeof doc === 'string' ? doc : doc.content || '';
            
            const pairResult = await this.analyzePair(code, docCode);
            
            if (pairResult.score > this.astConfig.minSimilarity) {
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
     * Analyze similarity between two code snippets
     * @param {string} code1 - Source code
     * @param {string} code2 - Target code
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async analyzePair(code1, code2) {
        if (!code1 || !code2) {
            return new SimilarityResult(0, 0, []);
        }

        try {
            // Parse code into simplified AST structures
            const ast1 = this.parseToAST(code1);
            const ast2 = this.parseToAST(code2);
            
            if (!ast1 || !ast2) {
                return new SimilarityResult(0, 0, []);
            }

            // Calculate structural similarity
            const structuralSimilarity = this.calculateStructuralSimilarity(ast1, ast2);
            
            // Calculate content similarity (identifiers, literals)
            const contentSimilarity = this.calculateContentSimilarity(ast1, ast2);
            
            // Combine similarities with weights
            const overallSimilarity = 
                (structuralSimilarity * this.astConfig.structureWeight) +
                (contentSimilarity * this.astConfig.contentWeight);
            
            // Find matching code blocks
            const matches = this.findMatchingBlocks(code1, code2, ast1, ast2);
            
            const confidence = this.getConfidenceLevel({ score: overallSimilarity, matches });
            
            return new SimilarityResult(overallSimilarity, confidence, matches, {
                structuralSimilarity,
                contentSimilarity,
                ast1NodeCount: this.countNodes(ast1),
                ast2NodeCount: this.countNodes(ast2)
            });
            
        } catch (error) {
            // Fallback to text-based comparison if AST parsing fails
            return await this.fallbackTextComparison(code1, code2);
        }
    }

    /**
     * Parse code into a simplified AST structure
     * @param {string} code - Source code
     * @returns {Object|null} Simplified AST
     */
    parseToAST(code) {
        try {
            const language = this.detectLanguage(code);
            
            switch (language) {
                case 'javascript':
                    return this.parseJavaScript(code);
                case 'python':
                    return this.parsePython(code);
                default:
                    return this.parseGeneric(code);
            }
        } catch (error) {
            console.warn('AST parsing failed:', error.message);
            return null;
        }
    }

    /**
     * Parse JavaScript code into simplified AST
     * @param {string} code - JavaScript code
     * @returns {Object} Simplified AST
     */
    parseJavaScript(code) {
        const ast = {
            type: 'Program',
            children: [],
            metadata: { language: 'javascript' }
        };

        // Simple pattern-based parsing for common structures
        const patterns = {
            function: /function\s+(\w+)\s*\([^)]*\)\s*\{/g,
            class: /class\s+(\w+)(?:\s+extends\s+\w+)?\s*\{/g,
            method: /(\w+)\s*\([^)]*\)\s*\{/g,
            if: /if\s*\([^)]+\)\s*\{/g,
            for: /for\s*\([^)]+\)\s*\{/g,
            while: /while\s*\([^)]+\)\s*\{/g,
            variable: /(?:let|const|var)\s+(\w+)/g
        };

        Object.entries(patterns).forEach(([type, pattern]) => {
            let match;
            while ((match = pattern.exec(code)) !== null) {
                ast.children.push({
                    type: type,
                    name: match[1] || 'anonymous',
                    position: match.index,
                    length: match[0].length
                });
            }
        });

        return ast;
    }

    /**
     * Parse Python code into simplified AST
     * @param {string} code - Python code
     * @returns {Object} Simplified AST
     */
    parsePython(code) {
        const ast = {
            type: 'Module',
            children: [],
            metadata: { language: 'python' }
        };

        const patterns = {
            function: /def\s+(\w+)\s*\([^)]*\):/g,
            class: /class\s+(\w+)(?:\([^)]*\))?:/g,
            if: /if\s+[^:]+:/g,
            for: /for\s+[^:]+:/g,
            while: /while\s+[^:]+:/g,
            variable: /(\w+)\s*=/g
        };

        Object.entries(patterns).forEach(([type, pattern]) => {
            let match;
            while ((match = pattern.exec(code)) !== null) {
                ast.children.push({
                    type: type,
                    name: match[1] || 'anonymous',
                    position: match.index,
                    length: match[0].length
                });
            }
        });

        return ast;
    }

    /**
     * Parse generic code into simplified AST
     * @param {string} code - Generic code
     * @returns {Object} Simplified AST
     */
    parseGeneric(code) {
        const ast = {
            type: 'Generic',
            children: [],
            metadata: { language: 'generic' }
        };

        // Count basic structural elements
        const structures = {
            braces: (code.match(/\{/g) || []).length,
            parentheses: (code.match(/\(/g) || []).length,
            brackets: (code.match(/\[/g) || []).length,
            semicolons: (code.match(/;/g) || []).length,
            lines: code.split('\n').length
        };

        ast.children.push({
            type: 'structure_count',
            structures: structures
        });

        return ast;
    }

    /**
     * Calculate structural similarity between two ASTs
     * @param {Object} ast1 - First AST
     * @param {Object} ast2 - Second AST
     * @returns {number} Structural similarity (0-1)
     */
    calculateStructuralSimilarity(ast1, ast2) {
        if (!ast1 || !ast2) return 0;

        // Compare node types and structure
        const types1 = this.extractNodeTypes(ast1);
        const types2 = this.extractNodeTypes(ast2);
        
        // Calculate Jaccard similarity for node types
        const intersection = types1.filter(type => types2.includes(type));
        const union = [...new Set([...types1, ...types2])];
        
        if (union.length === 0) return 0;
        
        const jaccardSimilarity = intersection.length / union.length;
        
        // Calculate structure depth similarity
        const depth1 = this.calculateDepth(ast1);
        const depth2 = this.calculateDepth(ast2);
        const depthSimilarity = 1 - Math.abs(depth1 - depth2) / Math.max(depth1, depth2, 1);
        
        // Combine similarities
        return (jaccardSimilarity * 0.7) + (depthSimilarity * 0.3);
    }

    /**
     * Calculate content similarity between two ASTs
     * @param {Object} ast1 - First AST
     * @param {Object} ast2 - Second AST
     * @returns {number} Content similarity (0-1)
     */
    calculateContentSimilarity(ast1, ast2) {
        if (!ast1 || !ast2) return 0;

        if (this.astConfig.ignoreIdentifiers) {
            // Focus on structural patterns rather than identifiers
            return this.calculatePatternSimilarity(ast1, ast2);
        }

        // Extract identifiers and compare
        const identifiers1 = this.extractIdentifiers(ast1);
        const identifiers2 = this.extractIdentifiers(ast2);
        
        if (identifiers1.length === 0 && identifiers2.length === 0) return 1;
        if (identifiers1.length === 0 || identifiers2.length === 0) return 0;
        
        const intersection = identifiers1.filter(id => identifiers2.includes(id));
        const union = [...new Set([...identifiers1, ...identifiers2])];
        
        return intersection.length / union.length;
    }

    /**
     * Calculate pattern similarity for structural analysis
     * @param {Object} ast1 - First AST
     * @param {Object} ast2 - Second AST
     * @returns {number} Pattern similarity (0-1)
     */
    calculatePatternSimilarity(ast1, ast2) {
        const patterns1 = this.extractPatterns(ast1);
        const patterns2 = this.extractPatterns(ast2);
        
        if (patterns1.length === 0 && patterns2.length === 0) return 1;
        if (patterns1.length === 0 || patterns2.length === 0) return 0;
        
        let matchCount = 0;
        const maxLength = Math.max(patterns1.length, patterns2.length);
        
        for (let i = 0; i < Math.min(patterns1.length, patterns2.length); i++) {
            if (patterns1[i] === patterns2[i]) {
                matchCount++;
            }
        }
        
        return matchCount / maxLength;
    }

    /**
     * Extract node types from AST
     * @param {Object} ast - AST object
     * @returns {Array<string>} Array of node types
     */
    extractNodeTypes(ast) {
        const types = [];
        
        if (ast.type) {
            types.push(ast.type);
        }
        
        if (ast.children && Array.isArray(ast.children)) {
            ast.children.forEach(child => {
                if (child.type) {
                    types.push(child.type);
                }
            });
        }
        
        return types;
    }

    /**
     * Extract identifiers from AST
     * @param {Object} ast - AST object
     * @returns {Array<string>} Array of identifiers
     */
    extractIdentifiers(ast) {
        const identifiers = [];
        
        if (ast.name && ast.name !== 'anonymous') {
            identifiers.push(ast.name);
        }
        
        if (ast.children && Array.isArray(ast.children)) {
            ast.children.forEach(child => {
                if (child.name && child.name !== 'anonymous') {
                    identifiers.push(child.name);
                }
            });
        }
        
        return identifiers;
    }

    /**
     * Extract structural patterns from AST
     * @param {Object} ast - AST object
     * @returns {Array<string>} Array of patterns
     */
    extractPatterns(ast) {
        const patterns = [];
        
        if (ast.children && Array.isArray(ast.children)) {
            // Create pattern sequence based on node types
            const sequence = ast.children.map(child => child.type).join('-');
            patterns.push(sequence);
            
            // Add individual patterns
            ast.children.forEach(child => {
                patterns.push(child.type);
            });
        }
        
        return patterns;
    }

    /**
     * Calculate AST depth
     * @param {Object} ast - AST object
     * @returns {number} Maximum depth
     */
    calculateDepth(ast, currentDepth = 0) {
        if (!ast || currentDepth > this.astConfig.maxDepth) {
            return currentDepth;
        }
        
        let maxDepth = currentDepth;
        
        if (ast.children && Array.isArray(ast.children)) {
            ast.children.forEach(child => {
                const childDepth = this.calculateDepth(child, currentDepth + 1);
                maxDepth = Math.max(maxDepth, childDepth);
            });
        }
        
        return maxDepth;
    }

    /**
     * Count total nodes in AST
     * @param {Object} ast - AST object
     * @returns {number} Node count
     */
    countNodes(ast) {
        if (!ast) return 0;
        
        let count = 1; // Current node
        
        if (ast.children && Array.isArray(ast.children)) {
            ast.children.forEach(child => {
                count += this.countNodes(child);
            });
        }
        
        return count;
    }

    /**
     * Find matching code blocks
     * @param {string} code1 - Source code
     * @param {string} code2 - Target code
     * @param {Object} ast1 - Source AST
     * @param {Object} ast2 - Target AST
     * @returns {Array<Match>} Array of matches
     */
    findMatchingBlocks(code1, code2, ast1, ast2) {
        const matches = [];
        
        if (!ast1.children || !ast2.children) return matches;
        
        // Compare similar node types
        ast1.children.forEach(node1 => {
            ast2.children.forEach(node2 => {
                if (node1.type === node2.type) {
                    const similarity = this.calculateNodeSimilarity(node1, node2);
                    
                    if (similarity > this.astConfig.minSimilarity) {
                        const sourceText = this.extractCodeBlock(code1, node1);
                        const targetText = this.extractCodeBlock(code2, node2);
                        
                        const match = new Match(
                            sourceText,
                            targetText,
                            similarity,
                            { start: node1.position || 0, end: (node1.position || 0) + (node1.length || 0) },
                            'code_block'
                        );
                        
                        match.setMetadata({
                            algorithm: 'ast',
                            nodeType: node1.type,
                            structuralMatch: true
                        });
                        
                        matches.push(match);
                    }
                }
            });
        });
        
        return matches;
    }

    /**
     * Calculate similarity between two AST nodes
     * @param {Object} node1 - First node
     * @param {Object} node2 - Second node
     * @returns {number} Node similarity (0-1)
     */
    calculateNodeSimilarity(node1, node2) {
        if (node1.type !== node2.type) return 0;
        
        let similarity = 0.5; // Base similarity for same type
        
        // Compare names if available
        if (node1.name && node2.name) {
            if (node1.name === node2.name) {
                similarity += 0.3;
            } else if (!this.astConfig.ignoreIdentifiers) {
                similarity -= 0.1;
            }
        }
        
        // Compare structure if available
        if (node1.structures && node2.structures) {
            const structSim = this.compareStructures(node1.structures, node2.structures);
            similarity += structSim * 0.2;
        }
        
        return Math.min(1.0, Math.max(0.0, similarity));
    }

    /**
     * Compare structural elements
     * @param {Object} struct1 - First structure
     * @param {Object} struct2 - Second structure
     * @returns {number} Structure similarity (0-1)
     */
    compareStructures(struct1, struct2) {
        const keys = Object.keys(struct1);
        let totalDiff = 0;
        let maxDiff = 0;
        
        keys.forEach(key => {
            const val1 = struct1[key] || 0;
            const val2 = struct2[key] || 0;
            const diff = Math.abs(val1 - val2);
            totalDiff += diff;
            maxDiff += Math.max(val1, val2);
        });
        
        if (maxDiff === 0) return 1;
        return 1 - (totalDiff / maxDiff);
    }

    /**
     * Extract code block text from position
     * @param {string} code - Full code
     * @param {Object} node - AST node with position
     * @returns {string} Code block text
     */
    extractCodeBlock(code, node) {
        if (!node.position || !node.length) {
            return node.name || node.type || '';
        }
        
        return code.substring(node.position, node.position + node.length);
    }

    /**
     * Fallback text comparison when AST parsing fails
     * @param {string} code1 - Source code
     * @param {string} code2 - Target code
     * @returns {Promise<SimilarityResult>} Analysis result
     */
    async fallbackTextComparison(code1, code2) {
        // Simple text-based similarity as fallback
        const tokens1 = code1.split(/\s+/).filter(t => t.length > 0);
        const tokens2 = code2.split(/\s+/).filter(t => t.length > 0);
        
        if (tokens1.length === 0 || tokens2.length === 0) {
            return new SimilarityResult(0, 0, []);
        }
        
        const intersection = tokens1.filter(token => tokens2.includes(token));
        const union = [...new Set([...tokens1, ...tokens2])];
        
        const similarity = intersection.length / union.length;
        const confidence = 0.3; // Lower confidence for fallback method
        
        return new SimilarityResult(similarity, confidence, [], {
            fallbackMethod: true,
            reason: 'AST parsing failed'
        });
    }
}

export { ASTAnalyzer };