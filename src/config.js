'use strict';

const { resolveWorkspace, resolveExportDir } = require('./workspace-authority');

const DEFAULT_SOURCE_EXTENSIONS = [
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.py', '.cs', '.java', '.go', '.rs', '.php', '.rb', '.swift',
  '.kt', '.kts', '.vue', '.svelte', '.html', '.css', '.yml', '.yaml'
];

const DEFAULT_EXCLUDE_DIRS = [
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage',
  '.next', '.nuxt', '.turbo', '.cache', 'vendor', '.venv', 'venv', '__pycache__', '.lan-action'
];

const MODES = ['check', 'export'];
const FAIL_ON = ['never', 'missing-required', 'missing-nodes', 'dirty-nodes', 'warnings'];
const REQUIRED_ARTIFACTS = ['ARCH.md', 'NERVE.md', 'CHANGELOG.node.md'];

function readInput(name, fallback = '') {
  const envName = 'INPUT_' + name.replace(/ /g, '_').toUpperCase();
  const value = process.env[envName];
  return value === undefined || value === null || value === '' ? fallback : value;
}

function parseCsv(value, fallback) {
  if (!value || typeof value !== 'string') return fallback.slice();
  const parsed = value.split(',').map((item) => item.trim()).filter(Boolean);
  return parsed.length > 0 ? parsed : fallback.slice();
}

function parseBoolean(name, value, fallback) {
  const text = String(value === undefined || value === null ? '' : value).trim().toLowerCase();
  if (text === '') return fallback;
  if (['1', 'true', 'yes', 'on'].includes(text)) return true;
  if (['0', 'false', 'no', 'off'].includes(text)) return false;
  throw new Error(`Input ${name} must be true or false, not "${text}".`);
}

/** A misspelled setting stops the run. Falling back to a softer one would pass what the workflow meant to stop. */
function parseChoice(name, value, allowed) {
  const text = String(value).trim().toLowerCase();
  if (allowed.includes(text)) return text;
  throw new Error(`Input ${name} must be one of ${allowed.join(', ')}, not "${text}".`);
}

function getConfig(argv = process.argv) {
  const authorityRoot = process.env.GITHUB_WORKSPACE || process.cwd();
  const workspace = resolveWorkspace(authorityRoot, readInput('workspace', ''));
  const exportDir = resolveExportDir(workspace, readInput('export_path', '.lan-action'));
  const failOn = parseChoice('fail_on', readInput('fail_on', 'missing-required'), FAIL_ON);
  const changedOnly = parseBoolean('changed_only', readInput('changed_only', 'true'), true);
  if (failOn === 'dirty-nodes' && !changedOnly) {
    throw new Error('fail_on: dirty-nodes needs changed_only: true, because changed_only: false switches the dirty-node check off.');
  }

  return {
    authorityRoot,
    workspace,
    mode: parseChoice('mode', readInput('mode', 'check'), MODES),
    failOn,
    changedOnly,
    sourceExtensions: parseCsv(readInput('source_extensions', DEFAULT_SOURCE_EXTENSIONS.join(',')), DEFAULT_SOURCE_EXTENSIONS),
    excludeDirs: parseCsv(readInput('exclude_dirs', DEFAULT_EXCLUDE_DIRS.join(',')), DEFAULT_EXCLUDE_DIRS),
    exportDir,
    writeSummary: parseBoolean('write_summary', readInput('write_summary', 'true'), true),
    localSelfCheck: argv.includes('--local-self-check')
  };
}

module.exports = {
  DEFAULT_SOURCE_EXTENSIONS,
  DEFAULT_EXCLUDE_DIRS,
  REQUIRED_ARTIFACTS,
  getConfig
};
