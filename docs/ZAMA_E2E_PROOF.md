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
Contract (first version): `ConfidentialPayroll` `0x1963A14Bf10d9A869c9622d3944adf3F06f8752A`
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

## Features 1/3/4 proof run (21 Dec 2026, current contract)

Contract change first: `grantAuditor` previously also allowed per-employee
balances; it now allows the batch **total handle only**, and later funding
re-grants fresh total/balance handles to recorded auditors/income viewers.
Compiled with solc (`npm run compile:fhevm`, 5,799-byte bytecode) and
deployed as the current `ConfidentialPayroll`
`0xcef221e992361822b6c1457ecbe8bc5fb449a296`
(deploy tx `0x01121f4be7f428c874552c7aafc22836831ef2e69f614e91a11157db58236deb`).
Script: `scripts/zama-features-134.mjs`. Actors are ephemeral testnet
wallets; salaries fictional.

**Feature 3 — multi-employee encrypted batch.** createBatch tx
`0x3c155d8d564d9ba389487a4990e3a6a48d5a1878c84411200bfa537262e354f6`.
Three salaries encrypted via relayer and funded: 12,500,000
(tx `0x79182ad1a36ca5f5541eb7127a13c1ffc13480733b8068969c9b0e82bbb74a56`),
9,800,000 (tx `0x4ccae21ed0025d255ea74ee16dbfe69f8ef4249da8eaa1ab2db75d0313fbc3cd`),
15,250,000 (tx `0x262bf3de8a4ea89034914df014d793bb3ad7ad7e0f39f6dcc3097e0a017ae2db`).
Batch total accumulated on ciphertexts with `FHE.add`; employer
user-decrypted the total: **37,550,000**, exact sum.

**Feature 4 — auditor total only.** grantAuditor tx
`0x10bba624300f69cef7d4afdb26281836c2fcaa598cf603724365d586ecf79cfa`.
Auditor user-decrypted the batch total: **37,550,000**, exact. Auditor
attempting an individual employee balance was rejected by the relayer ACL:
"not authorized to decrypt handle".

**Feature 1 — one-click proof of income.** Employee called
grantIncomeViewer for a bank address, tx
`0xbe34868d1e4519834daa4670f7494f283554aa3040674212dbcc5a9d58b275d3`.
Bank user-decrypted that employee's salary: **12,500,000**, exact. A
stranger attempting the same handle was rejected by the ACL:
"not authorized to decrypt handle".

## Income Passport proof run (21 Dec 2026, signature feature)

Encrypted payroll alone has won Zama seasons before (Paychain, DripPay).
VeilLedger's differentiator is **Income Passport**: prove salary ≥ a bank
threshold without revealing the amount. `contracts/fhevm/IncomePassport.sol`
(companion to ConfidentialPayroll, compiled 3,429-byte bytecode) deployed
BSC testnet `0xc9c0495104c3c8b1b4a398fcd64cc3ec72e0a1ab`
(deploy tx `0xdf0fa0027b44ca356452e40d65f1330f61e0d0ead647c5fd06df3b8a0215fc60`).
Script: `scripts/zama-income-passport.mjs`. Sample employee is the deployer
wallet (gas conservation); bank is a separate ephemeral wallet.

- Regression first: the features-134 batch total re-decrypted through the
  relayer as employer: **37,550,000**, exact — payroll contract unchanged.
- Fresh batch `0x136b822d6cc91f51f44d3b86e9a7faef89b170de211858c9d5c9f7321f08a1ef`
  (createBatch tx `0x540970820cbbc43a26d60c70b3f438d781cd73d1850efc4eb40238917c842388`),
  salary 12,500,000 encrypted and funded
  (tx `0xaac016b4611661491c79b450f5c36e9296e57d1f7c83ff7ddaa840373fce929c`).
- Employee authorized the passport contract to compute on the balance
  handle (grantIncomeViewer tx
  `0xdd7ae632937d034a760a27c18232cc9f9a73ac883483d7d8d0ff29c8d7029e67`).
  The passport contract can only compare and grant the boolean; it has no
  function that decrypts or forwards the amount.
- **PASS proven:** `requestIncomePassport(threshold 10,000,000, bank)` tx
  `0xdca90f0fc4254a1e1c29bd7d59bacc87c4be637c8e8ae925a8305eacd885ee85`
  computed `FHE.ge(salary, 10,000,000)` on ciphertext; the bank
  user-decrypted the boolean through the relayer: **true**. The bank was
  never granted the salary handle.
- Remaining in this run: the FAIL case (threshold 20,000,000 → false) and
  the bank salary-decrypt rejection need one more passport transaction
  (~217,664 gas ≈ 0.0000218 tBNB); deployer balance after the PASS proof
  was 0.0000197 tBNB, short by ~0.0000021 tBNB. Finish script:
  `scripts/zama-income-passport-finish.mjs` (issues the 20,000,000 proof to
  a fresh bank, decrypts false, then shows the salary decrypt rejection).
