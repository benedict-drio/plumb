# Spike: USDC from Arc testnet to a Stellar invoice address via CCTP

Checks the core path end to end on testnets: a payer burns USDC on Arc testnet (CCTP domain 26), Circle attests it, and our relayer calls `CctpForwarder.mint_and_forward` on Stellar testnet (domain 27). The forwarder sends the USDC to a muxed `M…` address whose 64-bit ID is the invoice number.

## Result (2026-12-18)

3 of 3 runs succeeded. Burn to credit on Stellar took 9.9 s, 10.5 s and 12.0 s, with a Circle fee of 0. The USDC `transfer` event to the payee carries `to_muxed_id` equal to the invoice ID.

| Invoice | Arc burn tx | Stellar mint_and_forward tx |
|---|---|---|
| 1001 | `0x34bacc5c9ff6a79f39bd856f1c827867b70290224e532f92e79d2172c3ac6800` | `a1940d87cc3b2b4d2afbe79d51d49590e0e1976857aed1a47a29e1c1b1bee1ad` |
| 1002 | `0x231daed4582625f41a027113bb2f6df5123cc0175fda49143ff4b0856d7cccff` | `6692af9bbe90ae68b653c6b0a305951f9c43dd99bfbbc07dc578d0e51ea438b4` |
| 1003 | `0x2213b757b2e8e2971668f3ff83124c5fc15efeeb8e4ea785221222231e03fc67` | `355eb4f95a6653245f8bd25ccfeaaf579082d0742abc965b57e8416432b56b87` |

Decoded events for each run are in `evidence/`.

## Run it

```bash
npm install
node genkeys.mjs            # writes keys/testnet.env (gitignored); fund Stellar keys with Friendbot
# send 20 testnet USDC to EVM_ADDRESS on "Arc Testnet" at https://faucet.circle.com
node checkchain.mjs         # confirms the CCTP contracts exist on Stellar testnet
node run.mjs <invoiceId> [amountUsdc=1] [finality=1000]
```

Not covered yet: Base or Ethereum Sepolia as the source chain, and muxed contract (`W…`) recipients.
