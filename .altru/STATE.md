# STATE - living-architecture-nodes-action
Updated: 2026-12-30, VPS

## Now
v0.1.4 is live on Marketplace. v0 and v0.1 point to it (12bd19e). Nothing waiting.

## Next
1. Watch issues: people without fetch-depth: 0 now see a warning, or a failure with a strict fail_on.

## Gotchas
- GitHub Actions are off in this repo on purpose. Run: npm run verify
- A release needs new fixed values in scripts/release-check.js and release/marketplace-manifest.json after it is live.

## Rollback
- git tag -f v0 v0.1.3; git tag -f v0.1 v0.1.3; git push -f origin v0 v0.1
