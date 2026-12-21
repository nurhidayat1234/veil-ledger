// VeilLedger × Zama FHEVM end-to-end proof on BSC testnet (chain 97).
// Encrypts a sample salary with the official @fhevm/sdk relayer
// (https://relayer.testnet.zama.org), funds an employee on the deployed
// ConfidentialPayroll contract, then user-decrypts the balance as the
// employer (ACL-granted) and verifies the plaintext matches.
// Key is read from DEPLOYER_KEY_FILE, never printed.
import fs from "fs";
import { createPublicClient, createWalletClient, http, keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet as fheChain, sepolia as sepoliaFheChain } from "@fhevm/sdk/chains";
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from "@fhevm/sdk/viem";

const CONTRACT = "0x1963A14Bf10d9A869c9622d3944adf3F06f8752A";
const RPC = "https://data-seed-prebsc-1-s1.binance.org:8545";
const SALARY = 12500000n; // sample salary, smallest unit (e.g. Rp12.500.000)
const EMPLOYEE = "0x31818C111d94a32a78ed6F751f814c9c733829D9"; // hackathon wallet as sample employee

const keyFile = process.env.DEPLOYER_KEY_FILE;
if (!keyFile) throw new Error("DEPLOYER_KEY_FILE not set");
let pk = fs.readFileSync(keyFile, "utf8").trim();
if (!pk.startsWith("0x")) pk = "0x" + pk;
const account = privateKeyToAccount(pk);

const chain = {
  id: 97, name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
};
const publicClient = createPublicClient({ chain, transport: http(RPC) });
const walletClient = createWalletClient({ account, chain, transport: http(RPC) });

const abi = JSON.parse(fs.readFileSync(new URL("../artifacts/ConfidentialPayroll.json", import.meta.url), "utf8")).abi;

console.log("employer:", account.address);
console.log("balance tBNB:", Number(await publicClient.getBalance({ address: account.address })) / 1e18);

setFhevmRuntimeConfig({ singleThread: true });
await initFhevmRuntime();
const sepoliaClient = createPublicClient({ transport: http("https://ethereum-sepolia-rpc.publicnode.com") });
const fhevm = createFhevmClient({ publicClient, chain: fheChain, options: { keyVerification: { chain: sepoliaFheChain, client: sepoliaClient } } });
console.log("fhevm client ready, relayer:", fheChain.fhevm.relayerUrl);

// 1. create batch
const batchId = keccak256(toBytes("veil-ledger-zama-e2e-" + Date.now()));
const commitment = keccak256(toBytes("payroll-list-commitment-e2e"));
let hash = await walletClient.writeContract({ address: CONTRACT, abi, functionName: "createBatch", args: [batchId, commitment] });
let receipt = await publicClient.waitForTransactionReceipt({ hash });
console.log("createBatch tx:", hash, "status:", receipt.status, "batchId:", batchId);

// 2. encrypt salary via Zama relayer
const enc = await fhevm.encryptValue({
  value: { type: "euint64", value: SALARY },
  contractAddress: CONTRACT,
  userAddress: account.address,
});
console.log("encrypted handle:", enc.encryptedValue);
console.log("inputProof bytes:", (enc.inputProof.length - 2) / 2);

// 3. fund employee
hash = await walletClient.writeContract({
  address: CONTRACT, abi, functionName: "fundEmployee",
  args: [batchId, EMPLOYEE, enc.encryptedValue, enc.inputProof],
});
receipt = await publicClient.waitForTransactionReceipt({ hash });
console.log("fundEmployee tx:", hash, "status:", receipt.status, "gasUsed:", receipt.gasUsed.toString());

// 4. read encrypted balance handle
const handle = await publicClient.readContract({
  address: CONTRACT, abi, functionName: "encryptedBalanceOf", args: [batchId, EMPLOYEE],
});
console.log("on-chain balance handle:", handle);

// 5. user-decrypt as employer (ACL granted in fundEmployee)
const transportKeyPair = await fhevm.generateTransportKeyPair();
const signedPermit = await fhevm.signDecryptionPermit({
  contractAddresses: [CONTRACT],
  startTimestamp: Math.floor(Date.now() / 1000),
  durationSeconds: 86400,
  signerAddress: account.address,
  signer: account,
  transportKeyPair,
});
const decrypted = await fhevm.decryptValue({
  encryptedValue: handle,
  contractAddress: CONTRACT,
  transportKeyPair,
  signedPermit,
});
console.log("decrypted:", JSON.stringify(decrypted, (k, v) => typeof v === "bigint" ? v.toString() : v));
const val = BigInt(decrypted.value ?? decrypted);
console.log(val === SALARY ? "E2E OK: decrypted salary matches " + SALARY : "MISMATCH: " + val + " != " + SALARY);
console.log("final balance tBNB:", Number(await publicClient.getBalance({ address: account.address })) / 1e18);
