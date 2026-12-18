# E-004 · First screen live in production with two real reads (2026-12-18)

URL: https://plumb-gray.vercel.app (Vercel project `plumb`, built from github.com/benedict-drio/plumb `main`).

Logged-out checks (curl, 2026-12-18 ~23:45 UTC):
- `/` 200; `/opengraph-image` 200 image/png; `/llms.txt` 200 text/plain; `/nope` 404
- The server-rendered HTML contains:

```text
CBN official rate (NFEM), 2026-12-18 | ₦1,396.9884 per US$ | Stellar mainnet, latest ledger | 66,069,216 | As of Fri, 18 Dec 2026 23:44:05 UTC · cbn.gov.ng NFEM rates · horizon.stellar.org
```

- Read again after the one-minute cache window: ledger 66,069,239 at 23:46:02 UTC, then 66,069,241 at 23:46:10 UTC. So the page re-reads at runtime, and cbn.gov.ng answers requests from Vercel's servers.

First-screen audit (`ui-audit.mjs`) at desktop, tablet, phone and small phone: no FAIL lines; console and network clean at every size. Three WARN lines remain: the starter's placeholder palette and typeface, and a 6-line headline on phones. All three are design-direction work.
