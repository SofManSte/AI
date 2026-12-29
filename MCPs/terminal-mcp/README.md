# Terminal MCP for AnythingLLM Desktop

A Terminal MCP (Model Control Protocol) implementation that allows AnythingLLM Desktop to execute terminal commands, run tests, manage files, and read SVG files.

## Features

- Execute system commands like `go run` or `npm start`
- Run tests and parse their outcomes
- Read and write files
- Read SVG files using PowerShell Get-Content with Raw and UTF8 encoding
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
      "type": "streamable",
      "url": "http://localhost:3002/mcp"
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

### POST /read-svg
Read an SVG file using PowerShell Get-Content with -Raw and -Encoding UTF8 flags

**Request:**
```json
{
  "method": "read-svg",
  "params": {
    "path": "C:\\path\\to\\image.svg"
  }
}
```

**Response:**
```json
{
  "success": true,
  "svgContent": "<svg xmlns=\"http://www.w3.org/2000/svg\"...>",
  "path": "C:\\path\\to\\image.svg"
}
```

**Example Usage:**

To read an SVG file like you would with PowerShell's `Get-Content -Raw -Encoding UTF8`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "read-svg",
    "arguments": {
      "path": "C:\\path\\to\\icon.svg"
    }
  }
}
```

This returns the raw SVG XML contents, which can be used for:
- SVG manipulation and editing
- Extracting SVG elements and attributes
- Converting SVGs to other formats
- Analyzing SVG content

## Available Tools

| Tool | Description |
|------|-------------|
| `execute` | Execute a command in the terminal |
| `file.read` | Read content from a file |
| `file.write` | Write content to a file |
| `test.run` | Run tests with a command |
| `read-svg` | Read SVG files using PowerShell Get-Content with Raw and UTF8 encoding |

## License

MIT
