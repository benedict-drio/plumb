# E-008 · The seal contract seals a fingerprint and reads it back (testnet)

Date: 2026-12-19. Network: Stellar testnet (protocol 30), RPC `https://soroban-testnet.stellar.org`.
Built with Stellar CLI 30.1.0 and soroban-sdk 30.1.0 (`contracts/seal`).

| What | Value |
|---|---|
| Contract | `CAA2LESSKNVM5K7VGJVXYP3UXKFV3MU2LSDJY7M2JVPFYPN4N7CLCSQW` |
| Wasm hash | `81d52a2d9e5c3167b247c47fefc62d0efabb21b8ac8d8073a65d825b252df7e5` |
| Upload tx | `9fb47c04114377610d0ebd395b6d214e9bbc31769b12d843edd54ab4676a5699` (SUCCESS, ledger 6,326,351) |
| Deploy tx | `e57c867f41873936ee97476747bebf5ba005f0a96f38fb80c92c444e56e5dcfe` (SUCCESS, ledger 6,326,353) |
| Sealer (constructor) | `GDOJYTDCBZMSGOF6N3D376TCHI3XQ4I4VBW7GJESL22SFVZHZNISXOIA`, read back with `stellar contract invoke … -- sealer` |

## The seal

A check fingerprint, not a statement: `sha256("plumb seal check 2026-12-19: not a statement")` =
`2b3736ffd7697aa48f67725b730c5a5fe357de302f21d6b862e827678b3a3bd6`, sealed for the sealer's own account
through the app's own code (`src/lib/seal.ts`, `writeSeal`).

- Before: `get` returned nothing.
- Write: tx `48881f68e977679f1d24d172ae82ad94c601e4984d552c1762f8018239168b80`, SUCCESS in ledger 6,326,360,
  10.7 s from call to read-back. Raw `getTransaction` response: [`E-008-seal-tx-testnet-2026-12-19.json`](E-008-seal-tx-testnet-2026-12-19.json).
- Read back by the app (`get`, a simulation):
  `{"account":"GDOJ…XOIA","year":2026,"ledger":6326360,"sealedAt":"2026-12-19T04:44:15.000Z"}`
- Read back independently with the CLI (`stellar contract invoke --send=no -- get --fingerprint 2b37…3bd6`):
  `{"account":"GDOJYTDCBZMSGOF6N3D376TCHI3XQ4I4VBW7GJESL22SFVZHZNISXOIA","ledger":6326360,"timestamp":1797655455,"year":2026}`
- Sealing the same fingerprint again returned the first seal unchanged (`already: true`, ledger 6,326,360).

Testnet resets erase contract state (D-006); this file and the JSON are the durable record.
