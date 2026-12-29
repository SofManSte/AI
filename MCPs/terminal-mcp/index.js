const { exec } = require('child-process-promise');
const fs = require('fs');
const http = require('http');
const url = require('url');
const { promisify } = require('util');
const execPromise = promisify(exec);

// Simple MCP implementation using HTTP server with proper SSE support
const PORT = process.env.PORT || 3002;

// MCP protocol version
const PROTOCOL_VERSION = "2025-11-25";

// Track pending requests for SSE
const pendingSseRequests = new Map();

// Create a simple HTTP server to handle MCP requests
const server = http.createServer(async (req, res) => {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Handle GET requests for server info
  if (req.method === 'GET') {
    const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
    
    if (parsedUrl.pathname === '/stream') {
      // Set up SSE for MCP protocol
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      
      // Send initial connection message
      res.write('data: {"type":"mcp/connected","id":"initial"}\n\n');
      
      // Keep connection alive
      const interval = setInterval(() => {
        res.write('data: {"type":"mcp/heartbeat","id":"heartbeat"}\n\n');
      }, 30000);
      
      req.on('close', () => {
        clearInterval(interval);
        res.end();
      });
      
      req.on('error', () => {
        clearInterval(interval);
        res.end();
      });
    } else {
      res.writeHead(200);
      res.end(JSON.stringify({
        name: 'terminal-mcp',
        version: '1.0.0',
        description: 'Terminal MCP for executing commands and scripts',
        methods: ['execute', 'file.read', 'file.write', 'test.run', 'read-svg']
      }));
    }
    return;
  }

  // Handle POST requests
  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });

    req.on('end', async () => {
      try {
        const requestData = JSON.parse(body);
        const { jsonrpc = '2.0', id, method, params } = requestData;

        // Handle MCP initialization
        if (method === 'initialize') {
          const capabilities = {
            tools: {
              listChanged: false
            }
          };
          
          const clientInfo = params.clientInfo || {
            name: 'unknown-client',
            version: 'unknown'
          };
          
          const response = {
            jsonrpc: '2.0',
            id: id,
            result: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: capabilities,
              serverInfo: {
                name: 'terminal-mcp',
                version: '1.0.0'
              }
            }
          };
          
          res.writeHead(200);
          res.end(JSON.stringify(response));
          return;
        }

        // Handle initialized notification
        if (method === 'notifications/initialized') {
          // Server is ready to accept requests
          res.writeHead(200);
          res.end(JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            result: null
          }));
          return;
        }

        // Handle tools/list
        if (method === 'tools/list') {
          const tools = [
            {
              name: 'execute',
              description: 'Execute a command in the terminal',
              inputSchema: {
                type: 'object',
                properties: {
                  command: {
                    type: 'string',
                    description: 'The command to execute'
                  },
                  cwd: {
                    type: 'string',
                    description: 'Current working directory (optional)',
                    default: '.'
                  },
                  timeout: {
                    type: 'number',
                    description: 'Timeout in milliseconds (optional)',
                    default: 30000
                  }
                },
                required: ['command']
              }
            },
            {
              name: 'file.read',
              description: 'Read content from a file',
              inputSchema: {
                type: 'object',
                properties: {
                  path: {
                    type: 'string',
                    description: 'Path to the file to read'
                  }
                },
                required: ['path']
              }
            },
            {
              name: 'file.write',
              description: 'Write content to a file',
              inputSchema: {
                type: 'object',
                properties: {
                  path: {
                    type: 'string',
                    description: 'Path to the file to write'
                  },
                  content: {
                    type: 'string',
                    description: 'Content to write to the file'
                  }
                },
                required: ['path', 'content']
              }
            },
            {
              name: 'test.run',
              description: 'Run tests with a command',
              inputSchema: {
                type: 'object',
                properties: {
                  command: {
                    type: 'string',
                    description: 'The test command to execute'
                  },
                  cwd: {
                    type: 'string',
                    description: 'Current working directory (optional)',
                    default: '.'
                  },
                  timeout: {
                    type: 'number',
                    description: 'Timeout in milliseconds (optional)',
                    default: 30000
                  }
                },
                required: ['command']
              }
            },
            {
              name: 'read-svg',
              description: 'Read an SVG file using PowerShell Get-Content with Raw and UTF8 encoding',
              inputSchema: {
                type: 'object',
                properties: {
                  path: {
                    type: 'string',
                    description: 'Path to the SVG file to read (Windows path format)'
                  }
                },
                required: ['path']
              }
            }
          ];
          
          const response = {
            jsonrpc: '2.0',
            id: id,
            result: {
              tools: tools
            }
          };
          
          res.writeHead(200);
          res.end(JSON.stringify(response));
          return;
        }

        // Handle tool/call
        if (method === 'tools/call') {
          const { name, arguments: args } = params || {};
          
          let result;
          let error;
          
          try {
            switch (name) {
              case 'execute':
                result = await handleExecute(args);
                break;
              case 'file.read':
                result = await handleFileRead(args);
                break;
              case 'file.write':
                result = await handleFileWrite(args);
                break;
              case 'test.run':
                result = await handleTestRun(args);
                break;
              case 'read-svg':
                result = await handleSvgRead(args);
                break;
              default:
                error = {
                  code: -32601,
                  message: `Unknown tool: ${name}`
                };
            }
          } catch (err) {
            error = {
              code: -32603,
              message: err.message || 'Internal server error'
            };
          }
          
          if (error) {
            const response = {
              jsonrpc: '2.0',
              id: id,
              error: error
            };
            res.writeHead(200);
            res.end(JSON.stringify(response));
            return;
          }
          
          const response = {
            jsonrpc: '2.0',
            id: id,
            result: result
          };
          
          res.writeHead(200);
          res.end(JSON.stringify(response));
          return;
        }

        // Handle $/cancel
        if (method === '$/cancel') {
          res.writeHead(200);
          res.end(JSON.stringify({
            jsonrpc: '2.0',
            id: id,
            result: null
          }));
          return;
        }

        // Unknown method
        const error = {
          code: -32601,
          message: `Method not found: ${method}`
        };
        
        const response = {
          jsonrpc: '2.0',
          id: id,
          error: error
        };
        
        res.writeHead(200);
        res.end(JSON.stringify(response));
      } catch (error) {
        const response = {
          jsonrpc: '2.0',
          id: id || null,
          error: {
            code: -32700,
            message: 'Parse error'
          }
        };
        res.writeHead(200);
        res.end(JSON.stringify(response));
      }
    });
  }
});

