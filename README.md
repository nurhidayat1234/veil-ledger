# VeilLedger — Confidential Payroll & Invoice Escrow for BNB Chain teams

**BNB Privacy Hackathon (HackQuest) · Zama track: Confidential Onchain Finance ($10,000)**
**Confidentiality is essential here, not decorative: remove FHE and the product stops existing.**

![VeilLedger demo](docs/screenshots/hero-public.png)

## The problem — a Southeast Asian payroll reality

Remote work paid from abroad is now normal across Indonesia and Southeast Asia: a Jakarta
engineer, designer or freelancer invoices a client in Singapore, the US or Europe, and gets
paid in stablecoins on BNB Chain. That works — until everyone can read the salary.

On a public chain, a visible salary makes you a target:

- **Scams & extortion** — strangers know exactly what you earn and when you get paid.
- **"Social tax"** — family and community expectations scale with a number everyone can see.
- **Coworker friction** — teammates comparing salaries and THR/bonus they were never meant to see.
- **Negotiation damage** — your next client anchors on your last invoice.

Yet the same worker still needs to *prove* income: a bank mortgage (KPR) application, a tax
report (NPWP), a visa. Today that means screenshots and PDFs that expose everything.
**VeilLedger: hide by default, disclose selectively, verify publicly.**

## The solution

**Live demo:** https://veil-ledger-pi.vercel.app · **Repo:** https://github.com/nurhidayat1234/veil-ledger

**Scenario in the demo: 🇮🇩 Jakarta Remote Team × 🇸🇬 Singapore Client** — a Jakarta remote team
paid December payroll + THR/bonus in USDT by a Singapore client.

1. **Employer** creates a payroll batch and funds each employee with a client-side-encrypted
   amount. Salary and THR/bonus accumulate homomorphically in `ConfidentialPayroll`
   (Zama Protocol on **BNB Smart Chain testnet, chainId 97**) as `euint64` ciphertexts.
   Plaintext never touches the chain.
2. **Employee** decrypts only their own balance. Coworkers and the public see `••••••`.
3. **🛂 Income Passport — our signature feature.** Encrypted payroll already exists; VeilLedger
   goes further. The employee proves to a bank that their salary is **at or above the mortgage
   threshold** without revealing the amount: `IncomePassport.sol` computes
   `FHE.ge(salary, threshold)` on the ciphertext and ACL-grants the bank **only the encrypted
   PASS/FAIL boolean**. The bank never receives decryption rights to the salary itself.
   (Exact-amount disclosure via `grantIncomeViewer` remains available when a tax office truly
   needs the number — one employee, one batch, employee-initiated.)
4. **Company auditor** gets selective disclosure per batch (`grantAuditor`) — one batch, never
   the whole payroll history.
5. **Public verification without exposure** — `VeilLedgerRegistry` (BSC testnet) anchors the
   batch commitment root, employee count and claim hashes (anti double-claim). Zero amounts,
   zero employee identities.

## Why this is original (and why it can compete)

Most privacy-hackathon entries are generic private transfers, shielded memecoins or mixer
skins. VeilLedger is deliberately different:

| Generic entry | VeilLedger |
|---|---|
| "Send tokens privately" | A named, recurring business workflow: cross-border remote payroll |
| Privacy = hiding a transfer | Privacy = salary confidentiality **+ selective disclosure** to bank/tax/auditor |
| Demo data from nowhere | Indonesia/SEA context: THR, KPR proof of income, NPWP reporting, social tax |
| UI over someone else's pool | Real FHE contract: encrypted state, homomorphic totals, per-handle ACL |

Track choice is also strategic, not accidental (see `docs/TRACK_RESEARCH.md`): 77+ builders
were already registered when checked on 16 Dec; the AnomaPay track accepts non-code /
LLM-assisted entries and is the most crowded with generic concepts, while the Zama track
demands real FHE engineering — fewer competitors, but stronger ones. That is exactly where a
working FHE contract plus a differentiated, real-market use case has a plausible shot.
No outcome is promised; the work is built to be judged on Privacy, Technical depth,
Usefulness, Demo and Originality.

## Privacy model (summary)

