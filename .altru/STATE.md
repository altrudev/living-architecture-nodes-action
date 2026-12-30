# STATE - living-architecture-nodes-action
Updated: 2026-12-30, VPS

## Now
v0.1.4 is merged and tagged. v0.1.3 is still what @v0 gives people, until v0.1.4 is on Marketplace and checked there.

## Last session
- The dirty-node check reported 0 and 100/100 when it could not look (shallow checkout, subfolder workspace, accented names, pushes of several commits). Fixed, with tests that run the whole Action.
- Took in PR #1 (scanner cases).

## Next
1. Publish the v0.1.4 release on Marketplace (Val's click), check it, then move v0.1 and v0.
2. After that set live_release to 0.1.4 and candidate_release to null in release/marketplace-manifest.json, and the fixed values in scripts/release-check.js.

## Gotchas
- @v0 users with a shallow checkout will start seeing a warning.
- GitHub Actions are off in this repo on purpose. Run: npm run verify
