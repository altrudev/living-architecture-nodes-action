'use strict';

const fs = require('fs');
const { execFileSync } = require('child_process');

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const HOW_TO_FIX = 'Set "fetch-depth: 0" on actions/checkout.';

/** The answer, or null when git could not give one. An empty answer and no answer are different things. */
function runGit(args, cwd) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore']
    });
  } catch (_) {
    return null;
  }
}

function readEvent() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath || !fs.existsSync(eventPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(eventPath, 'utf8')) || {};
  } catch (_) {
    return {};
  }
}

function isCommitId(value) {
  return /^[0-9a-f]{40,64}$/.test(value || '') && !/^0+$/.test(value);
}

/** Paths relative to the workspace, also when that is a folder inside the repository, and with any letters in them. */
function namesFrom(output) {
  return output === null ? null : output.split('\0').filter(Boolean);
}

function diff(workspace, ...range) {
  return namesFrom(runGit(['diff', '--name-only', '--relative', '-z', ...range, '--'], workspace));
}

/**
 * What changed: { known: true, files } or { known: false, reason }.
 * When the commit to compare with is named but not here, that is "not known", never "nothing changed".
 */
function getChangedFiles(workspace) {
  if (runGit(['rev-parse', '--verify', 'HEAD'], workspace) === null) {
    return { known: false, files: [], reason: 'This folder has no readable git history.' };
  }

  const event = readEvent();
  const pullBase = event.pull_request && event.pull_request.base && event.pull_request.base.sha;
  if (isCommitId(pullBase) || process.env.GITHUB_BASE_REF) {
    const files = (isCommitId(pullBase) && diff(workspace, `${pullBase}...HEAD`)) ||
      (process.env.GITHUB_BASE_REF && diff(workspace, `origin/${process.env.GITHUB_BASE_REF}...HEAD`));
    return files
      ? { known: true, files }
      : { known: false, files: [], reason: 'The commit this pull request starts from was not checked out. ' + HOW_TO_FIX };
  }

  if (isCommitId(event.before)) {
    const files = diff(workspace, event.before, 'HEAD');
    if (files) return { known: true, files };
    // A force push can name a commit that no longer exists anywhere; a shallow checkout is the usual reason.
    return { known: false, files: [], reason: 'The commit before this push was not checked out. ' + HOW_TO_FIX };
  }

  let files = diff(workspace, 'HEAD~1', 'HEAD');
  if (files === null) {
    if ((runGit(['rev-parse', '--is-shallow-repository'], workspace) || '').trim() !== 'false') {
      return { known: false, files: [], reason: 'Earlier commits were not checked out. ' + HOW_TO_FIX };
    }
    files = diff(workspace, EMPTY_TREE, 'HEAD') || []; // the very first commit
  }
  if (!process.env.GITHUB_ACTIONS) {
    const uncommitted = diff(workspace, 'HEAD') || [];
    const added = namesFrom(runGit(['ls-files', '--others', '--exclude-standard', '-z'], workspace)) || [];
    files = [...new Set([...files, ...uncommitted, ...added])];
  }
  return { known: true, files };
}

module.exports = {
  getChangedFiles
};
