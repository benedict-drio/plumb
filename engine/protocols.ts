// Contracts the engine classifies. Each address comes from a published source, noted beside it.
// Anything not listed here is reported as `unrecognised-contract`, never guessed.

export type Role = "blend-pool" | "xoxno-controller" | "xoxno-pool" | "xoxno-aggregator" | "aquarius-router" | "soroswap-router";

export const KNOWN_CONTRACTS: Record<string, { protocol: string; role: Role; source: string }> = {
  // Blend v2 pools seen live through the Blend backstops (docs.blend.capital/mainnet-deployments), E-002.
  CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD: { protocol: "Blend", role: "blend-pool", source: "Blend backstop events" },
  CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO: { protocol: "Blend", role: "blend-pool", source: "Blend backstop events" },
  CDCH7NSM5PPOF25Z2OGEJ35LZDYIGXM7NNCI57IVAIW5GHKRZEGBQO5R: { protocol: "Blend", role: "blend-pool", source: "Blend backstop events" },
  // XOXNO lending, named in the stellar.expert directory (api.stellar.expert/explorer/public/directory, read 2026-12-19).
  CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX: { protocol: "XOXNO", role: "xoxno-controller", source: "stellar.expert directory: XOXNO - Controller" },
  CBXRNDQMAJFG4VUKMKFEMFS75UUXE2SPSNV4LEEFCSNBCN66PYRWBKXO: { protocol: "XOXNO", role: "xoxno-pool", source: "stellar.expert directory: XOXNO - Central Pool" },
  CCVENFSVCBYDHVOACFZXMNNYVOZ3LKXPZYU5LUI4N7KTXOKRVYD7F3TR: { protocol: "XOXNO Swap", role: "xoxno-aggregator", source: "stellar.expert directory: XOXNO - Swap Aggregator" },
  // Swap routers. Addresses from the stellar.expert directory and, for Soroswap, soroswap/core
  // public/mainnet.contracts.json; function names from each deployed contract's own interface
  // (`stellar contract info interface`, mainnet, read 2026-12-19).
  CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK: { protocol: "Aquarius", role: "aquarius-router", source: "stellar.expert directory: Aquarius Router" },
  CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH: { protocol: "Soroswap", role: "soroswap-router", source: "soroswap/core mainnet.contracts.json; stellar.expert directory: SoroSwap Router" },
};

/**
 * What each router function does, by the shape it must have in the account's balance changes.
 * `route` (XOXNO's `execute_strategy`, whose strategy is opaque bytes) is read from the shape alone.
 * Functions not listed (Aquarius `claim` pays rewards, income under ¶9.5(4)) are not classified here.
 */
export const ROUTER_FNS: Partial<Record<Role, Record<string, "swap" | "deposit" | "withdraw" | "route">>> = {
  "aquarius-router": { swap: "swap", swap_chained: "swap", swap_chained_strict_receive: "swap", swap_split: "swap", deposit: "deposit", withdraw: "withdraw" },
  "soroswap-router": { swap_exact_tokens_for_tokens: "swap", swap_tokens_for_exact_tokens: "swap", add_liquidity: "deposit", remove_liquidity: "withdraw" },
  "xoxno-aggregator": { execute_strategy: "route" },
};

// Blend's request types, from blend-contracts-v2 pool/src/pool/actions.rs (RequestType).
export const BLEND_REQUEST = { Supply: 0, Withdraw: 1, SupplyCollateral: 2, WithdrawCollateral: 3, Borrow: 4, Repay: 5 } as const;
