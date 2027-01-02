# Git MCP Server for AnythingLLM Desktop

A read-only Git MCP (Model Context Protocol) server that provides structured access to local Git repository history and state for AnythingLLM Desktop coding agents.

## Features

- **Read-only access**: Expose Git operations without write capabilities
- **Multiple instances**: Run multiple instances with different repository paths
- **Bounded outputs**: Prevent context overflow with truncation limits
- **Phase 1 tools implemented**:
  - `git_status` - Show working-tree status
  - `git_log` - List recent commits
  - `git_show_commit` - Show commit metadata
  - `git_diff` - Compare revisions or inspect diffs
  - `git_file_history` - List commits affecting a file
  - `git_blame` - Attribute lines to commits
  - `git_show_file` - Read files at specific revisions

## Installation

```bash
npm install
```

## Running the Server

### Basic Usage (Interactive)

```bash
# Start server for MasterMine repository
node index.js --repo "C:\src_somast\MasterMine"

# Start server with debug mode
node --inspect index.js --repo "C:\src_somast\MasterMine"
```

### Using npm scripts

```bash
# Start for MasterMine
npm run start:mastermine

# Debug mode
npm run dev:debug
```

## Connecting to AnythingLLM Desktop

### Configuration File Location

The MCP server configuration is placed in:
```
C:\Users\<USERNAME>\AppData\Roaming\anythingllm\plugins\anythingllm_mcp_servers.json
```

### Adding Server Entries

Create or update the `anythingllm_mcp_servers.json` file with the following entries:

```json
{
  "mcpServers": {
    "git-mastermine": {
      "command": "C:\\src_somast\\AI\\MCPs\\git-mcp\\node.exe",
      "args": [
        "--no-warnings",
        "--experimental-specifier-resolution=node",
        "--enable-source-maps",
        "C:\\src_somast\\AI\\MCPs\\git-mcp\\index.js",
        "--repo",
        "C:\\src_somast\\MasterMine"
      ],
      "transport": "stdio"
    },
    "git-mastermine-2": {
      "command": "C:\\src_somast\\AI\\MCPs\\git-mcp\\node.exe",
      "args": [
        "--no-warnings",
        "--experimental-specifier-resolution=node",
        "--enable-source-maps",
        "C:\\src_somast\\AI\\MCPs\\git-mcp\\index.js",
        "--repo",
        "C:\\src_somast\\MasterMine"
      ],
      "transport": "stdio"
    }
  }
}
```

### Starting the MCP Server with Node.js

For HTTP transport (alternative to stdio):

```json
{
  "mcpServers": {
    "git-mastermine": {
      "command": "C:\\src_somast\\AI\\MCPs\\git-mcp\\node.exe",
      "args": [
        "--no-warnings",
        "--experimental-specifier-resolution=node",
        "C:\\src_somast\\AI\\MCPs\\git-mcp\\index.js",
        "--repo",
        "C:\\src_somast\\MasterMine"
      ],
      "transport": "stdio"
    }
  }
}
```

Note: The server runs on HTTP by default (port 3003) but MCP clients typically use stdio transport.

### Reloading MCP Servers in AnythingLLM

1. Open AnythingLLM Desktop
2. Go to **Agent Skills** (left sidebar)
3. Find the MCP server entries
4. Click **Reload** on each entry
5. Check **Tool Availability** to verify connection
6. Start a chat with your agent

### Verifying MCP Connection

After loading the configuration:

1. Open AnythingLLM Desktop
2. Go to **Agent Skills**
3. Find your Git MCP servers
4. Click **Tool Availability** or **Inspect**
5. You should see all tools listed:
   - `git_status`
   - `git_log`
   - `git_show_commit`
   - `git_diff`
   - `git_file_history`
   - `git_blame`
   - `git_show_file`

## Testing the Server

### Using Node.js HTTP client

```bash
npm test
```

### Manual testing with curl

```bash
# Health check
curl http://localhost:3003/

# Get tools list
curl -X POST http://localhost:3003/tools/list \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"params":{}}'

# Initialize
curl -X POST http://localhost:3003/initialize \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"params":{}}'

# Call git_status
curl -X POST http://localhost:3003/tools/call \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"params":{"name":"git_status","arguments":{}}}'
```

## API Reference

### Tools

#### `git_status`
Show working-tree status (staged/unstaged/untracked/deleted).

**Parameters:**
- None required

**Returns:**
```json
{
  "status": {
    "staged": 0,
    "modified": 2,
    "untracked": 1,
    "deleted": 0,
    "added": 3,
    "renamed": 0,
    "copied": 0
  },
  "details": [...],
  "branch": "main",
  "shortBranch": "main"
}
```

