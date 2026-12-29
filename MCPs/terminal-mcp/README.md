# Terminal MCP for AnythingLLM Desktop

A Terminal MCP (Model Control Protocol) implementation that allows AnythingLLM Desktop to execute terminal commands, run tests, and manage files.

## Features

- Execute system commands like `go run` or `npm start`
- Run tests and parse their outcomes
- Read and write files
- Handle errors and timeouts appropriately
- Support for SSE (Server-Sent Events) for MCP protocol compliance

## Installation

```bash
npm install
```

## Usage

Start the MCP server:

```bash
npm start
```

The server will start on port 3002.

## Configuration for AnythingLLM Desktop

Add the following to your AnythingLLM configuration:

```json
{
  "mcpServers": {
    "terminal-mcp": {
      "name": "Terminal MCP",
      "description": "Terminal MCP for executing commands and scripts",
      "url": "http://localhost:3002",
      "startupCommand": "node index.js",
      "startupArgs": [],
      "autoStart": true
    }
  }
}
```

## API Endpoints

### GET /
Returns server information

### GET /stream
SSE endpoint for MCP protocol communication

### POST /execute
Execute a command

**Request:**
```json
{
  "method": "execute",
  "params": {
    "command": "echo Hello World",
    "cwd": "/path/to/cwd",
    "timeout": 30000
  }
}
```

**Response:**
```json
{
  "success": true,
  "stdout": "Hello World\n",
  "stderr": "",
  "code": 0
}
```

### POST /read-file
Read a file

**Request:**
```json
{
  "method": "file.read",
  "params": {
    "path": "/path/to/file"
  }
}
```

**Response:**
```json
{
  "success": true,
  "content": "file contents"
}
```

### POST /write-file
Write to a file

**Request:**
```json
{
  "method": "file.write",
  "params": {
    "path": "/path/to/file",
    "content": "file contents"
  }
}
```

**Response:**
```json
{
  "success": true
}
```

### POST /run-test
Run a test command

**Request:**
```json
{
  "method": "test.run",
  "params": {
    "command": "npm test",
    "cwd": "/path/to/cwd",
    "timeout": 30000
  }
}
```

**Response:**
```json
{
  "success": true,
  "stdout": "test output",
  "stderr": "",
  "code": 0,
  "results": {
    "passed": 5,
    "failed": 0,
    "total": 5,
    "duration": 0
  }
}
```

## License

MIT