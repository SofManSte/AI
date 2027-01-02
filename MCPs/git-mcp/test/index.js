const http = require('http');
const { exec } = require('child-process-promise');

const MASTERMINE_PATH = 'C:\\src_somast\\MasterMine';

async function makeRequest(path, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: 3003,
      path: path,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { resolve(data); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function testSuite() {
  console.log('Starting Git MCP test suite...\n');
  let passed = 0, failed = 0;

  const tests = [
    { method: 'GET', path: '/', desc: 'Server info' },
    { method: 'GET', path: '/stream', desc: 'SSE endpoint' },
    { method: 'POST', path: '/stream', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'test' }, capabilities: {} } }), desc: 'Initialize' },
    { method: 'POST', path: '/stream', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }), desc: 'List tools' },
    { method: 'POST', path: '/stream', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'git_status', arguments: {} } }), desc: 'git_status' },
    { method: 'POST', path: '/stream', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'git_log', arguments: { count: 3, path: 'index.js' } } }), desc: 'git_log' },
  ];

  for (const test of tests) {
    try {
      let result;
      if (test.method === 'GET') {
        result = await makeRequest(test.path);
      } else {
        result = await makeRequest(test.path, test.body);
      }

      if (typeof result === 'string') {
        console.log(`✓ ${test.desc}`);
        passed++;
      } else if (result && result.result) {
        console.log(`✓ ${test.desc}`);
        passed++;
      } else {
        console.log(`✗ ${test.desc} - Unexpected:`, result);
        failed++;
      }
    } catch (err) {
      console.log(`✗ ${test.desc} - ${err.message}`);
      failed++;
    }
  }

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  return { passed, failed };
}

const args = `node index.js --repo "${MASTERMINE_PATH}"`;
exec(args).then(() => console.log('Server started')).catch(err => {
  console.error('Failed to start:', err);
  process.exit(1);
});

setTimeout(async () => {
  await testSuite();
  process.exit(0);
}, 2000);
