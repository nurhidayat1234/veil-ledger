# Zama FHEVM end-to-end proof — BSC testnet (21 Dec 2026)

VeilLedger is connected to the real Zama Protocol on BNB Smart Chain
testnet. This is not a simulation.

## Does the Zama relayer support BSC testnet? Yes.

- `@fhevm/sdk@0.14.10` (npm dist-tag `next`) ships a `bscTestnet` chain
  preset: chain id 97, ACL `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`,
  KMS verifier `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`, relayer
  `https://relayer.testnet.zama.org` (no API key on testnet).
- The ACL/KMS addresses match `_getBscTestnetConfig()` in
  `@fhevm/solidity@0.14.9` `ZamaConfig.sol`, which our
  `ConfidentialPayroll` inherits via `ZamaMultiChainConfig`.
- Sources: Zama SDK configuration guide
  (https://raw.githubusercontent.com/zama-ai/sdk/main/docs/gitbook/src/guides/configuration.md)
  lists `bscTestnet` 97 and states the shared Zama testnet relayer needs
  no API key; Zama announced the protocol live on BSC testnet 15 Dec 2026.
- One integration detail: chain 97 has no KMSGeneration contract, so the
  SDK requires `options.keyVerification = { chain: sepolia, client }` to
  verify the FHE public key/CRS against Ethereum Sepolia. Reads only.

## Proof run (Node, official SDK, deployed contract)

Script: `scripts/zama-e2e.mjs` (key from `DEPLOYER_KEY_FILE`, never printed).
Contract: `ConfidentialPayroll` `0x1963A14Bf10d9A869c9622d3944adf3F06f8752A`
on BSC testnet. Employer: deployer wallet
`0x09cd1B98D9d87D434f73Cf82D57b138Da22e33ab`. Sample employee:
`0x31818C111d94a32a78ed6F751f814c9c733829D9`. Sample salary: 12,500,000
(smallest unit).

1. `createBatch` tx
   `0xe413c4e65c000a7e6232de5ea577e47ccca09e7256e8a7e4b3995ee6cdaf480b`
   — success. Batch id
   `0x138fdf248dfc49206af25b38c32e90f6fe72a69c15ede94a575d902485416ca3`.
2. `encryptValue({type:"euint64", value:12500000})` via relayer →
   handle `0x408041a0c442a56ff6266d447b6daf9bb1db2a8dbd0000000000000000610500`,
   input proof 230 bytes.
3. `fundEmployee` tx
   `0x4d6f6849544a90e0a5b89626874c36d23923c9d8e28320dee76ec61eddffc9ec`
   — success, gas 445,820.
4. `encryptedBalanceOf` returned the same handle on-chain.
5. `generateTransportKeyPair` + `signDecryptionPermit` (EIP-712,
   duration must be whole days) + `decryptValue` via relayer as the
   ACL-granted employer → decrypted value **12,500,000**, exact match.

## Honest limits

- The first proof ran from Node with the official SDK. Since 21 Dec 2026
  the demo also wires the same SDK into browser buttons (locally bundled
  with esbuild from `frontend-src/fhevm-entry.js`, lazy-loaded): an
  in-browser encrypt preview via the relayer was verified headlessly
  (handle returned, 230-byte input proof, zero console errors).
  Encrypt & fund / decrypt in the browser need the visitor's own wallet
  on BSC testnet with a little tBNB. The demo's perspective switcher
  still replays decryption locally (labelled).
- Sample people/salaries are fictional. Testnet only, no real funds.
