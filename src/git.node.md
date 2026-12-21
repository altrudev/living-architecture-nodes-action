# src/git.js — Living Architecture Node

## Purpose

Best-effort changed-file detection using local git metadata and GitHub event metadata.

## Contracts

- invokes the local git executable with execFileSync;
- never invokes a shell;
- uses only bounded diff/status commands;
- performs no git fetch/push or remote network operation;
- returns relative changed-file paths only.

## Current state

Reviewed for v0.1.3.

## Regression triggers

Shell invocation, network-capable git commands, arbitrary command construction, or changed-file evidence being treated as semantic verification.

## 2026-12-21 — DDC audit (unreleased)

- getChangedFiles returns { files, basis }; a failed git command (null) is told apart from an empty diff, so a shallow checkout no longer looks like 'no changes'.
- Before: with actions/checkout's default fetch-depth 1, a stale node passed as healthy 100/100 even with fail_on: dirty-nodes.
