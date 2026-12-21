# src/summary.js — Living Architecture Node

## Purpose

Renders console and Markdown summaries for the basic CI findings.

## Contracts

- only sanitized check data reaches Markdown rendering;
- hostile Markdown/control characters in repository paths are escaped;
- [REDACTED] remains readable as a redaction marker;
- health score is identified as heuristic;
- NOT_VERIFIED is not represented as failure or safety certification.

## Current state

v0.1.3 candidate.

## Regression triggers

Raw unsanitized paths reach the summary, Markdown injection becomes possible, or verification wording overclaims assurance.

## 2026-12-21 — DDC audit (unreleased)

- Dirty-node line says NOT CHECKED with the fetch-depth: 0 hint when detection was unavailable.
- Before: with actions/checkout's default fetch-depth 1, a stale node passed as healthy 100/100 even with fail_on: dirty-nodes.
