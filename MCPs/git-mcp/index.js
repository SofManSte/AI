const http = require('http');

const {
  safeGit,
  truncateOutput,
  parseGitLogLine,
  parseGitBlameLine,
  parseGitStatus,
} = require('./handlers');

const PORT = process.env.PORT || 3003;
const REPO_PATH = process.env.GIT_REPO_PATH || process.argv[2];

if (!REPO_PATH) {
  console.error('Error: REPO_PATH environment variable or command line argument is required');
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'GET') {
    if (req.url === '/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      const escapedRepo = REPO_PATH.replace(/\\/g, '/');
      res.write('data: {"type":"mcp/connected","id":"initial","repo":"' + escapedRepo + '"}\n\n');

      const interval = setInterval(() => {
        res.write('data: {"type":"mcp/heartbeat","id":"heartbeat"}\n\n');
      }, 30000);

      req.on('close', () => { clearInterval(interval); res.end(); });
      req.on('error', () => { clearInterval(interval); res.end(); });
      return;
    } else {
      res.writeHead(200);
      res.end(JSON.stringify({
        name: 'git-mcp',
        version: '1.0.0',
        description: `Git MCP for read-only repository: ${REPO_PATH}`,
        methods: ['initialize', 'notifications/initialized', 'tools/list', 'tools/call', '$/cancel']
      }));
    }
    return;
  }

  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async () => {
      try {
        const requestData = JSON.parse(body);
        const { id, method, params } = requestData;

        if (method === 'initialize') {
          res.writeHead(200);
          res.end(JSON.stringify({
            jsonrpc: '2.0',
            id: id,
            result: {
              protocolVersion: '2025-11-25',
              capabilities: { tools: { listChanged: false } }
            }
          }));
          return;
        }

        if (method === 'notifications/initialized') {
          res.writeHead(200);
          res.end(JSON.stringify({ jsonrpc: '2.0', id: id, result: null }));
          return;
        }

        if (method === 'tools/list') {
          const tools = [
            {
              name: 'git_status',
              description: 'Get the current status of the repository (staged, modified, untracked, etc.)',
              inputSchema: { type: 'object', properties: {}, required: [] }
            },
            {
              name: 'git_log',
              description: 'Get commit history from the repository',
              inputSchema: {
                type: 'object',
                properties: {
                  count: { type: 'number', default: 10 },
                  path: { type: 'string' },
                  since: { type: 'string' },
                  until: { type: 'string' }
                },
                required: []
              }
            },
            {
              name: 'git_show_commit',
              description: 'Get details about a specific commit',
              inputSchema: {
                type: 'object',
                properties: {
                  rev: { type: 'string' },
                  diff: { type: 'boolean', default: false }
                },
                required: ['rev']
              }
            },
            {
              name: 'git_diff',
              description: 'Get the diff between two commits or branches',
              inputSchema: {
                type: 'object',
                properties: {
                  a: { type: 'string' },
                  b: { type: 'string' },
                  path: { type: 'string' }
                },
                required: ['a', 'b']
              }
            },
            {
              name: 'git_file_history',
              description: 'Get the history of a specific file',
              inputSchema: {
                type: 'object',
                properties: {
                  filePath: { type: 'string' },
                  count: { type: 'number', default: 20 }
                },
                required: ['filePath']
              }
            },
            {
              name: 'git_blame',
              description: 'Get blame information for a file',
              inputSchema: {
                type: 'object',
                properties: {
                  filePath: { type: 'string' },
                  lines: { type: 'number', default: 50 },
                  startLine: { type: 'number' },
                  endLine: { type: 'number' }
                },
                required: ['filePath']
              }
            },
            {
              name: 'git_show_file',
              description: 'Get the content of a file at a specific revision',
              inputSchema: {
                type: 'object',
                properties: {
                  filePath: { type: 'string' },
                  rev: { type: 'string', default: 'HEAD' }
                },
                required: ['filePath']
              }
            }
          ];

          res.writeHead(200);
          res.end(JSON.stringify({ jsonrpc: '2.0', id: id, result: { tools } }));
          return;
        }

        if (method === 'tools/call') {
          const handlerName = params.name || 'unknown';
          const handlers = {
            git_status: async () => {
              const result = await safeGit(REPO_PATH, ['status', '--porcelain', '--branch']);
              const status = parseGitStatus(result.stdout);
              return {
                status: {
                  staged: status.staged,
                  modified: status.modified,
                  untracked: status.untracked,
                  deleted: status.deleted,
                  added: status.added,
                  renamed: status.renamed,
                  copied: status.copied
                },
                details: status.details,
                branch: status.details.find(d => d.status === 'on' || d.status.includes(':'))?.path || 'unknown',
                shortBranch: 'unknown'
              };
            },
            git_log: async () => {
              const { count = 10, path, since, until } = params;
              const cmd = ['log', '--oneline', '--decorate', '--no-merges'];
              if (count && count !== 'all') cmd.push('-n', count.toString());
              if (since) cmd.push('--since', since);
              if (until) cmd.push('--until', until);
              if (path) cmd.push('--', path);
              const result = await safeGit(REPO_PATH, cmd);
              const commits = result.stdout.split('\n').map(parseGitLogLine).filter(Boolean);
              return { commits, count: commits.length };
            },
            git_show_commit: async () => {
              const rev = params.rev || 'HEAD';
              const metadataResult = await safeGit(REPO_PATH, ['show', '--no-patch', '--format=%H|%an|%ae|%ad|%s|%P', rev]);
              if (metadataResult.code !== 0) throw new Error('Commit not found');
              const metadataParts = metadataResult.stdout.split('|');
              const fullHash = metadataParts[0] || rev;
              const author = metadataParts[1] || 'Unknown';
              const authorEmail = metadataParts[2] || 'Unknown';
              const date = metadataParts[3]?.split(' ')[0] || null;
              const subject = metadataParts[4] || '';
              const parents = metadataParts.slice(5).join('|').trim() || null;
              return {
                hash: fullHash,
                shortHash: fullHash.substring(0, 7),
                subject,
                subjectLong: truncateOutput(subject, 2000),
                author,
                authorEmail,
                date,
                parents,
                filesChanged: '1 file',
                stats: metadataResult.stdout,
                isModified: false
              };
            },
            git_diff: async () => {
              const { a, b, path } = params;
              const cmd = ['diff', '--unified=3', '--stat', '--no-prefix'];
              if (path) cmd.push('--', path);
              cmd.push(a, b);
              const result = await safeGit(REPO_PATH, cmd);
              if (result.code !== 0 && result.stderr.includes('no changes')) {
                return { diff: null, filesChanged: 0, reason: 'no changes' };
              }
              const filesChanged = result.stdout.match(/\(\d+ file(s)?\)/)?.[0] || '0 file';
              return { diff: truncateOutput(result.stdout, 8192), filesChanged, a, b };
            },
            git_file_history: async () => {
              const { filePath, count = 20 } = params;
              if (!filePath) throw new Error('File path is required');
              const cmd = ['log', '--oneline', '--follow', '--no-merges', '-n', count.toString(), '--', filePath];
              const result = await safeGit(REPO_PATH, cmd);
              if (result.code !== 0) throw new Error('File not found in history');
              const history = result.stdout.split('\n').map(parseGitLogLine).filter(Boolean);
              return { history, path: filePath, count: history.length };
            },
            git_blame: async () => {
              const { filePath, lines = 50, startLine, endLine } = params;
              if (!filePath) throw new Error('File path is required');
              const cmd = ['blame', '--porcelain'];
              if (startLine && endLine) cmd.push('-L', `${startLine},${endLine}`);
              else if (startLine) cmd.push('-L', `${startLine},+${lines}`);
              cmd.push(filePath);
              const result = await safeGit(REPO_PATH, cmd);
              if (result.code !== 0) throw new Error('Failed to get blame');
              const linesParsed = result.stdout.trim().split('\n').map(parseGitBlameLine).filter(Boolean);
              return { blame: linesParsed, path: filePath, lineCount: linesParsed.length };
            },
            git_show_file: async () => {
              const { filePath, rev = 'HEAD' } = params;
              if (!filePath) throw new Error('File path is required');
              const result = await safeGit(REPO_PATH, ['show', `${rev}:${filePath}`]);
              if (result.code !== 0) throw new Error('Failed to get file content');
              return { content: truncateOutput(result.stdout, 16384), path: filePath, revision: rev, contentType: 'text/plain' };
            }
          };

          const handler = handlers[handlerName];
          if (handler) {
            try {
              const result = await handler();
              res.writeHead(200);
              res.end(JSON.stringify({ jsonrpc: '2.0', id: id, result }));
            } catch (err) {
              console.error(`[tools/call] Error for ${handlerName}:`, err.message);
              res.writeHead(500);
              res.end(JSON.stringify({ jsonrpc: '2.0', id: id, error: { code: -32603, message: err.message } }));
            }
          } else {
            res.writeHead(404);
            res.end(JSON.stringify({ jsonrpc: '2.0', id: id, error: { code: -32601, message: `Method not found: ${handlerName}` } }));
          }
          return;
        }

        res.writeHead(404);
        res.end(JSON.stringify({ jsonrpc: '2.0', id: id, error: { code: -32601, message: 'Method not found' } }));
      } catch (err) {
        console.error('Error parsing request:', err.message);
        res.writeHead(400);
        res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32700, message: err.message } }));
      }
    });
  }
});

server.listen(PORT, () => {
  console.log(`git-mcp server running on port ${PORT}`);
  console.log(`Repository: ${REPO_PATH}`);
});
