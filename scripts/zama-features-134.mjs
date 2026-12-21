// VeilLedger features 1/3/4 proof on BSC testnet (chain 97), real Zama relayer.
// 3: multi-employee encrypted batch, FHE.add total decrypted == sum.
// 1: employee grants income viewer (bank); bank decrypts, stranger cannot.
// 4: employer grants auditor per batch; auditor decrypts total only,
//    individual balance stays ciphertext to the auditor.
// Deploys the current ConfidentialPayroll artifact. Employer key from
// DEPLOYER_KEY_FILE, never printed. Other actors are ephemeral test keys.
import fs from "fs";
import { createPublicClient, createWalletClient, http, keccak256, toBytes, parseEther } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { bscTestnet as fheChain, sepolia as sepoliaFheChain } from "@fhevm/sdk/chains";
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from "@fhevm/sdk/viem";

const RPC = "https://data-seed-prebsc-1-s1.binance.org:8545";
const keyFile = process.env.DEPLOYER_KEY_FILE;
if (!keyFile) throw new Error("DEPLOYER_KEY_FILE not set");
let pk = fs.readFileSync(keyFile, "utf8").trim();
if (!pk.startsWith("0x")) pk = "0x" + pk;
const employer = privateKeyToAccount(pk);
const employee = privateKeyToAccount(generatePrivateKey());
const employee2 = privateKeyToAccount(generatePrivateKey());
const employee3 = privateKeyToAccount(generatePrivateKey());
const bank = privateKeyToAccount(generatePrivateKey());
const auditor = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());

const chain = { id: 97, name: "BNB Smart Chain Testnet", nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } };
const publicClient = createPublicClient({ chain, transport: http(RPC) });
const wallet = (account) => createWalletClient({ account, chain, transport: http(RPC) });
const artifact = JSON.parse(fs.readFileSync(new URL("../artifacts/ConfidentialPayroll.json", import.meta.url), "utf8"));
const abi = artifact.abi;
const out = { actors: { employer: employer.address, employee: employee.address, employee2: employee2.address, employee3: employee3.address, bank: bank.address, auditor: auditor.address, stranger: stranger.address }, tx: {} };
const log = (...a) => console.log(...a);
log("employer", employer.address, "balance", Number(await publicClient.getBalance({ address: employer.address })) / 1e18);

setFhevmRuntimeConfig({ singleThread: true });
await initFhevmRuntime();
const sepoliaClient = createPublicClient({ transport: http("https://ethereum-sepolia-rpc.publicnode.com") });
const fhevm = createFhevmClient({ publicClient, chain: fheChain, options: { keyVerification: { chain: sepoliaFheChain, client: sepoliaClient } } });

async function send(account, fn, args, label) {
  const hash = await wallet(account).writeContract({ address: out.contract, abi, functionName: fn, args });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  log(label, hash, receipt.status, "gas", receipt.gasUsed.toString());
  if (receipt.status !== "success") throw new Error(label + " reverted");
  out.tx[label] = hash;
  return hash;
}
async function decryptAs(account, handle, label) {
  const transportKeyPair = await fhevm.generateTransportKeyPair();
  const signedPermit = await fhevm.signDecryptionPermit({
    contractAddresses: [out.contract], startTimestamp: Math.floor(Date.now() / 1000),
    durationSeconds: 86400, signerAddress: account.address, signer: account, transportKeyPair,
  });
  const dec = await fhevm.decryptValue({ encryptedValue: handle, contractAddress: out.contract, transportKeyPair, signedPermit });
  const val = BigInt(dec.value ?? dec);
  log(label, "decrypted", val.toString());
  return val;
}
async function expectDecryptFail(account, handle, label) {
  try {
    const val = await decryptAs(account, handle, label);
    throw new Error(label + " UNEXPECTEDLY decrypted " + val);
  } catch (e) {
    if (String(e.message).includes("UNEXPECTEDLY")) throw e;
    log(label, "decrypt correctly rejected:", String(e.message).slice(0, 200));
    out[label] = "rejected: " + String(e.message).slice(0, 200);
  }
}

// Deploy current contract
const deployHash = await wallet(employer).deployContract({ abi, bytecode: artifact.bytecode });
const deployReceipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
out.contract = deployReceipt.contractAddress;
out.tx.deploy = deployHash;
log("deployed ConfidentialPayroll", out.contract, deployHash, deployReceipt.status, "gas", deployReceipt.gasUsed.toString());

// Feature 3: batch of 3 employees
const salaries = [12500000n, 9800000n, 15250000n];
const employees = [employee, employee2, employee3];
const batchId = keccak256(toBytes("veil-ledger-features134-" + Date.now()));
out.batchId = batchId;
await send(employer, "createBatch", [batchId, keccak256(toBytes("payroll-list-commitment-134"))], "createBatch");
for (let i = 0; i < 3; i++) {
  const enc = await fhevm.encryptValue({ value: { type: "euint64", value: salaries[i] }, contractAddress: out.contract, userAddress: employer.address });
  await send(employer, "fundEmployee", [batchId, employees[i].address, enc.encryptedValue, enc.inputProof], "fundEmployee" + (i + 1));
}
const totalHandle = await publicClient.readContract({ address: out.contract, abi, functionName: "totalEncrypted", args: [batchId] });
const balanceHandle = await publicClient.readContract({ address: out.contract, abi, functionName: "encryptedBalanceOf", args: [batchId, employee.address] });
out.totalHandle = totalHandle; out.balanceHandle = balanceHandle;
const sum = salaries.reduce((a, b) => a + b, 0n);
const total = await decryptAs(employer, totalHandle, "employerTotal");
out.feature3 = { salaries: salaries.map(String), sum: sum.toString(), decryptedTotal: total.toString(), ok: total === sum };
log("FEATURE3", out.feature3.ok ? "OK" : "MISMATCH");

// Feature 4: auditor total only
await send(employer, "grantAuditor", [batchId, auditor.address], "grantAuditor");
const auditorTotal = await decryptAs(auditor, totalHandle, "auditorTotal");
await expectDecryptFail(auditor, balanceHandle, "auditorBalance");
out.feature4 = { auditorDecryptedTotal: auditorTotal.toString(), ok: auditorTotal === sum };

// Feature 1: employee grants bank; needs a little tBNB for the grant tx
const topHash = await wallet(employer).sendTransaction({ to: employee.address, value: parseEther("0.00003") });
await publicClient.waitForTransactionReceipt({ hash: topHash });
out.tx.employeeGasTopUp = topHash;
await send(employee, "grantIncomeViewer", [batchId, bank.address], "grantIncomeViewer");
const bankVal = await decryptAs(bank, balanceHandle, "bankBalance");
await expectDecryptFail(stranger, balanceHandle, "strangerBalance");
out.feature1 = { bankDecrypted: bankVal.toString(), expected: salaries[0].toString(), ok: bankVal === salaries[0] };

out.finalBalance = Number(await publicClient.getBalance({ address: employer.address })) / 1e18;
log("FEATURE1", out.feature1.ok ? "OK" : "MISMATCH", "FEATURE4", out.feature4.ok ? "OK" : "MISMATCH", "final tBNB", out.finalBalance);
fs.writeFileSync("/tmp/proof134.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