#### `git_log`
List recent commits with optional filters.

**Parameters:**
- `count` (number): Number of commits (default: 10, max: 100)
- `path` (string): Filter commits by file path
- `since` (string): Filter commits by date (YYYY-MM-DD)
- `until` (string): Filter commits by date (YYYY-MM-DD)

**Returns:**
```json
{
  "commits": [
    {
      "hash": "abc123def456...",
      "shortHash": "abc123d",
      "subject": "Fix login bug",
      "parents": "parent1 parent2"
    }
  ],
  "count": 10
}
```

#### `git_show_commit`
Show commit metadata, message, and changed files.

**Parameters:**
- `rev` (string, required): Commit hash or ref
- `diff` (boolean): Include full commit diff (optional)

**Returns:**
```json
{
  "hash": "abc123def456...",
  "shortHash": "abc123d",
  "subject": "Fix login bug",
  "subjectLong": "Detailed commit message...",
  "author": "John Doe",
  "authorEmail": "john@example.com",
  "date": "2024-01-15",
  "parents": "parent1 parent2",
  "filesChanged": "5 files changed",
  "diff": "...",
  "isModified": false
}
```

#### `git_diff`
Compare two revisions or inspect working-tree diff.

**Parameters:**
- `a` (string): First revision, path, or HEAD~N
- `b` (string): Second revision, path, or HEAD
- `path` (string): Filter by file path

**Returns:**
```json
{
  "diff": "...",
  "filesChanged": "3 files changed",
  "a": "HEAD~1",
  "b": "HEAD"
}
```

#### `git_file_history`
List commits affecting a specific file.

**Parameters:**
- `path` (string, required): File path
- `count` (number): Number of commits (default: 20, max: 100)

**Returns:**
```json
{
  "history": [
    {
      "hash": "abc123...",
      "shortHash": "abc123",
      "subject": "Updated README"
    }
  ],
  "path": "README.md",
  "count": 5
}
```

#### `git_blame`
Attribute lines in a file to commits.

**Parameters:**
- `path` (string, required): File path
- `lines` (number): Number of lines to blame (default: 50, max: 500)
- `startLine` (number): Start line (1-indexed)
- `endLine` (number): End line (1-indexed)
- `pathFilter` (string): Filter by path

**Returns:**
```json
{
  "blame": [
    {
      "author": "John Doe",
      "date": "2024-01-15 10:30:00",
      "lineNum": "42"
    }
  ],
  "path": "src/main.js",
  "lineCount": 50
}
```

#### `git_show_file`
Read a file as it existed at a given commit.

**Parameters:**
- `path` (string, required): File path
- `rev` (string, default: "HEAD"): Commit hash or ref

**Returns:**
```json
{
  "content": "File contents...",
  "path": "README.md",
  "revision": "abc123...",
  "contentType": "text/plain"
}
```

## Error Handling

The server returns standard JSON-RPC errors:

- `-32602`: Invalid Request (missing required parameters)
- `-32601`: Method not found (unknown tool)
- `-32603`: Internal error (Git command failure)
- `-32700`: Parse error (malformed JSON)

Example error response:
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32603,
    "message": "Failed to get status: Repository not found or invalid at: C:\\invalid\\path"
  }
}
```

## Security Notes

- **Read-only operations**: Only read Git history and state; no write operations
- **Repository validation**: Server validates repository exists at startup
- **Bounded outputs**: Output is truncated to prevent context overflow
- **Path validation**: All file paths are validated against the repository
- **No shell injection**: Git commands use fixed, allowlisted subcommands

## Acceptance Criteria

- ✅ A fresh instance can be started with a supplied repository path
- ✅ Two independent instances can use the same binary for different repositories (same executable, different `--repo` args)
- ✅ Phase 1 tools return useful, bounded results
- ✅ No Git write tools exposed
- ✅ Server is discoverable and usable from AnythingLLM Desktop
- ✅ Documentation includes working source and connection instructions

## Limitations

- **No workspace isolation**: Currently, AnythingLLM's MCP entries are not workspace-isolated. All workspaces may see all configured MCP servers. Use naming conventions to differentiate servers.
- **Single repository per instance**: Each server instance serves one repository only.
- **Node.js runtime**: Requires Node.js to be installed and available.

## Future Enhancements (Phase 2)

- `git_search_history`: Search commit messages
- `git_changed_files`: List paths and change types for a commit
- `git_branch_comparison`: Compare two branches
- `git_line_history`: Track changes to a function/line range
- Write capabilities (add, commit, push, pull, fetch, etc.) - requires security review

## License

MIT