| Who | Sees | Never sees |
|---|---|---|
| Public observer | Batch exists, size, commitment, claim status | Any amount, any identity |
| Coworker | Same as public | Colleagues' salary/THR |
| Employee | Own salary + THR | Anyone else's pay, batch total |
| Employer | Own batch balances + total | Other employers' batches |
| Bank (Income Passport) | PASS/FAIL vs a threshold the employee chose | The salary amount, team, total, other batches |
| Tax viewer (exact grant) | One employee, one batch (employee-granted) | Team, total, other batches |
| Company auditor | Batch **total** of one employer-granted batch | Individual salaries, every other batch |

Full model, verification paths and honest limits: [`docs/PRIVACY_MODEL.md`](docs/PRIVACY_MODEL.md).

## Architecture

```mermaid
flowchart LR
    E[Employer app<br/>encrypts amounts client-side<br/>Zama relayer SDK + input proof] -->|fundEmployee<br/>externalEuint64 + proof| CP[ConfidentialPayroll.sol<br/>Zama Protocol · BSC testnet 97<br/>euint64 balances · FHE.add totals · ACL]
    CP -->|grantIncomeViewer / grantAuditor| V[Employee · Bank/KPR · Tax · Auditor<br/>decrypt only what ACL allows]
    E -->|registerBatch commitmentRoot| R[VeilLedgerRegistry.sol<br/>BSC testnet 97<br/>commitments + claim hashes, no amounts]
    V -->|markClaimed claimHash| R
    P[Public / Coworker] -.->|sees commitment + ••••••| R
```

## AI payroll agent

The demo includes an **AI payroll agent** that prepares the monthly batch and checks it for
anomalies — unregistered recipient address, unusual month-over-month change band, duplicate
entries, double batch — then **stops at a human approval gate**. It never holds funds and
never executes on its own; approve/reject is a human decision, and in the demo approving only
marks the batch ready-to-execute (no transaction is sent).

Crucially, the agent **never sees a salary amount**. It works on ciphertext commitments plus
rule metadata the employer app supplies (registered? change band computed before encryption?
duplicate?). Honest scope: it is a deterministic **rule-based agent** running in the browser on
fictional demo metadata — not an LLM. The same checks in production run against the employer's
registered-address list while amounts stay FHE ciphertexts end to end.

## What's real vs simulated (honest scope)

| Layer | Status |
|---|---|
| `contracts/fhevm/ConfidentialPayroll.sol` vs official `@fhevm/solidity@0.14.9` (`ZamaMultiChainConfig`, routes to BSC testnet 97; `ZamaBscConfig` family) | ✅ Real — compiles (`npm run compile:fhevm`, 5,799-byte bytecode) |
| `contracts/bsc/VeilLedgerRegistry.sol` + Foundry tests | ✅ Real — **13/13 tests pass** (`forge test`) |
| BSC testnet deploy script (chain 97, key from env) | ✅ Real — **deployed 21 Dec 2026**: Registry `0x2151aa33a663315b08A1Ca9f4e1d5b276dcf11AC`, ConfidentialPayroll `0xcef221e992361822b6c1457ecbe8bc5fb449a296` (BSC testnet 97; first version `0x1963A14Bf10d9A869c9622d3944adf3F06f8752A`) |
| SHA-256 batch commitment + claim hashes in demo (WebCrypto) | ✅ Real |
| AI payroll agent in demo (anomaly checks + human approval gate) | ✅ Real rule-based agent in-browser — **not an LLM**, holds no funds, executes nothing; checks registered address / change band / duplicates / double batch on metadata only, never amounts |
| Connect Wallet + Switch to BSC Testnet + ownership signature (ecrecover) | ✅ Real (EIP-1193/EIP-6963, read-only + free signature) |
| Zama relayer encrypt → fund → user-decrypt on BSC testnet (`@fhevm/sdk@0.14.10`, `bscTestnet` preset) | ✅ Real — proven 21 Dec 2026: salary 12,500,000 encrypted, funded (tx `0x4d6f68…9ec`), decrypted back exact match. Evidence: `docs/ZAMA_E2E_PROOF.md`, script `scripts/zama-e2e.mjs` |
| Income Passport (`contracts/fhevm/IncomePassport.sol`, `scripts/zama-income-passport.mjs`) | ✅ Real — deployed BSC testnet `0xc9c0495104c3c8b1b4a398fcd64cc3ec72e0a1ab`; salary 12,500,000 vs threshold 10,000,000: bank user-decrypted boolean **true** (tx `0xdca90f0f…85ee85`), amount never granted to the bank. Evidence: `docs/ZAMA_E2E_PROOF.md` |
| Multi-employee batch + proof of income + auditor total-only (`scripts/zama-features-134.mjs`) | ✅ Real — proven 21 Dec 2026: 3 salaries encrypted, `FHE.add` total decrypted **37,550,000** exact; bank decrypted one salary **12,500,000** after `grantIncomeViewer`, stranger rejected by ACL; auditor decrypted total **37,550,000** after `grantAuditor`, individual salary rejected by ACL. Evidence: `docs/ZAMA_E2E_PROOF.md` |
| Browser encrypt & fund + decrypt buttons (official `@fhevm/sdk` bundled locally, lazy-loaded) | ✅ Real — encrypt preview proven in-browser via relayer 21 Dec 2026; fund/decrypt need the visitor's wallet + a little tBNB |
| Ciphertext handles, FHE flow animation, per-perspective decryption in demo switcher | 🧪 Simulated locally, labelled in-page |
| Payroll data (names, salaries, THR) | 🧪 Fictional sample data |

