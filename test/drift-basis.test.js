'use strict';
// DDC audit 2026-12-21: a check that cannot compare commits must not report "0 dirty nodes" as a pass.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ACTION = path.join(__dirname, '..', 'src', 'index.js');
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd, stdio: 'ignore' });

function upstream() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'lan-action-'));
  const up = path.join(base, 'up');
  fs.mkdirSync(path.join(up, 'src'), { recursive: true });
  git(up, 'init', '-q', '-b', 'main');
  for (const f of ['ARCH.md', 'NERVE.md', 'CHANGELOG.node.md']) fs.writeFileSync(path.join(up, f), '# ' + f + '\n');
  fs.writeFileSync(path.join(up, 'src', 'a.js'), 'v1\n');
  fs.writeFileSync(path.join(up, 'src', 'a.node.md'), '# a\n');
  git(up, 'add', '-A'); git(up, 'commit', '-qm', 'one');
  fs.writeFileSync(path.join(up, 'src', 'a.js'), 'v2\n');
  git(up, 'commit', '-qam', 'code without node');
  return { base, up };
}

function run(workspace, extraEnv) {
  const out = path.join(workspace, '..', 'out-' + path.basename(workspace));
  fs.writeFileSync(out, '');
  const env = { ...process.env, GITHUB_WORKSPACE: workspace, GITHUB_OUTPUT: out, INPUT_WRITE_SUMMARY: 'false',
    INPUT_CHANGED_ONLY: 'true', INPUT_FAIL_ON: 'dirty-nodes', GITHUB_ACTIONS: 'true', GITHUB_EVENT_PATH: '', GITHUB_BASE_REF: '', ...extraEnv };
  const r = spawnSync(process.execPath, [ACTION], { cwd: workspace, env, encoding: 'utf8' });
  const outputs = Object.fromEntries(fs.readFileSync(out, 'utf8').trim().split('\n').map((l) => l.split('=')));
  return { code: r.status, stdout: r.stdout, outputs };
}

test('full checkout: a changed file without its node is dirty and fails', () => {
  const { base, up } = upstream();
  git(base, 'clone', '-q', up, 'full');
  const r = run(path.join(base, 'full'));
  assert.equal(r.outputs.dirty_node_count, '1');
  assert.equal(r.outputs.dirty_detection, 'EXECUTED');
  assert.equal(r.code, 1);
});

test('shallow checkout: dirty check is reported UNAVAILABLE and fails dirty-nodes policy', () => {
  const { base, up } = upstream();
  git(base, 'clone', '-q', '--depth', '1', 'file://' + up, 'shallow');
  const r = run(path.join(base, 'shallow'));
  assert.equal(r.outputs.dirty_detection, 'UNAVAILABLE');
  assert.notEqual(r.outputs.status, 'healthy');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /fetch-depth: 0/);
});

test('pull request: compares against the base commit from the event', () => {
  const { base, up } = upstream();
  git(base, 'clone', '-q', up, 'pr');
  const ws = path.join(base, 'pr');
  const baseSha = execFileSync('git', ['rev-parse', 'HEAD~1'], { cwd: ws, encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(ws, 'src', 'b.js'), 'b\n'); fs.writeFileSync(path.join(ws, 'src', 'b.node.md'), '# b\n');
  git(ws, 'add', '-A'); git(ws, 'commit', '-qm', 'add b with node');
  const event = path.join(base, 'event.json');
  fs.writeFileSync(event, JSON.stringify({ pull_request: { base: { sha: baseSha } } }));
  const r = run(ws, { GITHUB_EVENT_PATH: event });
  assert.equal(r.outputs.dirty_detection, 'EXECUTED');
  assert.equal(r.outputs.dirty_node_count, '1', 'a.js changed since the PR base without its node');
});

test('an empty but successful comparison counts as checked', () => {
  const { base, up } = upstream();
  git(base, 'clone', '-q', up, 'empty');
  const ws = path.join(base, 'empty');
  git(ws, 'commit', '-q', '--allow-empty', '-m', 'empty');
  const r = run(ws);
  assert.equal(r.outputs.dirty_detection, 'EXECUTED');
  assert.equal(r.outputs.dirty_node_count, '0');
  assert.equal(r.code, 0);
});

test('shallow checkout under a lenient policy passes but is never shown as healthy', () => {
  const { base, up } = upstream();
  git(base, 'clone', '-q', '--depth', '1', 'file://' + up, 'lenient');
  const r = run(path.join(base, 'lenient'), { INPUT_FAIL_ON: 'missing-required' });
  assert.equal(r.code, 0);
  assert.equal(r.outputs.status, 'warning');
});
