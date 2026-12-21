// Browser FHE bundle entry — official @fhevm/sdk (bscTestnet preset,
// relayer.testnet.zama.org) + viem, bundled locally with esbuild and
// lazy-loaded by the demo only when the user clicks the Real FHE buttons.
// Exposes window.VeilFhevm = { encryptAndFund, decryptMyBalance }.
import { createPublicClient, createWalletClient, custom, http, keccak256, toBytes } from "viem";
import { bscTestnet as fheChain, sepolia as sepoliaFheChain } from "@fhevm/sdk/chains";
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from "@fhevm/sdk/viem";

const CONTRACT = "0x1963A14Bf10d9A869c9622d3944adf3F06f8752A";
const RPC = "https://data-seed-prebsc-1-s1.binance.org:8545";
const chain = {
  id: 97, name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
};
const abi = [
  { type: "function", name: "createBatch", stateMutability: "nonpayable",
    inputs: [{ type: "bytes32" }, { type: "bytes32" }], outputs: [] },
  { type: "function", name: "fundEmployee", stateMutability: "nonpayable",
    inputs: [{ type: "bytes32" }, { type: "address" }, { type: "bytes32" }, { type: "bytes" }], outputs: [] },
  { type: "function", name: "encryptedBalanceOf", stateMutability: "view",
    inputs: [{ type: "bytes32" }, { type: "address" }], outputs: [{ type: "bytes32" }] },
];

let fhevmPromise = null;
function getFhevm(publicClient) {
  if (!fhevmPromise) {
    fhevmPromise = (async () => {
      setFhevmRuntimeConfig({ singleThread: true });
      await initFhevmRuntime();
      const sepoliaClient = createPublicClient({
        transport: http("https://ethereum-sepolia-rpc.publicnode.com"),
      });
      return createFhevmClient({
        publicClient, chain: fheChain,
        options: { keyVerification: { chain: sepoliaFheChain, client: sepoliaClient } },
      });
    })();
  }
  return fhevmPromise;
}

function clients(provider, account) {
  const publicClient = createPublicClient({ chain, transport: http(RPC) });
  const walletClient = createWalletClient({ account, chain, transport: custom(provider) });
  return { publicClient, walletClient };
}

// Encrypt `amount` (BigInt, smallest unit) in the browser via the Zama
// relayer, create a fresh batch, and fund the connected account as its
// own sample employee. Returns { batchId, createTx, fundTx, handle }.
async function encryptAndFund(provider, account, amount, onStep) {
  const step = onStep || (() => {});
  const { publicClient, walletClient } = clients(provider, account);
  step("Loading Zama FHE runtime (WASM)…");
  const fhevm = await getFhevm(publicClient);
  const batchId = keccak256(toBytes("veil-ledger-browser-" + account + "-" + Date.now()));
  const commitment = keccak256(toBytes("payroll-list-commitment-browser"));
  step("Creating payroll batch on BSC testnet — approve in your wallet…");
  const createTx = await walletClient.writeContract({
    address: CONTRACT, abi, functionName: "createBatch", args: [batchId, commitment],
  });
  await publicClient.waitForTransactionReceipt({ hash: createTx });
  step("Encrypting amount with the Zama relayer…");
  const enc = await fhevm.encryptValue({
    value: { type: "euint64", value: BigInt(amount) },
    contractAddress: CONTRACT, userAddress: account,
  });
  step("Funding encrypted salary on-chain — approve in your wallet…");
  const fundTx = await walletClient.writeContract({
    address: CONTRACT, abi, functionName: "fundEmployee",
    args: [batchId, account, enc.encryptedValue, enc.inputProof],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: fundTx });
  if (receipt.status !== "success") throw new Error("fundEmployee transaction reverted");
  const handle = await publicClient.readContract({
    address: CONTRACT, abi, functionName: "encryptedBalanceOf", args: [batchId, account],
  });
  return { batchId, createTx, fundTx, handle };
}

// User-decrypt the connected account's encrypted balance for `batchId`
// via the Zama relayer with an EIP-712 permit signed in the wallet.
async function decryptMyBalance(provider, account, batchId, onStep) {
  const step = onStep || (() => {});
  const { publicClient, walletClient } = clients(provider, account);
  step("Loading Zama FHE runtime (WASM)…");
  const fhevm = await getFhevm(publicClient);
  const handle = await publicClient.readContract({
    address: CONTRACT, abi, functionName: "encryptedBalanceOf", args: [batchId, account],
  });
  if (!handle || /^0x0+$/.test(handle)) throw new Error("No encrypted balance found for this batch yet.");
  step("Generating transport key pair…");
  const transportKeyPair = await fhevm.generateTransportKeyPair();
  step("Sign the EIP-712 decryption permit in your wallet…");
  const signedPermit = await fhevm.signDecryptionPermit({
    contractAddresses: [CONTRACT],
    startTimestamp: Math.floor(Date.now() / 1000),
    durationSeconds: 86400,
    signerAddress: account,
    signer: walletClient,
    transportKeyPair,
  });
  step("Decrypting via the Zama relayer…");
  const decrypted = await fhevm.decryptValue({
    encryptedValue: handle, contractAddress: CONTRACT, transportKeyPair, signedPermit,
  });
  return { handle, value: BigInt(decrypted.value ?? decrypted).toString() };
}

// Encrypt only (no transaction): proves the browser SDK + relayer path.
async function encryptPreview(account, amount, onStep) {
  const step = onStep || (() => {});
  const publicClient = createPublicClient({ chain, transport: http(RPC) });
  step("Loading Zama FHE runtime (WASM)…");
  const fhevm = await getFhevm(publicClient);
  step("Encrypting amount with the Zama relayer…");
  const enc = await fhevm.encryptValue({
    value: { type: "euint64", value: BigInt(amount) },
    contractAddress: CONTRACT, userAddress: account,
  });
  return { handle: enc.encryptedValue, proofBytes: (enc.inputProof.length - 2) / 2 };
}

window.VeilFhevm = { encryptAndFund, decryptMyBalance, encryptPreview, CONTRACT };
