const { exec } = require('child_process');

const truncateOutput = (text, maxBytes = 4096) => {
  if (!text) return null;
  if (text.length > maxBytes) {
    return text.slice(0, maxBytes - 15) + '...[output truncated]';
  }
  return text;
};

function parseGitLogLine(line) {
  const match = line.match(/^((?:Merge: )?[a-f0-9]{40}|[a-f0-9]{7,40})(?:\s|\n)/);
  if (!match) return null;
  const hash = match[0].trim();
  const subject = line.substring(hash.length).trim();
  const parentsMatch = line.match(/\(([^)]*)\)/);
  const parents = parentsMatch ? parentsMatch[1] : '';
  return { hash, shortHash: hash.substring(0, 7), subject, parents };
}

function parseGitBlameLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const parts = trimmed.split('\t').map(p => p.trim());
  if (parts.length >= 3) {
    return { author: parts[0], date: parts[1], lineNum: parts[2], path: parts[3] };
  }
  return { lineNum: parts[0] || 'unknown' };
}

function parseGitStatus(output) {
  const results = { staged: 0, modified: 0, untracked: 0, deleted: 0, added: 0, renamed: 0, copied: 0, details: [] };
  const lines = output.split('\n').filter(l => l);
  for (const line of lines) {
    const prefix = line.charAt(0);
    const isUntracked = prefix === '?';
    const isStaged = ['A', 'D', 'R', 'C', 'M', 'U'].includes(prefix);
    const isModified = ['M', 'A', 'D', 'R', 'C', 'U', 'm', 'a', 'd', 'r', 'c', 'u'].includes(prefix);
    
    if (isUntracked) results.untracked++;
    else if (isStaged) {
      if (['D', 'd'].includes(prefix)) results.deleted++;
      else if (['A', 'a'].includes(prefix)) results.added++;
      else if (['R', 'r'].includes(prefix)) results.renamed++;
      else if (['C', 'c'].includes(prefix)) results.copied++;
      else results.staged++;
    }
    else if (isModified) results.modified++;
    
    const filePath = line.substring(2).trim();
    const status = isUntracked ? 'untracked' : isStaged ? 'staged' : isModified ? 'modified' : 'unknown';
    results.details.push({ path: filePath, status, fullLine: line });
  }
  return results;
}

async function safeGit(repoPath, cmd, args) {
  const fullCmd = ['git', '-C', repoPath].concat(cmd).concat(args);
  return new Promise((resolve, reject) => {
    exec(fullCmd.join(' '), (err, stdout, stderr) => {
      if (err) {
        console.error('[safeGit] Error:', err.message);
        reject(new Error(`Git command failed: ${stderr || err.message}`));
        return;
      }
      resolve({ code: 0, stdout: stdout.trim(), stderr });
    });
  });
}

function git_status(repoPath) {
  return safeGit(repoPath, ['status', '--porcelain', '--branch']).then(result => {
    if (result.code !== 0) throw new Error('Failed to get status');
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
  });
}

function git_log(repoPath, params = {}) {
  const { count = 10, path, since, until } = params;
  const cmd = ['log', '--oneline', '--decorate', '--no-merges'];
  if (count && count !== 'all') cmd.push('-n', count.toString());
  if (since) cmd.push('--since', since);
  if (until) cmd.push('--until', until);
  if (path) cmd.push('--', path);
  return safeGit(repoPath, cmd).then(result => {
    if (result.code !== 0) throw new Error('Failed to get log');
    const commits = result.stdout.split('\n').map(parseGitLogLine).filter(Boolean);
    return { commits, count: commits.length };
  });
}

function git_show_commit(repoPath, rev, params = {}) {
  return safeGit(repoPath, ['show', '--no-patch', '--format=%H|%an|%ae|%ad|%s|%P', rev]).then(metadataResult => {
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
  });
}

function git_diff(repoPath, a, b, params = {}) {
  const { path } = params;
  const cmd = ['diff', '--unified=3', '--stat', '--no-prefix'];
  if (path) cmd.push('--', path);
  cmd.push(a, b);
  return safeGit(repoPath, cmd).then(result => {
    if (result.code !== 0 && result.stderr.includes('no changes')) {
      return { diff: null, filesChanged: 0, reason: 'no changes' };
    }
    const filesChanged = result.stdout.match(/\(\d+ file(s)?\)/)?.[0] || '0 file';
    return { diff: truncateOutput(result.stdout, 8192), filesChanged, a, b };
  });
}

function git_file_history(repoPath, filePath, params = {}) {
  const { count = 20 } = params;
  if (!filePath) throw new Error('File path is required');
  const cmd = ['log', '--oneline', '--follow', '--no-merges', '-n', count.toString(), '--', filePath];
  return safeGit(repoPath, cmd).then(result => {
    if (result.code !== 0) throw new Error('File not found in history');
    const history = result.stdout.split('\n').map(parseGitLogLine).filter(Boolean);
    return { history, path: filePath, count: history.length };
  });
}

function git_blame(repoPath, filePath, params = {}) {
  const { lines = 50, startLine, endLine } = params;
  if (!filePath) throw new Error('File path is required');
  const cmd = ['blame', '--porcelain'];
  if (startLine && endLine) cmd.push('-L', `${startLine},${endLine}`);
  else if (startLine) cmd.push('-L', `${startLine},+${lines}`);
  cmd.push(filePath);
  return safeGit(repoPath, cmd).then(result => {
    if (result.code !== 0) throw new Error('Failed to get blame');
    const linesParsed = result.stdout.trim().split('\n').map(parseGitBlameLine).filter(Boolean);
    return { blame: linesParsed, path: filePath, lineCount: linesParsed.length };
  });
}

function git_show_file(repoPath, filePath, rev = 'HEAD', params = {}) {
  if (!filePath) throw new Error('File path is required');
  return safeGit(repoPath, ['show', `${rev}:${filePath}`]).then(result => {
    if (result.code !== 0) throw new Error('Failed to get file content');
    return { content: truncateOutput(result.stdout, 16384), path: filePath, revision: rev, contentType: 'text/plain' };
  });
}

module.exports = {
  safeGit,
  truncateOutput,
  parseGitLogLine,
  parseGitBlameLine,
  parseGitStatus,
  git_status,
  git_log,
  git_show_commit,
  git_diff,
  git_file_history,
  git_blame,
  git_show_file
};
