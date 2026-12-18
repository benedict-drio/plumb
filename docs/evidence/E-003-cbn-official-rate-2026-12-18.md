# E-003 · The CBN's official USD/NGN rate is the NFEM rate (2026-12-18)

Page: https://www.cbn.gov.ng/rates/ExchRateByCurrency.html, read in a browser on 2026-12-18. The footnote under the NFEM table says, verbatim:

> *NFEM rate is derived at Volume Weighted Average and stands as the official exchange rate for the day.

The page's data comes from `https://www.cbn.gov.ng/api/GetAllNFEM_Rates`. In it, "NFEM Rate" is the field `weightedAvgRate`, a string; `ratedate` is formatted like `December-18-2026`. Full response captured: `E-003-cbn-nfem-rates-2026-12-18.json`.
- 514 rows, 2024-12-02 → 2026-12-18. 2026 has 241 rows, every month present.
- 2026-12-18: `weightedAvgRate` 1396.9884, `closingrate` 1399.0000.
- No rows for weekends or public holidays (e.g. 2026-12-12 and 12-13 are absent).

NRS Information Circular 2026/21 converts USD gains "at the CBN/NAFEM rate on the disposal date" (para 9.1). It doesn't say which rate applies on a day with no published rate.
