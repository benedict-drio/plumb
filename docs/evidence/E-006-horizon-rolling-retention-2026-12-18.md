# E-006 · Horizon's history window rolls forward (2026-12-18)

Two reads of `https://horizon.stellar.org/` (Horizon 30.0.1) the same evening:

| Read | `history_elder_ledger` |
|---|---|
| earlier on 2026-12-18 | 59,760,721 (closed 2025-11-08) |
| 2026-12-18 23:35Z | 59,761,441 |

The oldest available ledger advances, so SDF's public Horizon keeps a rolling window, about 405 days at this rate. Full 2026 history stays available only until about 2027-02-10.
