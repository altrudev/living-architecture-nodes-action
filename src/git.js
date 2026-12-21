'use strict';

const fs = require('fs');
const { execFileSync } = require('child_process');
const { toPosixPath } = require('./fs-utils');

function runGit(args, cwd) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch (_) {
    return null; // failed (e.g. commit missing from a shallow checkout), unlike an empty diff
  }
}

function getEventBaseSha() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath || !fs.existsSync(eventPath)) return '';

  try {
    const event = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
    return event && event.pull_request && event.pull_request.base && event.pull_request.base.sha
      ? event.pull_request.base.sha
      : '';
  } catch (_) {
    return '';
  }
}

const lines = (output) => output
  .split(/\r?\n/)
  .map((line) => toPosixPath(line.trim()))
  .filter(Boolean);

// Returns { files, basis }. basis says what the files were compared against:
// 'pull-request-base' | 'base-branch' | 'previous-commit' | 'working-tree' | 'none'.
// 'working-tree' and 'none' mean no commit range could be compared (e.g. a shallow checkout).
function getChangedFiles(workspace) {
  const baseSha = getEventBaseSha();
  const candidates = [];

  if (baseSha) candidates.push(['pull-request-base', [`${baseSha}...HEAD`]]);
  if (process.env.GITHUB_BASE_REF) candidates.push(['base-branch', [`origin/${process.env.GITHUB_BASE_REF}...HEAD`]]);
  candidates.push(['previous-commit', ['HEAD~1', 'HEAD']]);

  for (const [basis, range] of candidates) {
    const output = runGit(['diff', '--name-only', ...range], workspace);
    if (output !== null) return { files: lines(output), basis };
  }

  const status = runGit(['status', '--porcelain'], workspace);
  if (status === null) return { files: [], basis: 'none' };
  return {
    files: status.split(/\r?\n/).map((line) => toPosixPath(line.slice(3).trim())).filter(Boolean),
    basis: 'working-tree'
  };
}

module.exports = {
  getChangedFiles
};
