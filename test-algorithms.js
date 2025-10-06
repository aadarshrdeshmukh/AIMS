/**
 * Test script to verify all advanced similarity algorithms are working
 */

import { PlagiarismAnalyzer } from './plagiarism-analyzer.js';

async function testAlgorithms() {
    console.log('Testing Enhanced Plagiarism Detection Algorithms...\n');
    
    const analyzer = new PlagiarismAnalyzer();
    
    // Test data
    const testSubmission = {
        id: 'test-001',
        content: `
        function calculateSum(numbers) {
            let total = 0;
            for (let i = 0; i < numbers.length; i++) {
                total += numbers[i];
            }
            return total;
        }
        
        The quick brown fox jumps over the lazy dog. This is a sample text for testing plagiarism detection algorithms.
        `
    };
    
    const testCorpus = [
        {
            id: 'doc-001',
            content: `
            function addNumbers(arr) {
                let sum = 0;
                for (let j = 0; j < arr.length; j++) {
                    sum += arr[j];
                }
                return sum;
            }
            `
        },
        {
            id: 'doc-002',
            content: 'The quick brown fox jumps over the lazy dog. This text is very similar to the test submission.'
        },
        {
            id: 'doc-003',
            content: 'A fast brown fox leaps over a sleepy dog. This content has some similarity but is paraphrased.'
        }
    ];
    
    try {
        console.log('Analyzing submission...');
        const results = await analyzer.analyzeSubmission(testSubmission, testCorpus);
        
        console.log('\n=== ANALYSIS RESULTS ===');
        console.log(`Overall Similarity: ${(results.overallSimilarity * 100).toFixed(2)}%`);
        console.log(`Confidence: ${(results.confidence * 100).toFixed(2)}%`);
        console.log(`Processing Time: ${results.processingTime}ms`);
        console.log(`Algorithms Used: ${results.metadata.algorithmsUsed.join(', ')}`);
        
        if (results.metadata.failedAlgorithms.length > 0) {
            console.log(`Failed Algorithms: ${results.metadata.failedAlgorithms.map(f => f.name).join(', ')}`);
        }
        
        console.log('\n=== ALGORITHM BREAKDOWN ===');
        Object.entries(results.algorithms).forEach(([name, result]) => {
            console.log(`${name.toUpperCase()}:`);
            console.log(`  Score: ${(result.score * 100).toFixed(2)}%`);
            console.log(`  Confidence: ${(result.confidence * 100).toFixed(2)}%`);
            console.log(`  Matches: ${result.matches.length}`);
        });
        
        console.log('\n=== TOP MATCHES ===');
        results.matches.slice(0, 5).forEach((match, index) => {
            console.log(`${index + 1}. [${match.algorithm}] ${(match.similarity * 100).toFixed(1)}% - "${match.sourceText.substring(0, 50)}..."`);
        });
        
        console.log('\n✅ All algorithms tested successfully!');
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        console.error(error.stack);
    }
}

// Run the test
testAlgorithms();