'use strict';

const path = require('path');
const { getChangedFiles } = require('./git');
const { nodePathForSource, isSourceFile } = require('./scanner');
const { toPosixPath } = require('./fs-utils');

function computeHealthScore({ missingRequired, missingNodes, dirtyNodes, orphanNodes }) {
  let score = 100;
  score -= missingRequired.length * 25;
  score -= Math.min(40, missingNodes.length * 3);
  score -= Math.min(25, dirtyNodes.length * 4);
  score -= Math.min(10, orphanNodes.length);
  return Math.max(0, Math.min(100, score));
}

function statusForScore(score, hasFailure, dirtyCheck = { status: 'checked' }) {
  if (hasFailure || score < 70) return 'failed';
  if (score < 90 || dirtyCheck.status === 'unknown') return 'warning';
  return 'healthy';
}

function shouldFail(failOn, result) {
  const notKnown = Boolean(result.dirtyCheck) && result.dirtyCheck.status === 'unknown';
  switch (failOn) {
    case 'never': return false;
    case 'missing-required': return result.missingRequired.length > 0;
    case 'missing-nodes': return result.missingRequired.length > 0 || result.missingNodes.length > 0;
    case 'dirty-nodes': return result.missingRequired.length > 0 || result.missingNodes.length > 0 || result.dirtyNodes.length > 0 || notKnown;
    case 'warnings': return result.healthScore < 100 || result.orphanNodes.length > 0 || notKnown;
    default: throw new Error('Unknown fail_on: ' + failOn);
  }
}

function detectDirtyNodes(config, scan) {
  if (!config.changedOnly) {
    return { check: { status: 'off', reason: 'changed_only is false.' }, dirtyNodes: [] };
  }

  const changed = getChangedFiles(config.workspace);
  if (!changed.known) return { check: { status: 'unknown', reason: changed.reason }, dirtyNodes: [] };
  const changedFiles = changed.files;
  const changedSet = new Set(changedFiles);

  const dirtyNodes = changedFiles
    .filter((changedPath) => isSourceFile(changedPath, config.sourceExtensions))
    .map((sourcePath) => {
      const absolute = path.join(config.workspace, sourcePath);
      const nodePath = toPosixPath(path.relative(config.workspace, nodePathForSource(absolute)));
      return { sourcePath, nodePath };
    })
    .filter((entry) => !changedSet.has(entry.nodePath))
    .filter((entry) => scan.sourceMappings.some((mapping) => mapping.sourcePath === entry.sourcePath && mapping.nodeExists));
  return { check: { status: 'checked', reason: '' }, dirtyNodes };
}

function checkRepository(config, scan) {
  const missingRequired = scan.requiredArtifacts.filter((artifact) => !artifact.exists).map((artifact) => artifact.path);
  const missingNodes = scan.sourceMappings.filter((mapping) => !mapping.nodeExists);
  const { check: dirtyCheck, dirtyNodes } = detectDirtyNodes(config, scan);
  const orphanNodes = scan.orphanNodes;
  const healthScore = computeHealthScore({ missingRequired, missingNodes, dirtyNodes, orphanNodes });

  const result = {
    timestamp: new Date().toISOString(),
    mode: config.mode,
    failOn: config.failOn,
    sourceFileCount: scan.sourceFiles.length,
    nodeFileCount: scan.nodeFiles.length,
    missingRequired,
    missingNodes,
    dirtyNodes,
    dirtyCheck,
    orphanNodes,
    healthScore,
    status: 'healthy',
    shouldFail: false,
    verification: {
      scope: 'basic-local-ci',
      checksExecuted: [
        'required-artifacts',
        'node-coverage',
        'orphan-nodes',
        ...(dirtyCheck.status === 'checked' ? ['changed-file-node-drift'] : [])
      ],
      semanticArchitecture: {
        status: 'NOT_VERIFIED',
        executed: false,
        reason: 'Semantic architecture verification is not performed by the current Free Living Architecture Nodes Action.'
      }
    }
  };

  result.shouldFail = shouldFail(config.failOn, result);
  result.status = statusForScore(healthScore, result.shouldFail, dirtyCheck);
  return result;
}

module.exports = { checkRepository, computeHealthScore, shouldFail };
