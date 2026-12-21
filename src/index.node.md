# src/index.js — Living Architecture Node

## Purpose

Orchestrates configuration, scan, checks, client-safe local export, GitHub outputs, summary, and CI exit status.

## Contracts

- GitHub step summary is rendered only from sanitizeCheckForOutput();
- console status exposes counts/status only;
- public outputs remain heuristic/basic-CI semantics;
- semantic status remains NOT_VERIFIED unless a real semantic verifier executes.

## Current state

v0.1.3 security/privacy candidate.

## Regression triggers

Raw checker/scanner state reaches the GitHub step summary, action.yml outputs diverge, or semantic NOT_VERIFIED is silently upgraded to a pass.

## 2026-12-21 — DDC audit (unreleased)

- New output dirty_detection; warning annotation when the dirty check was skipped.
- Before: with actions/checkout's default fetch-depth 1, a stale node passed as healthy 100/100 even with fail_on: dirty-nodes.
