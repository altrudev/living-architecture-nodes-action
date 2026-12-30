'use strict';

// Runs the whole Action, as GitHub does, against small real repositories.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const entry = path.join(__dirname, '..', 'src', 'index.js');
const who = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
const top = fs.mkdtempSync(path.join(os.tmpdir(), 'lan-action-git-'));
test.after(() => fs.rmSync(top, { recursive: true, force: true }));
let count = 0;

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...who } }).trim();

function repo(folder = '.', source = 'a.js') {
  const root = path.join(top, 'r' + ++count);
  const inside = path.join(root, folder);
  fs.mkdirSync(inside, { recursive: true });
  for (const name of ['ARCH.md', 'NERVE.md', 'CHANGELOG.node.md', source, source.replace(/\.js$/, '.node.md')]) fs.writeFileSync(path.join(inside, name), 'one\n');
  git(root, 'init', '-q', '-b', 'main');
  commit(root);
  return root;
}
function commit(root, ...files) {
  for (const file of files) fs.appendFileSync(path.join(root, file), 'more\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'x');
  return git(root, 'rev-parse', 'HEAD');
}
function run(root, inputs = {}, event = null) {
  const env = { PATH: process.env.PATH, HOME: top, GITHUB_ACTIONS: 'true', GITHUB_WORKSPACE: root, GITHUB_OUTPUT: path.join(top, 'out' + ++count), INPUT_EXPORT_PATH: '.lan-action' };
  for (const [key, value] of Object.entries({ fail_on: 'dirty-nodes', ...inputs })) env['INPUT_' + key.toUpperCase()] = value;
  if (event) { env.GITHUB_EVENT_PATH = path.join(top, 'event' + count); fs.writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify(event)); }
  const done = spawnSync(process.execPath, [entry], { env, encoding: 'utf8' });
  const output = fs.existsSync(env.GITHUB_OUTPUT) ? Object.fromEntries(fs.readFileSync(env.GITHUB_OUTPUT, 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])) : {};
  return { code: done.status, text: done.stdout + done.stderr, ...output };
}
const shallow = (root) => { const to = path.join(top, 's' + ++count); execFileSync('git', ['clone', '-q', '--depth', '1', 'file://' + root, to]); return to; };

test('a changed source without its node is found', () => {
  const root = repo(); commit(root, 'a.js');
  const r = run(root); assert.equal(r.code, 1); assert.equal(r.dirty_node_count, '1'); assert.equal(r.dirty_check, 'checked');
});
test('source and node changed together is healthy', () => {
  const root = repo(); commit(root, 'a.js', 'a.node.md');
  const r = run(root); assert.equal(r.code, 0); assert.equal(r.status, 'healthy'); assert.equal(r.dirty_node_count, '0');
});
test('a shallow checkout is "unknown": a warning, and a failure when dirty nodes should stop the run', () => {
  const root = repo(); commit(root, 'a.js'); const copy = shallow(root);
  const strict = run(copy); assert.equal(strict.code, 1); assert.equal(strict.dirty_check, 'unknown'); assert.equal(strict.dirty_node_count, '');
  assert.match(strict.text, /fetch-depth: 0/); assert.doesNotMatch(strict.text, /Dirty nodes: 0/);
  const soft = run(copy, { fail_on: 'missing-required' }); assert.equal(soft.code, 0); assert.equal(soft.status, 'warning');
  assert.equal(run(copy, { fail_on: 'warnings' }).code, 1);
});
test('a workspace that is a folder inside the repository', () => {
  const root = repo('packages/app'); commit(root, 'packages/app/a.js');
  assert.equal(run(root, { workspace: 'packages/app' }).dirty_node_count, '1');
});
test('names with accents and spaces', () => {
  const root = repo('.', 'été 1.js'); commit(root, 'été 1.js');
  assert.equal(run(root).dirty_node_count, '1');
});
test('a push of several commits is compared from the commit before it', () => {
  const root = repo(); const before = git(root, 'rev-parse', 'HEAD'); commit(root, 'a.js'); commit(root, 'ARCH.md');
  assert.equal(run(root, {}, { before }).dirty_node_count, '1');
  assert.equal(run(root, {}, { before: 'a'.repeat(40) }).dirty_check, 'unknown');
});
test('a pull request is compared with its base, and a missing base is not "nothing changed"', () => {
  const root = repo(); const sha = git(root, 'rev-parse', 'HEAD'); commit(root, 'a.js'); commit(root, 'ARCH.md');
  assert.equal(run(root, {}, { pull_request: { base: { sha } } }).dirty_node_count, '1');
  const r = run(shallow(root), {}, { pull_request: { base: { sha } } }); assert.equal(r.dirty_check, 'unknown'); assert.equal(r.code, 1);
});
test('the first commit of a repository can be checked', () => assert.equal(run(repo()).dirty_check, 'checked'));
test('a folder without git is "unknown"', () => {
  const root = path.join(top, 'plain'); fs.mkdirSync(root); for (const n of ['ARCH.md', 'NERVE.md', 'CHANGELOG.node.md']) fs.writeFileSync(path.join(root, n), 'x');
  assert.equal(run(root).dirty_check, 'unknown');
});
test('misspelled settings stop the run', () => {
  const root = repo();
  for (const bad of [{ fail_on: 'dirty-node' }, { mode: 'chek' }, { changed_only: 'treu' }, { write_summary: 'nope' }, { fail_on: 'dirty-nodes', changed_only: 'false' }]) {
    const r = run(root, bad); assert.equal(r.code, 1, JSON.stringify(bad)); assert.equal(r.status, undefined); assert.doesNotMatch(r.text, /at .*\.js:\d+/);
  }
});
test('switched off is said, not counted', () => {
  const r = run(repo(), { fail_on: 'missing-required', changed_only: 'false' }); assert.equal(r.code, 0); assert.equal(r.dirty_check, 'off'); assert.equal(r.dirty_node_count, '');
});