Both contracts are deployed to BSC testnet and the real Zama relayer loop is proven end-to-end
(encrypt → fund → user-decrypt, exact match — `docs/ZAMA_E2E_PROOF.md`). The same SDK is now wired into browser buttons in the demo's Real FHE panel. Next: record the demo video.

## Run it

```bash
# Frontend demo (no build step)
python3 -m http.server 4173 --directory frontend
# open http://127.0.0.1:4173

# Compile the FHEVM contract against the official package
npm install
npm run compile:fhevm

# Registry tests (Foundry)
forge test -vv

# Deploy registry to BSC testnet (your own testnet key, never committed)
export PRIVATE_KEY=0x...   # testnet only
./script/deploy-bsc-testnet.sh
```

## Repository layout

```
contracts/fhevm/ConfidentialPayroll.sol   FHE payroll: batches, euint64 balances,
                                          grantAuditor, grantIncomeViewer
contracts/bsc/VeilLedgerRegistry.sol      BSC commitment + claim registry (no amounts)
test/VeilLedgerRegistry.t.sol             13 Foundry tests
script/DeployRegistry.s.sol               Foundry deploy script (key from env)
script/deploy-bsc-testnet.sh              BSC testnet (97) deploy wrapper
scripts/compile-fhevm.js                  solc compile vs @fhevm/solidity
frontend/                                 Static demo, 5 perspectives + AI payroll agent, no build
docs/PRIVACY_MODEL.md                     Hidden from whom, verified how, limits
docs/TRACK_RESEARCH.md                    Why the Zama track (vs AnomaPay/Privacy Pools/Hinkal/NEAR)
docs/SUBMISSION_CHECKLIST.md              HackQuest links, video outline, X post draft
```

## Track fit — Zama Confidential Onchain Finance

- Confidential finance application built on the **Zama Protocol on BNB Smart Chain testnet**,
  as the track requires; the companion registry lives on the same chain.
- Confidentiality is the product: encrypted compensation state, homomorphic batch totals,
  ACL-based selective disclosure. There is no plaintext fallback path.
- Real FHE engineering against the official `@fhevm/solidity` package — `FHE.fromExternal`
  input-proof verification, `FHE.add` accumulation, `FHE.allow/allowThis` ACL — verified
  against the installed package source, not guessed.

## Roadmap

1. ✅ Deployed to BSC testnet + real Zama relayer encrypt/decrypt proven 21 Dec 2026, browser SDK buttons live in the demo.
2. Confidential token settlement (ERC-7984-style) so claims move encrypted value end-to-end.
3. Recurring payroll schedules + invoice escrow for freelancers (milestone release).
4. Employer dashboard: CSV import, multi-batch audit exports, KPR/tax proof PDFs with
   on-chain verification links.
5. Mainnet pilot with one remote team / agency in Indonesia.

## License

MIT. Demo data is fictional. Testnet only — no real funds.
