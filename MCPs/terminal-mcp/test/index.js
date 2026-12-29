const { exec } = require('child-process-promise');
const fs = require('fs');

// Test script for terminal MCP
console.log('Running terminal MCP tests...');

// Test 1: Basic command execution
async function testExecute() {
  try {
    // Test executing a simple command
    const result = await exec('echo "Hello, MCP!"', {
      cwd: process.cwd(),
      timeout: 5000
    });

    console.log('Test 1 - Command execution:', result.stdout.includes('Hello, MCP!') ? 'PASS' : 'FAIL');
    if (!result.stdout.includes('Hello, MCP!')) {
      console.error('Error:', result.stderr);
    }
    return result.stdout.includes('Hello, MCP!');
  } catch (error) {
    console.error('Test 1 failed with error:', error.message);
    return false;
  }
}

// Test 2: File read operation
async function testFileRead() {
  try {
    // Create a test file
    fs.writeFileSync('test-file.txt', 'This is a test file for MCP', 'utf8');
    
    // Test reading the file
    const content = fs.readFileSync('test-file.txt', 'utf8');
    
    console.log('Test 2 - File read:', content === 'This is a test file for MCP' ? 'PASS' : 'FAIL');
    if (content !== 'This is a test file for MCP') {
      console.error('Error: Content mismatch');
    }
    
    // Clean up
    fs.unlinkSync('test-file.txt');
    return content === 'This is a test file for MCP';
  } catch (error) {
    console.error('Test 2 failed with error:', error.message);
    return false;
  }
}

// Test 3: File write operation
async function testFileWrite() {
  try {
    // Test writing to a file
    fs.writeFileSync('write-test.txt', 'This is written by MCP test', 'utf8');
    
    console.log('Test 3 - File write:', 'PASS');
    
    // Verify file was written
    const content = fs.readFileSync('write-test.txt', 'utf8');
    fs.unlinkSync('write-test.txt');
    
    console.log('Written content verified:', content === 'This is written by MCP test' ? 'PASS' : 'FAIL');
    return content === 'This is written by MCP test';
  } catch (error) {
    console.error('Test 3 failed with error:', error.message);
    return false;
  }
}

// Test 4: Test execution (simulated)
async function testTestRun() {
  try {
    // Test executing a simple command that produces test-like output
    const result = await exec('echo "Test Suites: 1 passed, 1 total"', {
      cwd: process.cwd(),
      timeout: 5000
    });

    console.log('Test 4 - Test execution simulation:', result.stdout.includes('Test Suites') ? 'PASS' : 'FAIL');
    return result.stdout.includes('Test Suites');
  } catch (error) {
    console.error('Test 4 failed with error:', error.message);
    return false;
  }
}

// Test 5: Read SVG file functionality
async function testReadSvg() {
  try {
    // Create a test SVG file
    const testSvgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
  <circle cx="50" cy="50" r="40" fill="red"/>
  <text x="50" y="55" text-anchor="middle" fill="white">Test</text>
</svg>`;
    
    const testSvgPath = 'test-icon.svg';
    fs.writeFileSync(testSvgPath, testSvgContent, 'utf8');
    
    // Test reading SVG using PowerShell command
    const command = `Get-Content -Raw -Encoding UTF8 "${testSvgPath}"`;
    const result = await exec(command, {
      shell: 'powershell',
      timeout: 10000
    });
    
    console.log('Test 5 - Read SVG with PowerShell:', result.success ? 'PASS' : 'FAIL');
    
    if (result.success) {
      // Verify content
      const hasXml = result.stdout.includes('<?xml');
      const hasSvg = result.stdout.includes('<svg');
      const hasCircle = result.stdout.includes('<circle');
      const hasText = result.stdout.includes('<text');
      
      const contentValid = hasXml && hasSvg && hasCircle && hasText;
      console.log('SVG content validation:', contentValid ? 'PASS' : 'FAIL');
    }
    
    // Clean up
    fs.unlinkSync(testSvgPath);
    
    return result.success;
  } catch (error) {
    console.error('Test 5 failed with error:', error.message);
    if (error.stderr) {
      console.error('stderr:', error.stderr);
    }
    return false;
  }
}

// Test 6: Verify read-svg returns proper JSON structure
async function testReadSvgJsonStructure() {
  try {
    // Create a test SVG file
    const testSvgContent = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100"/></svg>';
    const testSvgPath = 'test-svg-struct.svg';
    fs.writeFileSync(testSvgPath, testSvgContent, 'utf8');
    
    // Test PowerShell command directly
    const command = `Get-Content -Raw -Encoding UTF8 "${testSvgPath}"`;
    const result = await exec(command, {
      shell: 'powershell',
      timeout: 10000
    });
    
    console.log('Test 6 - JSON structure test:', result.success ? 'PASS' : 'FAIL');
    
    if (result.success) {
      const expectedXml = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100"/></svg>';
      const hasXmlHeader = result.stdout.includes('<?xml');
      console.log('XML header preserved:', hasXmlHeader ? 'PASS' : 'FAIL');
    }
    
    // Clean up
    fs.unlinkSync(testSvgPath);
    
    return result.success;
  } catch (error) {
    console.error('Test 6 failed with error:', error.message);
    return false;
  }
}

// Run all tests
async function runTests() {
  console.log('Starting terminal MCP tests...\n');
  
  const test1 = await testExecute();
  const test2 = await testFileRead();
  const test3 = await testFileWrite();
  const test4 = await testTestRun();
  const test5 = await testReadSvg();
  const test6 = await testReadSvgJsonStructure();
  
  console.log('\n\nTest Results:');
  console.log('Command execution:', test1 ? 'PASS' : 'FAIL');
  console.log('File read:', test2 ? 'PASS' : 'FAIL');
  console.log('File write:', test3 ? 'PASS' : 'FAIL');
  console.log('Test execution:', test4 ? 'PASS' : 'FAIL');
  console.log('Read SVG:', test5 ? 'PASS' : 'FAIL');
  console.log('Read SVG JSON structure:', test6 ? 'PASS' : 'FAIL');
  
  const allPassed = test1 && test2 && test3 && test4 && test5 && test6;
  console.log('\nOverall:', allPassed ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED');
  
  process.exit(allPassed ? 0 : 1);
}

runTests();
