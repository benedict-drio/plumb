import { Keypair } from "@stellar/stellar-sdk";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import fs from "node:fs";
if (fs.existsSync("keys/testnet.env")) { console.log("keys exist"); process.exit(0); }
const payee = Keypair.random(), relayer = Keypair.random(), pk = generatePrivateKey();
const env = `STELLAR_PAYEE_SECRET=${payee.secret()}\nSTELLAR_PAYEE_PUB=${payee.publicKey()}\nSTELLAR_RELAYER_SECRET=${relayer.secret()}\nSTELLAR_RELAYER_PUB=${relayer.publicKey()}\nEVM_PRIVATE_KEY=${pk}\nEVM_ADDRESS=${privateKeyToAccount(pk).address}\n`;
fs.writeFileSync("keys/testnet.env", env, { mode: 0o600 });
console.log(env.split("\n").filter(l => !/SECRET|PRIVATE/.test(l)).join("\n"));
