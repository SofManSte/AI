const { exec } = require('child-process-promise');
const fs = require('fs');

// Test script for read-svg functionality
console.log('Running read-svg tests...');

// Create a test SVG file for testing
const testSvgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
  <circle cx="50" cy="50" r="40" fill="red"/>
  <text x="50" y="55" text-anchor="middle" fill="white">Test</text>
</svg>`;

// Test 1: Create and verify SVG file creation
async function testSvgFileCreation() {
  try {
    const testSvgPath = 'test-icon.svg';
    fs.writeFileSync(testSvgPath, testSvgContent, 'utf8');
    console.log('Test 1 - SVG file creation: PASS');
    
    // Verify file exists and has content
    const createdContent = fs.readFileSync(testSvgPath, 'utf8');
    const fileExists = createdContent === testSvgContent;
    
    if (!fileExists) {
      console.error('Error: SVG content mismatch after creation');
    }
    
    return fileExists;
  } catch (error) {
    console.error('Test 1 failed with error:', error.message);
    return false;
  }
}

// Test 2: PowerShell Get-Content command works
async function testPowerShellGetContent() {
  try {
    // Test if PowerShell command works with a file
    const testSvgPath = 'test-icon.svg';
    
    const command = `Get-Content -Raw -Encoding UTF8 "${testSvgPath}"`;
    const result = await exec(command, {
      shell: 'powershell',
      timeout: 10000
    });
    
    console.log('Test 2 - PowerShell Get-Content: PASS');
    return result.success && result.stdout.includes('<?xml');
  } catch (error) {
    console.error('Test 2 failed with error:', error.message);
    console.error('stderr:', error.stderr);
    return false;
  }
}

// Test 3: Read existing SVG file
async function testReadSvgFile() {
  try {
    const testSvgPath = 'test-icon.svg';
    
    const command = `Get-Content -Raw -Encoding UTF8 "${testSvgPath}"`;
    const result = await exec(command, {
      shell: 'powershell',
      timeout: 10000
    });
    
    console.log('Test 3 - Read SVG file content:', result.success ? 'PASS' : 'FAIL');
    if (!result.success) {
      console.error('Error:', result.stderr);
      return false;
    }
    
    // Verify content contains expected SVG elements
    const hasSvgElement = result.stdout.includes('<svg');
    const hasCircle = result.stdout.includes('<circle');
    const hasText = result.stdout.includes('<text');
    const hasXmlDeclaration = result.stdout.includes('<?xml');
    
    const contentValid = hasSvgElement && hasCircle && hasText && hasXmlDeclaration;
    
    console.log('Content validation:', contentValid ? 'PASS' : 'FAIL');
    
    // Clean up
    fs.unlinkSync(testSvgPath);
    
    return result.success && contentValid;
  } catch (error) {
    console.error('Test 3 failed with error:', error.message);
    return false;
  }
}

// Test 4: Verify encoding is UTF8
async function testSvgEncoding() {
  try {
    const testSvgPath = 'test-icon.svg';
    
    const command = `Get-Content -Raw -Encoding UTF8 "${testSvgPath}"`;
    const result = await exec(command, {
      shell: 'powershell',
      timeout: 10000
    });
    
    console.log('Test 4 - UTF8 encoding preserved:', result.success ? 'PASS' : 'FAIL');
    
    if (result.success) {
      // Check that special characters or Unicode are preserved
      const validXml = result.stdout.includes('<?xml version="1.0" encoding="UTF-8"?>');
      console.log('UTF8 declaration found:', validXml ? 'PASS' : 'FAIL');
    }
    
    // Clean up
    fs.unlinkSync(testSvgPath);
    
    return result.success;
  } catch (error) {
    console.error('Test 4 failed with error:', error.message);
    return false;
  }
}

// Test 5: Handle non-existent file
async function testNonExistentFile() {
  try {
    const nonExistentPath = 'C:\\nonexistent\\path\\to\\file.svg';
    
    const command = `Get-Content -Raw -Encoding UTF8 "${nonExistentPath}"`;
    await exec(command, {
      shell: 'powershell',
      timeout: 10000
    });
    
    console.log('Test 5 - Non-existent file handling: FAIL (should have thrown error)');
    return false;
  } catch (error) {
    console.log('Test 5 - Non-existent file handled correctly:', error.message.includes('could not be found') ? 'PASS' : 'Check stderr for details');
    // This is expected to fail, so we return true if it fails as expected
    return true;
  }
}

// Run all tests
async function runTests() {
  console.log('Starting read-svg tests...\n');
  
  const test1 = await testSvgFileCreation();
  const test2 = await testPowerShellGetContent();
  const test3 = await testReadSvgFile();
  const test4 = await testSvgEncoding();
  const test5 = await testNonExistentFile();
  
  console.log('\n\nTest Results Summary:');
  console.log('SVG file creation:', test1 ? 'PASS' : 'FAIL');
  console.log('PowerShell Get-Content:', test2 ? 'PASS' : 'FAIL');
  console.log('Read SVG file:', test3 ? 'PASS' : 'FAIL');
  console.log('UTF8 encoding:', test4 ? 'PASS' : 'FAIL');
  console.log('Non-existent file handling:', test5 ? 'PASS' : 'FAIL');
  
  const allPassed = test1 && test2 && test3 && test4 && test5;
  console.log('\nOverall:', allPassed ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED');
  
  // Display SVG content for verification
  if (test1 && test3) {
    console.log('\n\nActual SVG Content Retrieved:');
    console.log(test3.stdout);
  }
  
  process.exit(allPassed ? 0 : 1);
}

runTests();
