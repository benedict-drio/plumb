# E-012 · A statement computed once is served by every instance · 2026-12-19

**Claim tested:** with `'use cache: remote'` (commit `892e96d`), a statement computed on one server instance is served by the others without reading Horizon again.

**Setup.** Each server instance draws a random id when its module loads. `getStatement` logs `statement-computed` only when it runs (a cache miss); the page logs `statement-served` on each render.
Production deployment `plumb-qvotsnyz5` (from `892e96d`), account `GAVWFZK5…DEEBP` (D-010), 09:30–09:35 UTC.

**Requests.** One read, then 3 bursts of 12 parallel requests, then 5 sequential and 12 parallel more (query strings varied so the CDN couldn't answer).

**Runtime logs** (`vercel logs --json`, raw events in `E-012-runtime-log-events-2026-12-19.jsonl`):

| | |
|---|---|
| `statement-computed` | **1**, instance `8a514d31`, 9,419 ms |
| `statement-served` | 108 lines (each render logs it twice) |
| Instance ids that served it | 23; 22 of them never computed it |
| `readAt` of every served statement | `2026-12-19T09:30:39.254Z`, the one computation |

**Timings (curl, total):** first read 12.7 s (the miss). Cached reads, sequential: 1.4–3.0 s (first byte 0.5–2.1 s). 12 in parallel: 2.7–4.8 s. Before this change a cold instance took 10.3 s (M1) and the CLI takes 18–20 s for this account.

**Limits.** The Runtime Cache is per region and its entries are keyed per build, so the first read after each deploy is a miss. An item is capped at 2 MB (Vercel docs); this statement is 95 KB as JSON, and what happens to a larger statement (up to 10,000 operations) is unverified.
