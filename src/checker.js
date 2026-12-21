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

function statusForScore(score, hasFailure) {
  if (hasFailure || score < 70) return 'failed';
  if (score < 90) return 'warning';
  return 'healthy';
}

function shouldFail(failOn, result) {
  switch (failOn) {
    case 'never': return false;
    case 'missing-required': return result.missingRequired.length > 0;
    case 'missing-nodes': return result.missingRequired.length > 0 || result.missingNodes.length > 0;
    case 'dirty-nodes': return result.missingRequired.length > 0 || result.missingNodes.length > 0 || result.dirtyNodes.length > 0 || driftUnknown(result);
    case 'warnings': return result.healthScore < 100 || result.orphanNodes.length > 0 || driftUnknown(result);
    default: return result.missingRequired.length > 0;
  }
}

// In CI a check that could not compare commits must not report "0 dirty nodes" as if it had.
function driftUnknown(result) {
  return Boolean(result.verification && result.verification.dirtyDetection &&
    result.verification.dirtyDetection.status === 'UNAVAILABLE');
}

function detectDirtyNodes(config, scan) {
  if (!config.changedOnly) return { dirtyNodes: [], basis: 'not-requested' };

  const { files: changedFiles, basis } = getChangedFiles(config.workspace);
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
  return { dirtyNodes, basis };
}

function checkRepository(config, scan) {
  const missingRequired = scan.requiredArtifacts.filter((artifact) => !artifact.exists).map((artifact) => artifact.path);
  const missingNodes = scan.sourceMappings.filter((mapping) => !mapping.nodeExists);
  const { dirtyNodes, basis } = detectDirtyNodes(config, scan);
  const inCi = process.env.GITHUB_ACTIONS === 'true' || config.ci === true;
  const unavailable = config.changedOnly && (basis === 'none' || (inCi && basis === 'working-tree'));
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
        ...(config.changedOnly && !unavailable ? ['changed-file-node-drift'] : [])
      ],
      dirtyDetection: {
        status: !config.changedOnly ? 'NOT_REQUESTED' : (unavailable ? 'UNAVAILABLE' : 'EXECUTED'),
        basis,
        reason: unavailable
          ? 'No commit range could be compared (shallow checkout?). Use actions/checkout with fetch-depth: 0.'
          : null
      },
      semanticArchitecture: {
        status: 'NOT_VERIFIED',
        executed: false,
        reason: 'Semantic architecture verification is not performed by the current Free Living Architecture Nodes Action.'
      }
    }
  };

  result.shouldFail = shouldFail(config.failOn, result);
  result.status = statusForScore(healthScore, result.shouldFail);
  if (unavailable && result.status === 'healthy') result.status = 'warning';
  return result;
}

module.exports = { checkRepository, computeHealthScore, shouldFail, driftUnknown };
