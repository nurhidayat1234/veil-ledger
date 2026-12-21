# VeilLedger — Privacy Model

Design principle: **hide by default, disclose selectively, verify publicly.**
Confidentiality is essential to the product, not a feature toggle.

## Who sees what

| Actor | Salary / THR amounts | Batch total | Identities | Batch existence / size / commitment |
|---|---|---|---|---|
| Public observer | ❌ ciphertext only | ❌ | ❌ (hashes only in registry) | ✅ |
| Coworker (same team) | ❌ colleagues' pay hidden | ❌ | Names in app UI only, not on-chain amounts | ✅ |
| Employee | ✅ own balance only | ❌ | Own | ✅ |
| Employer | ✅ own batch | ✅ own batch | Own team | ✅ |
| Bank / KPR / tax viewer | ✅ one employee, one batch, employee-granted | ❌ | That employee | ✅ |
| Company auditor | ❌ individual pay stays ciphertext | ✅ total of one granted batch | That batch | ✅ |
| AI payroll agent | ❌ commitments + rule metadata only | ❌ | Roster names/addresses in app only | ✅ |

## How each guarantee is enforced

- **Amounts are FHE ciphertexts.** `ConfidentialPayroll` stores `euint64` handles only.
  The employer encrypts client-side; `FHE.fromExternal(handle, inputProof)` verifies the
  ZK input proof before the handle is accepted. Balances and the batch total accumulate
  with `FHE.add` — the contract computes without ever decrypting.
- **Decryption rights are per-handle ACL grants** (`FHE.allow` / `FHE.allowThis`):
  employee → own balance; employer → own batch; `grantIncomeViewer` → one viewer, one
  employee, one batch (proof of income for bank mortgage/KPR or tax/NPWP reporting);
  `grantAuditor` → one auditor, one batch **total only** (never per-employee handles);
  Income Passport → one bank, one **encrypted PASS/FAIL boolean** from
  `FHE.ge(salary, threshold)` computed on ciphertext — the bank is never granted
  the salary handle, so the amount itself stays undecryptable to them. There is no "view all" role. Later funding re-grants fresh total/balance handles to recorded auditors/income viewers.
- **Public verification without exposure.** `VeilLedgerRegistry` on BSC testnet anchors
  `commitmentRoot` (hash of the canonical payroll list), `employeeCount` and claim hashes.
  Anyone can check a batch was committed before claims settled, and that each claim hash
  settled exactly once (`ClaimAlreadyMarked` on reuse, claims capped at employee count).
- **Claims reveal nothing.** A claim hash binds batch + employee + amount off-chain; on-chain
  it is an opaque `bytes32`.

## AI payroll agent

- The agent prepares batches and flags anomalies (unregistered recipient, unusual change
  band, duplicates, double batch) using **only ciphertext commitments and rule metadata** —
  never plaintext amounts. The change band is computed by the employer app before encryption.
- The agent **holds no funds and cannot execute**. Every batch stops at a human approval
  gate; approve/reject is recorded in the decision log.
- Honest scope: the demo agent is a deterministic **rule-based agent** in the browser on
  fictional metadata, not an LLM. Approving in the demo sends no transaction.

## Threats addressed

- Salary-based targeting (scams, extortion, social pressure) from public chain data.
- Coworker salary comparison and THR/bonus envy inside a remote team.
- Over-disclosure to banks/tax: proof of income without full history or team data.
- Employer repudiation: commitment anchored before claims; amounts cannot be quietly edited.
- Double-claiming a salary/THR payment.

## Honest limits

- **ACL grants are persistent.** FHEVM `FHE.allow` has no revoke for a handle. Grants must be
  deliberate; a future version can rotate to fresh handles per disclosure period.
- **Metadata is public.** Batch timing, batch size, employer address and claim timing are
  visible. Amounts and employee identities in the registry are not.
- **Employer knows what they paid.** FHE protects employees from the public and each other,
  not from the payer. Bank/auditor disclosure is consent-based by design.
- **`uint64` range.** Amounts are base units (e.g. cents) and must fit in `uint64`.
- **Demo simulation.** Only the perspective switcher replays decryption locally (labelled).
  Real encrypt → fund → user-decrypt, multi-employee totals, proof-of-income and
  auditor total-only disclosure are proven through the Zama relayer on BSC testnet
  (`docs/ZAMA_E2E_PROOF.md`).
- **Not legal/tax advice.** Proof-of-income disclosure supports KPR/tax workflows; acceptance
  by a specific bank or tax office is their decision.