// Handle command execution
async function handleExecute(params) {
  const { command, cwd = '.', timeout = 30000 } = params;
  
  if (!command) {
    return {
      content: [
        {
          type: 'text',
          text: 'No command provided'
        }
      ],
      isError: true
    };
  }

  try {
    const result = await execPromise(command, {
      cwd,
      timeout
    });
    
    const output = `stdout:\n${result.stdout}\n\nstderr:\n${result.stderr}\n\ncode: ${result.code}`;
    
    return {
      content: [
        {
          type: 'text',
          text: output
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Command failed: ${error.stderr || error.message}`
        }
      ],
      isError: true
    };
  }
}

// Handle file operations
async function handleFileRead(params) {
  const { path } = params;
  
  if (!path) {
    return {
      content: [
        {
          type: 'text',
          text: 'No file path provided'
        }
      ],
      isError: true
    };
  }
  
  try {
    const content = fs.readFileSync(path, 'utf8');
    return {
      content: [
        {
          type: 'text',
          text: content
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Failed to read file: ${error.message}`
        }
      ],
      isError: true
    };
  }
}

// Handle file writing
async function handleFileWrite(params) {
  const { path, content } = params;
  
  if (!path || !content) {
    return {
      content: [
        {
          type: 'text',
          text: 'Path and content are required'
        }
      ],
      isError: true
    };
  }
  
  try {
    fs.writeFileSync(path, content, 'utf8');
    return {
      content: [
        {
          type: 'text',
          text: 'File written successfully'
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Failed to write file: ${error.message}`
        }
      ],
      isError: true
    };
  }
}

// Handle test execution
async function handleTestRun(params) {
  const { command, cwd = '.', timeout = 30000 } = params;
  
  if (!command) {
    return {
      content: [
        {
          type: 'text',
          text: 'No test command provided'
        }
      ],
      isError: true
    };
  }

  try {
    const result = await execPromise(command, {
      cwd,
      timeout
    });
    
    // Parse test results (assuming standard test output)
    const testResults = parseTestOutput(result.stdout);
    
    const output = `stdout:\n${result.stdout}\n\nstderr:\n${result.stderr}\n\ncode: ${result.code}\n\nParsed results: ${JSON.stringify(testResults)}`;
    
    return {
      content: [
        {
          type: 'text',
          text: output
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Test command failed: ${error.stderr || error.message}`
        }
      ],
      isError: true
    };
  }
}

// Helper function to parse test output
function parseTestOutput(output) {
  // Simple parser for common test formats
  const results = {
    passed: 0,
    failed: 0,
    total: 0,
    duration: 0
  };
  
  // Extract test results from output (this would need to be customized for specific testing frameworks)
  const lines = output.split('\n');
  lines.forEach(line => {
    if (line.includes('passed')) {
      results.passed++;
      results.total++;
    } else if (line.includes('failed')) {
      results.failed++;
      results.total++;
    } else if (line.includes('Test Suites') || line.includes('Tests:')) {
      // Extract duration or other metrics from test output
    }
  });
  
  return results;
}

// Handle SVG file reading using PowerShell
async function handleSvgRead(params) {
  const { path } = params;

  if (!path) {
    throw new Error('No SVG file path provided');
  }

  try {
    const svgContent = fs.readFileSync(path, 'utf8');

    return {
      content: [
        {
          type: 'text',
          text: svgContent
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Failed to read SVG: ${error.message}`
        }
      ],
      isError: true
    };
  }
}

// Start the server
server.listen(PORT, () => {
  console.log(`Terminal MCP server running on port ${PORT}`);
});

module.exports = { handleExecute, handleFileRead, handleFileWrite, handleTestRun, handleSvgRead };
