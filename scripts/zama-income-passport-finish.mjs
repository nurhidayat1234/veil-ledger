// Finish Income Passport proof after a tiny tBNB top-up to the deployer.
// Issues threshold 20,000,000 proof (salary 12,500,000) to a fresh bank
// wallet, bank decrypts boolean false, bank salary decrypt is rejected.
import fs from "fs";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { bscTestnet as fheChain, sepolia as sepoliaFheChain } from "@fhevm/sdk/chains";
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from "@fhevm/sdk/viem";

const RPC = "https://data-seed-prebsc-1-s1.binance.org:8545";
const PAYROLL = "0xcef221e992361822b6c1457ecbe8bc5fb449a296";
const PASSPORT = "0xc9c0495104c3c8b1b4a398fcd64cc3ec72e0a1ab";
const BATCH_ID = "0x136b822d6cc91f51f44d3b86e9a7faef89b170de211858c9d5c9f7321f08a1ef";
let pk = fs.readFileSync(process.env.DEPLOYER_KEY_FILE, "utf8").trim();
if (!pk.startsWith("0x")) pk = "0x" + pk;
const employer = privateKeyToAccount(pk);
const bank = privateKeyToAccount(generatePrivateKey());
const chain = { id: 97, name: "BNB Smart Chain Testnet", nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } };
const publicClient = createPublicClient({ chain, transport: http(RPC) });
const wallet = (a) => createWalletClient({ account: a, chain, transport: http(RPC) });
const payrollArtifact = JSON.parse(fs.readFileSync(new URL("../artifacts/ConfidentialPayroll.json", import.meta.url), "utf8"));
const passportArtifact = JSON.parse(fs.readFileSync(new URL("../artifacts/IncomePassport.json", import.meta.url), "utf8"));
console.log("balance", Number(await publicClient.getBalance({ address: employer.address })) / 1e18, "bank", bank.address);
setFhevmRuntimeConfig({ singleThread: true });
await initFhevmRuntime();
const sepoliaClient = createPublicClient({ transport: http("https://ethereum-sepolia-rpc.publicnode.com") });
const fhevm = createFhevmClient({ publicClient, chain: fheChain, options: { keyVerification: { chain: sepoliaFheChain, client: sepoliaClient } } });
async function decryptAs(account, contractAddress, handle, label) {
  const transportKeyPair = await fhevm.generateTransportKeyPair();
  const signedPermit = await fhevm.signDecryptionPermit({ contractAddresses: [contractAddress], startTimestamp: Math.floor(Date.now() / 1000), durationSeconds: 86400, signerAddress: account.address, signer: account, transportKeyPair });
  const dec = await fhevm.decryptValue({ encryptedValue: handle, contractAddress, transportKeyPair, signedPermit });
  console.log(label, "decrypted", String(dec.value ?? dec));
  return dec.value ?? dec;
}
const hash = await wallet(employer).writeContract({ address: PASSPORT, abi: passportArtifact.abi, functionName: "requestIncomePassport", args: [BATCH_ID, 20000000n, bank.address] });
const receipt = await publicClient.waitForTransactionReceipt({ hash });
console.log("passport20m", hash, receipt.status, "gas", receipt.gasUsed.toString());
const proofId = await publicClient.readContract({ address: PASSPORT, abi: passportArtifact.abi, functionName: "proofIdFor", args: [BATCH_ID, employer.address, bank.address, 20000000n] });
const resultHandle = await publicClient.readContract({ address: PASSPORT, abi: passportArtifact.abi, functionName: "resultOf", args: [proofId] });
const val = await decryptAs(bank, PASSPORT, resultHandle, "passport20mBankDecrypt");
const salaryHandle = await publicClient.readContract({ address: PAYROLL, abi: payrollArtifact.abi, functionName: "encryptedBalanceOf", args: [BATCH_ID, employer.address] });
try {
  const s = await decryptAs(bank, PAYROLL, salaryHandle, "bankSalaryAttempt");
  throw new Error("bank UNEXPECTEDLY decrypted salary " + s);
} catch (e) {
  if (String(e.message).includes("UNEXPECTEDLY")) throw e;
  console.log("bank salary decrypt correctly rejected:", String(e.message).slice(0, 200));
}
console.log(JSON.stringify({ passport: PASSPORT, batchId: BATCH_ID, bank: bank.address, txPassport20m: hash, proofId, resultHandle, bankDecrypted: String(val), salaryHandle }, null, 2));
