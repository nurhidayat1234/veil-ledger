// Income Passport proof on BSC testnet (chain 97), real Zama relayer.
// Salary 12,500,000 encrypted. Threshold 10,000,000 -> bank decrypts
// boolean true. Threshold 20,000,000 -> false. Bank attempting to decrypt
// the salary amount itself is rejected by the ACL (never granted).
// Employer key from DEPLOYER_KEY_FILE, never printed. Bank is ephemeral.
// To conserve testnet gas the sample employee is the deployer wallet
// itself; the bank is a separate ephemeral wallet with no salary rights.
import fs from "fs";
import { createPublicClient, createWalletClient, http, keccak256, toBytes } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { bscTestnet as fheChain, sepolia as sepoliaFheChain } from "@fhevm/sdk/chains";
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from "@fhevm/sdk/viem";

const RPC = "https://data-seed-prebsc-1-s1.binance.org:8545";
const PAYROLL = "0xcef221e992361822b6c1457ecbe8bc5fb449a296";
const keyFile = process.env.DEPLOYER_KEY_FILE;
if (!keyFile) throw new Error("DEPLOYER_KEY_FILE not set");
let pk = fs.readFileSync(keyFile, "utf8").trim();
if (!pk.startsWith("0x")) pk = "0x" + pk;
const employer = privateKeyToAccount(pk); // also sample employee
const bank = privateKeyToAccount(generatePrivateKey());

const chain = { id: 97, name: "BNB Smart Chain Testnet", nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } };
const publicClient = createPublicClient({ chain, transport: http(RPC) });
const wallet = (account) => createWalletClient({ account, chain, transport: http(RPC) });
const payrollArtifact = JSON.parse(fs.readFileSync(new URL("../artifacts/ConfidentialPayroll.json", import.meta.url), "utf8"));
const passportArtifact = JSON.parse(fs.readFileSync(new URL("../artifacts/IncomePassport.json", import.meta.url), "utf8"));
const out = { payroll: PAYROLL, actors: { employerEmployee: employer.address, bank: bank.address }, tx: {} };
const log = (...a) => console.log(...a);
log("employer/employee", employer.address, "balance", Number(await publicClient.getBalance({ address: employer.address })) / 1e18);

setFhevmRuntimeConfig({ singleThread: true });
await initFhevmRuntime();
const sepoliaClient = createPublicClient({ transport: http("https://ethereum-sepolia-rpc.publicnode.com") });
const fhevm = createFhevmClient({ publicClient, chain: fheChain, options: { keyVerification: { chain: sepoliaFheChain, client: sepoliaClient } } });

async function send(account, address, abi, fn, args, label) {
  const hash = await wallet(account).writeContract({ address, abi, functionName: fn, args });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  log(label, hash, receipt.status, "gas", receipt.gasUsed.toString());
  if (receipt.status !== "success") throw new Error(label + " reverted");
  out.tx[label] = hash;
  return hash;
}
async function decryptAs(account, contractAddress, handle, label) {
  const transportKeyPair = await fhevm.generateTransportKeyPair();
  const signedPermit = await fhevm.signDecryptionPermit({
    contractAddresses: [contractAddress], startTimestamp: Math.floor(Date.now() / 1000),
    durationSeconds: 86400, signerAddress: account.address, signer: account, transportKeyPair,
  });
  const dec = await fhevm.decryptValue({ encryptedValue: handle, contractAddress, transportKeyPair, signedPermit });
  log(label, "decrypted", String(dec.value ?? dec));
  return dec.value ?? dec;
}

// Regression (free): existing features-134 batch total still decrypts.
// Batch id recovered from the createBatch tx log topic.
const oldReceipt = await publicClient.getTransactionReceipt({ hash: "0x3c155d8d564d9ba389487a4990e3a6a48d5a1878c84411200bfa537262e354f6" });
const oldBatchId = oldReceipt.logs[0].topics[1];
const oldTotalHandle = await publicClient.readContract({ address: PAYROLL, abi: payrollArtifact.abi, functionName: "totalEncrypted", args: [oldBatchId] });
const oldTotal = BigInt(await decryptAs(employer, PAYROLL, oldTotalHandle, "regressionTotal"));
out.regression = { batchId: oldBatchId, decryptedTotal: oldTotal.toString(), ok: oldTotal === 37550000n };
log("REGRESSION total", out.regression.ok ? "OK" : "MISMATCH");

// Deploy IncomePassport
const deployHash = await wallet(employer).deployContract({ abi: passportArtifact.abi, bytecode: passportArtifact.bytecode, args: [PAYROLL] });
const deployReceipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
out.passport = deployReceipt.contractAddress;
out.tx.deployPassport = deployHash;
log("deployed IncomePassport", out.passport, deployHash, deployReceipt.status, "gas", deployReceipt.gasUsed.toString());
log("balance after deploy", Number(await publicClient.getBalance({ address: employer.address })) / 1e18);

// Fresh batch, salary 12,500,000 to the sample employee
const batchId = keccak256(toBytes("veil-ledger-income-passport-" + Date.now()));
out.batchId = batchId;
await send(employer, PAYROLL, payrollArtifact.abi, "createBatch", [batchId, keccak256(toBytes("income-passport-commitment"))], "createBatch");
const enc = await fhevm.encryptValue({ value: { type: "euint64", value: 12500000n }, contractAddress: PAYROLL, userAddress: employer.address });
await send(employer, PAYROLL, payrollArtifact.abi, "fundEmployee", [batchId, employer.address, enc.encryptedValue, enc.inputProof], "fundEmployee");
const salaryHandle = await publicClient.readContract({ address: PAYROLL, abi: payrollArtifact.abi, functionName: "encryptedBalanceOf", args: [batchId, employer.address] });
out.salaryHandle = salaryHandle;

// Employee authorizes the passport contract to compute on the handle
await send(employer, PAYROLL, payrollArtifact.abi, "grantIncomeViewer", [batchId, out.passport], "grantPassportCompute");

// Threshold 10,000,000 -> PASS (true); 20,000,000 -> FAIL (false)
for (const [threshold, label] of [[10000000n, "passport10m"], [20000000n, "passport20m"]]) {
  await send(employer, out.passport, passportArtifact.abi, "requestIncomePassport", [batchId, threshold, bank.address], label);
  const proofId = await publicClient.readContract({ address: out.passport, abi: passportArtifact.abi, functionName: "proofIdFor", args: [batchId, employer.address, bank.address, threshold] });
  const resultHandle = await publicClient.readContract({ address: out.passport, abi: passportArtifact.abi, functionName: "resultOf", args: [proofId] });
  const val = await decryptAs(bank, out.passport, resultHandle, label + "BankDecrypt");
  out[label] = { threshold: threshold.toString(), proofId, resultHandle, bankDecrypted: String(val) };
}

// Bank must NOT be able to decrypt the salary amount itself
try {
  const val = await decryptAs(bank, PAYROLL, salaryHandle, "bankSalaryAttempt");
  throw new Error("bank UNEXPECTEDLY decrypted salary " + val);
} catch (e) {
  if (String(e.message).includes("UNEXPECTEDLY")) throw e;
  log("bank salary decrypt correctly rejected:", String(e.message).slice(0, 200));
  out.bankSalaryAttempt = "rejected: " + String(e.message).slice(0, 200);
}

out.finalBalance = Number(await publicClient.getBalance({ address: employer.address })) / 1e18;
log("final tBNB", out.finalBalance);
fs.writeFileSync("/tmp/proof-passport.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
