/**
 * Simple test to check individual algorithm imports
 */

async function testImports() {
    console.log('Testing algorithm imports...\n');
    
    try {
        console.log('Testing CosineAnalyzer...');
        const { CosineAnalyzer } = await import('./algorithms/cosine-analyzer.js');
        const cosine = new CosineAnalyzer();
        console.log('✅ CosineAnalyzer imported successfully');
        
        console.log('Testing ASTAnalyzer...');
        const { ASTAnalyzer } = await import('./algorithms/ast-analyzer.js');
        const ast = new ASTAnalyzer();
        console.log('✅ ASTAnalyzer imported successfully');
        
        console.log('Testing NGramAnalyzer...');
        const { NGramAnalyzer } = await import('./algorithms/ngram-analyzer.js');
        const ngram = new NGramAnalyzer();
        console.log('✅ NGramAnalyzer imported successfully');
        
        console.log('Testing LevenshteinAnalyzer...');
        const { LevenshteinAnalyzer } = await import('./algorithms/levenshtein-analyzer.js');
        const levenshtein = new LevenshteinAnalyzer();
        console.log('✅ LevenshteinAnalyzer imported successfully');
        
        console.log('Testing MinHashAnalyzer...');
        const { MinHashAnalyzer } = await import('./algorithms/minhash-analyzer.js');
        const minhash = new MinHashAnalyzer();
        console.log('✅ MinHashAnalyzer imported successfully');
        
        console.log('\n🎉 All algorithms imported successfully!');
        
        // Test a simple analysis
        console.log('\nTesting simple analysis...');
        const result = await cosine.analyze('hello world', 'hello world');
        console.log(`Cosine similarity result: ${result.score}`);
        
    } catch (error) {
        console.error('❌ Import failed:', error.message);
        console.error(error.stack);
    }
}

testImports();